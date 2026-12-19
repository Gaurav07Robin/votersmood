import React from 'react';

export default function EmptyState({
  icon = '§',
  title = 'No Archival Entries Found',
  description = 'There are no records matching this selection in the current edition.',
  actionLabel,
  onAction
}) {
  return (
    <div
      className="gazette-card"
      style={{
        textAlign: 'center',
        padding: '48px 24px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '10px',
        margin: '16px 0',
        borderTop: '2px solid var(--ink-black)'
      }}
    >
      <div style={{ fontFamily: 'var(--font-serif)', fontSize: '28px', fontWeight: 900, lineHeight: 1, color: 'var(--ink-black)' }}>{icon}</div>
      <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '21px', fontWeight: 800, margin: 0, color: 'var(--ink-black)' }}>
        {title}
      </h3>
      <p style={{ fontFamily: 'var(--font-editorial)', fontStyle: 'italic', fontSize: '15px', color: 'var(--ink-slate)', maxWidth: '440px', margin: 0 }}>
        {description}
      </p>

      {actionLabel && onAction && (
        <button type="button" onClick={onAction} className="btn-primary" style={{ marginTop: '12px' }}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}
