import React, { useState } from 'react';
import { useToast } from './Toast';

export default function SharePostModal({ isOpen, onClose, post }) {
  const { showSuccess } = useToast();
  const [copied, setCopied] = useState(false);

  if (!isOpen || !post) return null;

  const postUrl = `${window.location.origin}/?post=${post.id}#post-${post.id}`;
  const shareText = `Public correspondence by ${post.authorName || 'a Verified Citizen'} in The Opinar Gazette: "${post.content ? post.content.substring(0, 100) + '...' : ''}"`;

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(postUrl).then(() => {
      setCopied(true);
      showSuccess('Letter URL copied to clipboard.');
      setTimeout(() => setCopied(false), 2500);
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
            Circulate Public Letter
          </h3>
          <button type="button" onClick={onClose} className="btn-ghost" style={{ padding: '2px 6px' }}>✕</button>
        </div>

        <div style={{ backgroundColor: 'var(--paper-tint)', border: '1px solid var(--rule-hairline)', padding: '12px 14px', marginBottom: '18px' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 700, color: 'var(--ink-pewter)', marginBottom: '4px' }}>
            BY {(post.authorName || 'VERIFIED CITIZEN').toUpperCase()}
          </div>
          <div style={{ fontFamily: 'var(--font-editorial)', fontStyle: 'italic', fontSize: '14px', lineHeight: 1.5, color: 'var(--ink-charcoal)' }}>
            “{post.content ? (post.content.length > 120 ? post.content.substring(0, 120) + '…' : post.content) : ''}”
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '18px' }}>
          <button type="button" onClick={() => window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(postUrl)}`, '_blank', 'noopener,noreferrer')} className="btn-primary" style={{ width: '100%' }}>𝕏 DISPATCH ON X</button>
          <button type="button" onClick={() => window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(`${shareText}\n\n${postUrl}`)}`, '_blank', 'noopener,noreferrer')} className="btn-secondary" style={{ width: '100%' }}>WHATSAPP WIRE</button>
          <button type="button" onClick={() => window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(postUrl)}`, '_blank', 'noopener,noreferrer')} className="btn-secondary" style={{ width: '100%' }}>LINKEDIN</button>
          <button type="button" onClick={() => navigator.clipboard?.writeText(`${shareText}\n${postUrl}`).then(() => showSuccess('Citation copied.'))} className="btn-secondary" style={{ width: '100%' }}>COPY CITATION</button>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', backgroundColor: 'var(--paper-canvas)', padding: '6px 8px 6px 12px', border: '1px solid var(--ink-black)' }}>
          <input type="text" readOnly value={postUrl} className="borderless-input" style={{ flex: 1, fontSize: '11.5px', fontFamily: 'var(--font-mono)', padding: 0 }} />
          <button type="button" onClick={handleCopyLink} className="btn-primary" style={{ height: '30px', padding: '0 12px', fontSize: '10.5px' }}>
            {copied ? '✓ COPIED' : 'COPY URL'}
          </button>
        </div>
      </div>
    </div>
  );
}
