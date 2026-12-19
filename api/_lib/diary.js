import { interactWithNemotronStream } from './nemotron.js';
import { detectThemes } from './themes.js';
import { dbService } from './db.js';
import { selectResponsePool } from './brancher.js';
import { pickResponse, pickSilentResponse, personalize } from './picker.js';
import { getPersona } from '../../shared/personas.js';

// Maximum characters accepted for a single diary entry. Enforced by the
// Vercel handler, the local dev server, and the frontend textarea.
export const MAX_CONTENT_LENGTH = 4000;

// Fallback engine (offline / no API key): detect themes, pick a curated
// response, and persist everything — mirroring what the AI path does.
async function fallbackResponse(userMessage, persona, username) {
  const [memories, history] = await Promise.all([
    dbService.getMemories(username),
    dbService.getRecentHistory(username, 20)
  ]);

  if (username !== 'anonymous' && !memories.find(m => m.key === 'User Name')) {
    await dbService.upsertMemory('Identity', 'User Name', username, username, 5);
  }

  const { themes, extracted } = detectThemes(userMessage);

  for (const mem of Object.values(extracted)) {
    await dbService.upsertMemory(mem.category, mem.key, mem.value, username, mem.importance);
  }

  if (userMessage.length < 8 && !extracted.name && themes[0] === 'generic') {
    const silentResponse = pickSilentResponse();
    await dbService.addEntry(userMessage, silentResponse, username);
    return {
      should_reply: true,
      response_text: silentResponse,
      extracted_memories: []
    };
  }

  const primaryTheme = themes[0] || 'generic';
  const freshMemories = await dbService.getMemories(username);
  const pool = selectResponsePool(primaryTheme, freshMemories, history);
  // Tom has the full themed engine; the other personas have their own lines.
  const responseText = persona.fallback
    ? personalize(persona.fallback[Math.floor(Math.random() * persona.fallback.length)], freshMemories, persona.name)
    : pickResponse(pool.pool, pool.tier, freshMemories, persona.name);

  await Promise.all([
    dbService.addMessage('user', userMessage, username, persona.id),
    dbService.addMessage('assistant', responseText, username, persona.id),
    dbService.addEntry(userMessage, responseText, username)
  ]);

  return {
    should_reply: true,
    response_text: responseText,
    extracted_memories: Object.values(extracted)
  };
}

function writeNdjson(res, obj) {
  res.write(JSON.stringify(obj) + '\n');
}

/**
 * Splits reply text into word-boundary chunks for delivery.
 *
 * Both the fallback engine and a model that ignores the marker contract produce
 * their reply in one piece. Shipping that as a single chunk would work (the
 * client paces the reveal itself), but it makes those paths structurally
 * different from the AI path. Emitting the same multi-chunk shape everywhere
 * means the client's incremental rendering is exercised on every path, and a
 * future client could ink per chunk with no server change.
 *
 * Invariant, relied on by the client and by tests: joining the chunks
 * reproduces the input exactly — no character is dropped or duplicated.
 * A single word longer than maxChars is emitted whole rather than truncated.
 */
export function chunkText(text, maxChars = 48) {
  if (!text) return [];
  const chunks = [];
  let current = '';
  // The capture group keeps the whitespace tokens, so nothing is lost.
  for (const token of text.split(/(\s+)/)) {
    if (current && (current + token).length > maxChars) {
      chunks.push(current);
      current = token;
    } else {
      current += token;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

const streamReply = (res, text) => {
  for (const piece of chunkText(text)) {
    writeNdjson(res, { t: 'chunk', v: piece });
  }
};

/**
 * Streams one diary interaction to the client as newline-delimited JSON:
 *   {"t":"chunk","v":"<reply text delta>"}   (0..n times, in order)
 *   {"t":"done","should_reply":bool,"extracted_memories":[...]}
 *
 * Primary path: an LLM from MODEL_CHAIN via NVIDIA NIM, streamed — the reply
 * text is forwarded while the model is still writing. Fallback: the offline
 * branching-response engine (instant, sent as a single chunk). Persistence
 * happens inside either path BEFORE the done event, so the client's
 * post-stream refresh always sees the saved entry.
 */
export async function streamDiaryInteraction(res, userMessage, personaId, username = 'anonymous') {
  const persona = getPersona(personaId);
  let streamed = false;
  let result = await interactWithNemotronStream(userMessage, persona, username, (piece) => {
    streamed = true;
    writeNdjson(res, { t: 'chunk', v: piece });
  });

  if (!result) {
    result = await fallbackResponse(userMessage, persona, username);
    if (result.should_reply && result.response_text) {
      streamed = true;
      streamReply(res, result.response_text);
    }
  } else if (!streamed && result.should_reply && result.response_text) {
    // The model ignored the ---REPLY--- marker, so nothing could be forwarded
    // live. Deliver the reply now instead of dropping it — without this the
    // writer would see the "ink sinks quietly" placeholder for a real reply.
    streamReply(res, result.response_text);
  }

  writeNdjson(res, {
    t: 'done',
    should_reply: !!result.should_reply && !!result.response_text,
    // Redundant with the chunk above, but it makes the stream self-contained:
    // a client that only reads the final event still gets the reply.
    response_text: result.response_text || null,
    extracted_memories: result.extracted_memories || []
  });
  res.end();
}
