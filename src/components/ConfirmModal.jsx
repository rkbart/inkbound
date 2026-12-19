import React from 'react';

// Themed replacement for window.confirm. Rendered by App, which resolves the
// pending askConfirm() promise with true (confirm) or false (cancel, Escape,
// backdrop click). Cancel gets focus: the safe choice for destructive actions.
export default function ConfirmModal({ title, message, confirmLabel = 'Confirm', onClose }) {
  return (
    <div className="memory-modal-overlay confirm-overlay" onClick={() => onClose(false)}>
      <div
        className="confirm-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-message"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="confirm-title" id="confirm-title">{title}</h2>
        <p className="confirm-message" id="confirm-message">{message}</p>
        <div className="confirm-actions">
          <button className="confirm-cancel" onClick={() => onClose(false)} autoFocus>Cancel</button>
          <button className="confirm-danger" onClick={() => onClose(true)}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
