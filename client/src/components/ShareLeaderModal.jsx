import React, { useState } from 'react';
import { useToast } from './Toast';

export default function ShareLeaderModal({ isOpen, onClose, leader }) {
  const { showSuccess } = useToast();
  const [copied, setCopied] = useState(false);

  if (!isOpen || !leader) return null;

  const slug = (leader.id || leader.name || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-');
  const leaderUrl = `${window.location.origin}/directory/${slug}`;
  const shareText = `Inspect public dossier & open inquiries for ${leader.name} (${leader.party} • ${leader.constituency}, ${leader.state}) in The Opinar Gazette:`;

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(leaderUrl).then(() => {
      setCopied(true);
      showSuccess(`Dossier link copied for ${leader.name}.`);
      setTimeout(() => setCopied(false), 2500);
    });
  };

  const handleShareX = () => {
    window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(leaderUrl)}`, '_blank', 'noopener,noreferrer');
  };

  const handleShareWhatsApp = () => {
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(`${shareText}\n\n${leaderUrl}`)}`, '_blank', 'noopener,noreferrer');
  };

  const handleShareLinkedIn = () => {
    window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(leaderUrl)}`, '_blank', 'noopener,noreferrer');
  };

  const handleShareInstagram = () => {
    navigator.clipboard?.writeText(`${shareText}\n${leaderUrl}`).then(() => {
      showSuccess('Citation & link copied to clipboard.');
    });
  };

  return (
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(10, 10, 10, 0.72)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ width: '100%', maxWidth: '460px', backgroundColor: 'var(--paper-sheet)', border: '2px solid var(--ink-black)', boxShadow: 'var(--shadow-modal)', padding: '24px' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '4px double var(--ink-black)', paddingBottom: '10px' }}>
          <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, margin: 0 }}>
            Circulate Representative Dossier
          </h3>
          <button type="button" onClick={onClose} className="btn-ghost" style={{ padding: '2px 6px' }}>✕</button>
        </div>

        <div style={{ backgroundColor: 'var(--paper-tint)', border: '1px solid var(--rule-hairline)', padding: '14px', marginBottom: '18px', display: 'flex', alignItems: 'center', gap: '12px' }}>
          {leader.profilePhoto || leader.photoURL ? (
            <img
              src={leader.profilePhoto || leader.photoURL}
              alt={leader.name}
              style={{ width: '48px', height: '48px', objectFit: 'cover', border: '1px solid var(--ink-black)', flexShrink: 0 }}
            />
          ) : (
            <div style={{ width: '48px', height: '48px', backgroundColor: 'var(--ink-black)', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, flexShrink: 0 }}>
              {leader.name?.charAt(0)}
            </div>
          )}
          <div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: '18px', fontWeight: 800, color: 'var(--ink-black)' }}>
              {leader.name}
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-slate)' }}>
              {leader.constituency}, {leader.state} ({leader.party} • {leader.type || leader.repType})
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '18px' }}>
          <button type="button" onClick={handleShareX} className="btn-primary" style={{ width: '100%' }}>𝕏 DISPATCH ON X</button>
          <button type="button" onClick={handleShareWhatsApp} className="btn-secondary" style={{ width: '100%' }}>WHATSAPP WIRE</button>
          <button type="button" onClick={handleShareLinkedIn} className="btn-secondary" style={{ width: '100%' }}>LINKEDIN</button>
          <button type="button" onClick={handleShareInstagram} className="btn-secondary" style={{ width: '100%' }}>COPY CITATION</button>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', backgroundColor: 'var(--paper-canvas)', padding: '6px 8px 6px 12px', border: '1px solid var(--ink-black)' }}>
          <input
            type="text"
            readOnly
            value={leaderUrl}
            className="borderless-input"
            style={{ flex: 1, fontSize: '11.5px', fontFamily: 'var(--font-mono)', padding: 0 }}
          />
          <button type="button" onClick={handleCopyLink} className="btn-primary" style={{ height: '30px', padding: '0 12px', fontSize: '10.5px' }}>
            {copied ? '✓ COPIED' : 'COPY URL'}
          </button>
        </div>
      </div>
    </div>
  );
}
