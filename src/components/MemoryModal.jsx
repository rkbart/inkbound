import React, { useState } from 'react';
import { X, Brain, Trash2, Pencil, Search, ChevronRight } from 'lucide-react';
import { groupMemories, SEARCH_FROM, COLLAPSE_FROM, GROUP_PREVIEW } from '../utils/memoryGroups';

// "What the diary knows": the facts extracted from the writer's entries,
// grouped by category. Each can be rewritten or removed; App performs the
// operations via onUpdate/onDelete. Large diaries get collapsible groups,
// a search box and per-group "Show all" (thresholds in memoryGroups.js).

export default function MemoryModal({ memories, onClose, onDelete, onUpdate }) {
  const [editingId, setEditingId] = useState(null);
  const [editValue, setEditValue] = useState('');
  const [query, setQuery] = useState('');
  // Per-group open/expanded choices the writer made; unset groups use the default.
  const [open, setOpen] = useState({});
  const [showAll, setShowAll] = useState({});

  const allGroups = groupMemories(memories);
  const total = allGroups.reduce((n, g) => n + g.items.length, 0);
  const searching = query.trim() !== '';
  const groups = searching ? groupMemories(memories, query) : allGroups;
  const shown = groups.reduce((n, g) => n + g.items.length, 0);
  // Small diaries show everything; large ones open only the first group.
  const isOpen = (g, i) => searching || (open[g.category] ?? (total < COLLAPSE_FROM || i === 0));

  const startEdit = (mem) => {
    setEditingId(mem.id);
    setEditValue(mem.value);
  };

  const saveEdit = async (mem) => {
    const value = editValue.trim();
    if (value && value !== mem.value) await onUpdate(mem.id, value);
    setEditingId(null);
  };

  return (
    <div className="memory-modal-overlay" onClick={onClose}>
      <div className={`memory-modal ${total >= SEARCH_FROM ? 'large' : ''}`} role="dialog" aria-modal="true" aria-labelledby="memory-title" onClick={(e) => e.stopPropagation()}>
        <div className="memory-modal-header">
          <div className="memory-modal-title">
            <Brain size={20} aria-hidden="true" />
            <h2 id="memory-title">What the diary knows</h2>
          </div>
          <button onClick={onClose} className="settings-close" aria-label="Close" autoFocus>
            <X size={18} />
          </button>
        </div>

        <p className="memory-modal-subtitle">
          {total === 0
            ? 'Nothing yet.'
            : `${total} ${total === 1 ? 'thing' : 'things'} learned from your entries. Every reply draws on these, so fix or remove anything that's wrong.`}
        </p>

        {total >= SEARCH_FROM && (
          <div className="memory-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape' && query) { e.stopPropagation(); setQuery(''); } }}
              placeholder="Search what the diary knows"
              aria-label="Search what the diary knows"
            />
            {searching && <span className="memory-search-count" aria-live="polite">{shown} found</span>}
          </div>
        )}

        <div className="memory-modal-list">
          {total === 0 ? (
            <p className="memory-modal-empty">
              Write in the diary and what it learns about you will appear here.
            </p>
          ) : groups.length === 0 ? (
            <p className="memory-modal-empty">Nothing matches "{query.trim()}".</p>
          ) : (
            groups.map((g, i) => {
              const expanded = searching || showAll[g.category];
              const items = expanded ? g.items : g.items.slice(0, GROUP_PREVIEW);
              return (
              <details
                key={g.category}
                className="memory-group"
                open={isOpen(g, i)}
                onToggle={(e) => {
                  const next = e.currentTarget.open;
                  if (!searching && next !== isOpen(g, i)) setOpen(o => ({ ...o, [g.category]: next }));
                }}
              >
                <summary className="memory-group-title">
                  <ChevronRight size={16} className="memory-group-chevron" aria-hidden="true" />
                  <span>{g.label}</span>
                  <span className="memory-group-count">{g.items.length}</span>
                </summary>
                <ul className="memory-group-list">
                  {items.map((mem) => (
                    <li key={mem.id || mem.key} className={`memory-item ${editingId === mem.id ? 'editing' : ''}`}>
                      <div className="memory-item-body">
                        <span className="memory-item-key">{mem.key === 'User Name' ? 'Your name' : mem.key}</span>
                        {editingId === mem.id ? (
                          <>
                            <textarea
                              className="memory-edit-input"
                              value={editValue}
                              rows={2}
                              autoFocus
                              aria-label={`Rewrite ${mem.key}`}
                              onChange={(e) => setEditValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); saveEdit(mem); }
                                // Cancel the edit only; don't let App's Escape close the dialog.
                                if (e.key === 'Escape') { e.stopPropagation(); setEditingId(null); }
                              }}
                            />
                            <div className="memory-edit-actions">
                              <button className="confirm-cancel" onClick={() => setEditingId(null)}>Cancel</button>
                              <button className="btn-quill" onClick={() => saveEdit(mem)}>Save</button>
                            </div>
                          </>
                        ) : (
                          <span className="memory-item-value">{mem.value}</span>
                        )}
                      </div>
                      {editingId !== mem.id && (
                        <div className="memory-item-actions">
                          <button className="memory-action" aria-label={`Edit ${mem.key}`} title="Edit" onClick={() => startEdit(mem)}>
                            <Pencil size={15} />
                          </button>
                          <button className="memory-action memory-action-delete" aria-label={`Forget ${mem.key}`} title="Forget" onClick={() => onDelete(mem.id)}>
                            <Trash2 size={15} />
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
                {!expanded && g.items.length > GROUP_PREVIEW && (
                  <button className="memory-show-all" onClick={() => setShowAll(s => ({ ...s, [g.category]: true }))}>
                    Show all {g.items.length}
                  </button>
                )}
              </details>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
