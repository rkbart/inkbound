import React, { useState, useEffect } from 'react';
import BookCover from './components/BookCover';
import ParchmentSpread from './components/ParchmentSpread';
import LoginPage from './components/LoginPage';
import MemoryModal from './components/MemoryModal';
import ConfirmModal from './components/ConfirmModal';
import { Brain, Download, Volume2, VolumeX, X, Smartphone } from 'lucide-react';
import { diaryAudio } from './utils/audio';
import { exportDiaryMarkdown } from './utils/export';
import { PERSONA_OPTIONS, DEFAULT_PERSONA } from '../shared/personas.js';

const API_BASE = '/api';

// Fetch helper with a hard timeout so a hung request can never leave the UI
// stuck in a loading state. Falls back to plain fetch on older browsers.
const fetchWithTimeout = (url, opts = {}, ms = 25000) => {
  if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) {
    return fetch(url, { ...opts, signal: AbortSignal.timeout(ms) });
  }
  return fetch(url, opts);
};

export default function App() {
  const [isOpen, setIsOpen] = useState(false);
  const [entries, setEntries] = useState([]);
  const [memories, setMemories] = useState([]);
  const [showSettings, setShowSettings] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [user, setUser] = useState(null);
  const [persona, setPersona] = useState(DEFAULT_PERSONA);
  const [showMemories, setShowMemories] = useState(false);
  // Browser's install offer (Chrome/Edge/Android); null when not installable
  // or already installed. Chrome may also show its own banner.
  const [installPrompt, setInstallPrompt] = useState(null);
  // iPhone/iPad Safari has no install event; show how to do it by hand.
  const isIosBrowser = /iphone|ipad|ipod/i.test(navigator.userAgent) && !navigator.standalone;

  useEffect(() => {
    const offer = (e) => setInstallPrompt(e);
    const done = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', offer);
    window.addEventListener('appinstalled', done);
    return () => {
      window.removeEventListener('beforeinstallprompt', offer);
      window.removeEventListener('appinstalled', done);
    };
  }, []);

  const handleInstall = async () => {
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  // Pending confirmation: { title, message, confirmLabel, resolve }.
  const [confirmReq, setConfirmReq] = useState(null);

  const askConfirm = (opts) => new Promise(resolve => setConfirmReq({ ...opts, resolve }));
  const closeConfirm = (ok) => {
    confirmReq?.resolve(ok);
    setConfirmReq(null);
  };
  const [audioEnabled, setAudioEnabled] = useState(diaryAudio.enabled);

  // Declared here so the handlers below reference it in source order
  // (it was previously declared after them, which worked only because
  // handlers run post-render).
  const currentUsername = user ? user.username : 'anonymous';

  useEffect(() => {
    const storedUser = JSON.parse(localStorage.getItem('inkbound_user') || 'null');
    if (storedUser) {
      setUser(storedUser);
    }
  }, []);

  useEffect(() => {
    if (user) {
      const stored = localStorage.getItem(`inkbound_persona_${user.username}`);
      // Older versions stored a free-text name here; anything that isn't a
      // known persona id falls back to the default.
      setPersona(PERSONA_OPTIONS.some(p => p.id === stored) ? stored : DEFAULT_PERSONA);
    }
  }, [user]);

  // Escape closes whichever overlay is on top.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (confirmReq) { confirmReq.resolve(false); setConfirmReq(null); }
      else if (showMemories) setShowMemories(false);
      else if (showSettings) setShowSettings(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmReq, showMemories, showSettings]);

  useEffect(() => {
    if (user) {
      fetchEntries();
      fetchMemories();
    }
  }, [user]);

  const handleLogin = (userData) => {
    setUser(userData);
    setIsOpen(true);
    diaryAudio.playPageFlip();
    diaryAudio.startAmbient();
  };

  const handleLogout = () => {
    localStorage.removeItem('inkbound_user');
    setUser(null);
    setIsOpen(false);
    setShowSettings(false);
    setPersona(DEFAULT_PERSONA);
  };

  const handleChoosePersona = (id) => {
    localStorage.setItem(`inkbound_persona_${currentUsername}`, id);
    setPersona(id);
  };

  const toggleAudio = () => {
    const on = diaryAudio.toggleAudio();
    setAudioEnabled(on);
    if (on) diaryAudio.startAmbient(); else diaryAudio.stopAmbient();
  };

  const openMemories = () => {
    setShowSettings(false);
    setShowMemories(true);
  };

  const handleClearMemory = async () => {
    const ok = await askConfirm({
      title: 'Clear the whole diary?',
      message: 'Every entry and everything the diary knows about you will be erased. This cannot be undone.',
      confirmLabel: 'Clear everything'
    });
    if (!ok) return;

    // Only log out once the server confirms the wipe; otherwise the writer
    // would believe their data is gone when it isn't.
    for (;;) {
      try {
        const res = await fetchWithTimeout(`${API_BASE}/reset`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: currentUsername })
        });
        if (res.ok) break;
      } catch (err) {
        console.warn('Reset error:', err);
      }
      const retry = await askConfirm({
        title: "Couldn't clear the diary",
        message: 'Nothing was erased. Check your connection and try again.',
        confirmLabel: 'Try again'
      });
      if (!retry) return;
    }

    diaryAudio.playInkSink();
    setEntries([]);
    setMemories([]);
    handleLogout();
  };

  const fetchEntries = async () => {
    try {
      const res = await fetchWithTimeout(`${API_BASE}/entries?username=${encodeURIComponent(currentUsername)}`);
      if (res.ok) {
        const data = await res.json();
        setEntries(data);
      }
    } catch (err) {
      console.warn("Backend offline, running in local diary mode:", err);
    }
  };

  const fetchMemories = async () => {
    try {
      const res = await fetchWithTimeout(`${API_BASE}/memories?username=${encodeURIComponent(currentUsername)}`);
      if (res.ok) {
        const data = await res.json();
        setMemories(data);
      }
    } catch (err) {
      console.warn("Backend offline, memory bank offline:", err);
    }
  };

  // Optimistic per-memory operations — the UI updates instantly, then the
  // list is re-fetched so it always settles to the server's truth.
  const handleDeleteMemory = async (id) => {
    setMemories(prev => prev.filter(m => m.id !== id));
    try {
      await fetchWithTimeout(`${API_BASE}/memories`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, username: currentUsername })
      });
    } catch (err) {
      console.warn('Delete memory failed:', err);
    }
    fetchMemories();
  };

  const handleUpdateMemory = async (id, value) => {
    setMemories(prev => prev.map(m => (m.id === id ? { ...m, value } : m)));
    try {
      await fetchWithTimeout(`${API_BASE}/memories`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, username: currentUsername, value })
      });
    } catch (err) {
      console.warn('Update memory failed:', err);
    }
    fetchMemories();
  };

  const handleDeleteEntry = async (id) => {
    setEntries(prev => prev.filter(e => e.id !== id));
    try {
      await fetchWithTimeout(`${API_BASE}/entries`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, username: currentUsername })
      });
    } catch (err) {
      console.warn('Delete entry failed:', err);
    }
    fetchEntries();
  };

  const handleOpenBook = () => {
    setIsOpen(true);
    diaryAudio.playPageFlip();
    diaryAudio.startAmbient();
  };

  // Reads the NDJSON stream produced by /api/interact:
  //   {"t":"chunk","v":"..."}  reply text deltas, in order
  //   {"t":"done", ...}        final payload, returned as the result
  // Falls back to plain-JSON parsing for servers that do not stream.
  const readInteractionStream = async (res, onChunk) => {
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('ndjson') || !res.body) {
      return res.json();
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let final = null;

    const handleLine = (line) => {
      if (!line) return;
      try {
        const evt = JSON.parse(line);
        if (evt.t === 'chunk' && typeof evt.v === 'string') {
          onChunk(evt.v);
        } else if (evt.t === 'done') {
          final = evt;
        }
      } catch { /* ignore malformed line */ }
    };

    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl;
      while ((nl = buffer.indexOf('\n')) !== -1) {
        handleLine(buffer.slice(0, nl).trim());
        buffer = buffer.slice(nl + 1);
      }
    }
    if (buffer.trim()) handleLine(buffer.trim());

    return final || { should_reply: true, response_text: '', extracted_memories: [] };
  };

  const handleInteract = async (userContent, onChunk = () => {}) => {
    setIsLoading(true);
    try {
      const res = await fetchWithTimeout(`${API_BASE}/interact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: userContent, persona, username: currentUsername })
      }, 40000);

      if (res.ok) {
        const data = await readInteractionStream(res, onChunk);
        fetchEntries();
        fetchMemories();
        setIsLoading(false);
        return data;
      }

      if (res.status === 429) {
        // Rate limited (see api/_lib/ratelimit.js). Say so in character rather
        // than silently degrading to the generic fallback reply — the writer
        // should know to wait a moment instead of thinking the diary broke.
        const wait = Number(res.headers.get('Retry-After')) || 0;
        const seconds = wait > 0 ? wait : 60;
        setIsLoading(false);
        return {
          should_reply: true,
          response_text: `The ink will not flow so quickly, my friend. The pages tire, as all things must. Return to me in about ${seconds} second${seconds === 1 ? '' : 's'} and we shall continue.`,
          extracted_memories: []
        };
      }
    } catch (err) {
      console.warn("API interact failed, fallback local response used:", err);
    }

    setIsLoading(false);
    const fallbackReply = `I hear your words. The ink fades, but the memory remains. What else do you wish to reveal to me?`;
    const localEntry = { id: Date.now(), content: userContent, response: fallbackReply };
    setEntries(prev => [...prev, localEntry]);
    return { should_reply: true, response_text: fallbackReply, extracted_memories: [] };
  };

  if (!user) {
    return <LoginPage onLogin={handleLogin} />;
  }

  return (
    <>
    <div className="book-wrapper">
      <div className="book-container">
        {!isOpen ? (
          <BookCover onOpen={handleOpenBook} username={user?.username} />
        ) : (
          <ParchmentSpread
            entries={entries}
            onInteract={handleInteract}
            onDeleteEntry={handleDeleteEntry}
            askConfirm={askConfirm}
            isLoading={isLoading}
            setShowSettings={setShowSettings}
          />
        )}
      </div>
    </div>

      {showSettings && (
        <div className="settings-overlay" onClick={() => setShowSettings(false)}>
          <div className="settings-panel" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={(e) => e.stopPropagation()}>
            <div className="settings-header">
              <h2 className="settings-title" id="settings-title">Settings</h2>
              <button className="settings-close" onClick={() => setShowSettings(false)} aria-label="Close settings" autoFocus>
                <X size={18} />
              </button>
            </div>

            <div className="settings-menu">
              <button className="settings-item" onClick={openMemories}>
                <Brain size={18} aria-hidden="true" />
                <span className="settings-item-text">What the diary knows</span>
                <span className="settings-item-meta">{memories.length}</span>
              </button>
              <button className="settings-item" onClick={toggleAudio} aria-pressed={audioEnabled}>
                {audioEnabled ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
                <span className="settings-item-text">Ambient sound</span>
                <span className="settings-item-meta">{audioEnabled ? 'On' : 'Off'}</span>
              </button>
              <button className="settings-item" onClick={() => exportDiaryMarkdown(entries, currentUsername)} disabled={entries.length === 0}>
                <Download size={18} aria-hidden="true" />
                <span className="settings-item-text">Download diary</span>
                <span className="settings-item-meta">.md</span>
              </button>
              {installPrompt && (
                <button className="settings-item" onClick={handleInstall}>
                  <Smartphone size={18} aria-hidden="true" />
                  <span className="settings-item-text">Install Inkbound</span>
                </button>
              )}
              {isIosBrowser && (
                <p className="settings-note settings-install-hint">
                  <Smartphone size={16} aria-hidden="true" /> To install, tap Share, then Add to Home Screen.
                </p>
              )}
            </div>

            <div className="settings-section">
              <label className="settings-label" htmlFor="persona-select">Who writes back</label>
              <select
                id="persona-select"
                className="form-input persona-select"
                value={persona}
                onChange={(e) => handleChoosePersona(e.target.value)}
                aria-describedby="persona-blurb"
              >
                {PERSONA_OPTIONS.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <p className="settings-note persona-blurb" id="persona-blurb">
                {PERSONA_OPTIONS.find(p => p.id === persona)?.blurb}
              </p>
            </div>

            <div className="settings-section settings-footer">
              <p className="settings-note">Writing as {currentUsername}</p>
              <button className="settings-item" onClick={handleLogout}>
                <span className="settings-item-text">Log out</span>
              </button>
              <button className="settings-item settings-danger" onClick={handleClearMemory}>
                <span className="settings-item-text">Clear all entries and memories</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {showMemories && (
        <MemoryModal
          memories={memories}
          onClose={() => setShowMemories(false)}
          onDelete={handleDeleteMemory}
          onUpdate={handleUpdateMemory}
        />
      )}

      {confirmReq && (
        <ConfirmModal
          title={confirmReq.title}
          message={confirmReq.message}
          confirmLabel={confirmReq.confirmLabel}
          onClose={closeConfirm}
        />
      )}
    </>
  );
}