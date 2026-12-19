// Groups "What the diary knows" for display and filters it by a search query.
// Pure, so it is testable without a browser (see tests/unit/memoryGroups.test.js).

// Display order and plain-language headings for the categories the model
// uses. Anything else lands in "Other things".
export const GROUPS = [
  ['Identity', 'Who you are'],
  ['Relationship', 'People in your life'],
  ['Desire', 'Hopes and wants'],
  ['Fear', 'Fears'],
  ['Secret', 'Secrets'],
  ['Fact', 'Other things']
];
const KNOWN = new Set(GROUPS.map(([c]) => c));

// Thresholds for when the list switches to its "large diary" behaviour.
export const SEARCH_FROM = 20;     // show the search box from this many facts
export const COLLAPSE_FROM = 16;   // collapse all but the first group from this many
export const GROUP_PREVIEW = 5;    // facts shown per group before "Show all"

/**
 * Returns [{ category, label, items }] in display order, empty groups
 * dropped. Items keep their incoming order (the API sorts by importance,
 * then most recently seen). A query keeps facts whose key or value contains
 * it, case-insensitively. The system "Persona" row is never shown, and the
 * writer's name ("User Name") is left out: the dialog shows it on its own line.
 */
export function groupMemories(memories, query = '') {
  const q = query.trim().toLowerCase();
  const visible = memories.filter(m =>
    m.category !== 'Persona' &&
    m.key !== 'User Name' &&
    (!q || `${m.key} ${m.value}`.toLowerCase().includes(q))
  );
  return GROUPS
    .map(([category, label]) => ({
      category,
      label,
      items: visible.filter(m => (KNOWN.has(m.category) ? m.category : 'Fact') === category)
    }))
    .filter(g => g.items.length > 0);
}
