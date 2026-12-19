import React, { useState } from 'react';
import { X, Brain, Trash2, Pencil } from 'lucide-react';

// "What the diary knows": the facts extracted from the writer's entries,
// grouped by category. Each can be rewritten or removed; App performs the
// operations via onUpdate/onDelete.

// Display order and plain-language headings for the categories the model
// uses. Anything else lands in "Other things".
const GROUPS = [
  ['Identity', 'Who you are'],
  ['Relationship', 'People in your life'],
  ['Desire', 'Hopes and wants'],
  ['Fear', 'Fears'],
  ['Secret', 'Secrets'],
  ['Fact', 'Other things']
];
const KNOWN = new Set(GROUPS.map(([c]) => c));

export default function MemoryModal({ memories, onClose, onDelete, onUpdate }) {
  const [editingId, setEditingId] = useState(null);
  const [editValue, setEditValue] = useState('');

  // The system "Persona" row is not something the diary learned about you.
  const visible = memories.filter(m => m.category !== 'Persona');
  const groups = GROUPS
    .map(([cat, label]) => [label, visible.filter(m => (KNOWN.has(m.category) ? m.category : 'Fact') === cat)])
    .filter(([, items]) => items.length > 0);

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
      <div className="memory-modal" role="dialog" aria-modal="true" aria-labelledby="memory-title" onClick={(e) => e.stopPropagation()}>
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
          {visible.length === 0
            ? 'Nothing yet.'
            : `${visible.length} ${visible.length === 1 ? 'thing' : 'things'} learned from your entries. Every reply draws on these, so fix or remove anything that's wrong.`}
        </p>

        <div className="memory-modal-list">
          {visible.length === 0 ? (
            <p className="memory-modal-empty">
              Write in the diary and what it learns about you will appear here.
            </p>
          ) : (
            groups.map(([label, items]) => (
              <section key={label} className="memory-group">
                <h3 className="memory-group-title">{label}</h3>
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
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
