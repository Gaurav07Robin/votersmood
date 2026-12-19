import React from 'react';

export default function ConfirmModal({ isOpen, title = 'Confirm Desk Action', message = 'Proceed with this record modification?', confirmText = 'Confirm', onConfirm, onClose }) {
  if (!isOpen) return null;

  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(10, 10, 10, 0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: '16px' }}>
      <div style={{ backgroundColor: 'var(--paper-sheet)', border: '2px solid var(--ink-black)', boxShadow: 'var(--shadow-modal)', width: '100%', maxWidth: '420px', padding: '24px' }}>
        <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, margin: '0 0 8px 0', color: 'var(--ink-black)' }}>
          {title}
        </h3>
        <p style={{ fontFamily: 'var(--font-editorial)', fontSize: '15px', color: 'var(--ink-graphite)', margin: '0 0 20px 0', lineHeight: 1.55 }}>
          {message}
        </p>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="button" onClick={onConfirm} className="btn-primary">
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
