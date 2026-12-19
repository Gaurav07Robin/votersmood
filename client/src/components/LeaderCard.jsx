import React, { useState, useEffect, useRef } from 'react';
import ShareLeaderModal from './ShareLeaderModal';
import { getPartyFlag } from '../utils/party_utils';

export default function LeaderCard({ leader, rank, onSelect }) {
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isHighlighted, setIsHighlighted] = useState(false);

  const cardRef = useRef(null);
  const cleanSlug = (leader?.id || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-');

  useEffect(() => {
    if (!leader?.id) return;

    const urlParams = new URLSearchParams(window.location.search);
    const targetLeaderId = urlParams.get('leader');
    const hashId = window.location.hash.replace('#leader-', '');

    if (targetLeaderId === leader.id || targetLeaderId === cleanSlug || hashId === leader.id || hashId === cleanSlug) {
      setIsHighlighted(true);
      setTimeout(() => {
        if (cardRef.current) {
          cardRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 300);

      const timer = setTimeout(() => setIsHighlighted(false), 4000);
      return () => clearTimeout(timer);
    }
  }, [leader?.id, cleanSlug]);

  const handleOpenExternalWebsite = (e) => {
    e.stopPropagation();
    if (leader.website) {
      let url = leader.website.trim();
      if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleOpenShareModal = (e) => {
    e.stopPropagation();
    setIsShareOpen(true);
  };

  const photoUrl = leader.profilePhoto || leader.profilePhotoUrl || leader.photoURL;

  return (
    <>
      <article
        id={`leader-${leader.id}`}
        ref={cardRef}
        onClick={() => onSelect && onSelect(leader.id)}
        className="gazette-card"
        style={{
          borderTop: '2px solid var(--ink-black)',
          outline: isHighlighted ? '2px solid var(--ink-black)' : 'none',
          padding: '18px 20px',
          cursor: 'pointer',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: '12px'
        }}
      >
        <div>
          {/* Header Stamps Bar */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '6px' }}>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
              {rank && (
                <span className="badge badge-official">
                  NO. {String(rank).padStart(2, '0')}
                </span>
              )}
              <span className="badge badge-official" style={{ gap: '5px' }}>
                {getPartyFlag(leader.party) && (
                  <img
                    src={getPartyFlag(leader.party)}
                    alt=""
                    loading="lazy"
                    style={{ width: '13px', height: '13px', objectFit: 'contain', backgroundColor: '#FFFFFF', padding: '1px' }}
                  />
                )}
                <span>{leader.party}</span>
              </span>
              <span className="badge badge-verified">{leader.type || leader.repType}</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <button
                type="button"
                onClick={handleOpenShareModal}
                title={`Share ${leader.name} Dossier`}
                className="btn-ghost"
                style={{ fontSize: '9.5px', padding: '2px 6px', border: '1px solid var(--rule-hairline)' }}
              >
                SHARE
              </button>
              {leader.website && (
                <button
                  type="button"
                  onClick={handleOpenExternalWebsite}
                  title={`Official Record: ${leader.website}`}
                  className="btn-ghost"
                  style={{ fontSize: '9.5px', padding: '2px 6px', border: '1px solid var(--rule-hairline)' }}
                >
                  RECORD ↗
                </button>
              )}
            </div>
          </div>

          {/* Framed Monochrome Portrait & Name */}
          <a
            href={`/directory/${cleanSlug}`}
            onClick={(e) => {
              e.preventDefault();
              if (onSelect) onSelect(leader.id);
            }}
            style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '14px', color: 'inherit' }}
          >
            {photoUrl ? (
              <img
                src={photoUrl}
                alt={leader.name}
                style={{ width: '48px', height: '48px', objectFit: 'cover', border: '1px solid var(--ink-black)', padding: '1px', flexShrink: 0, backgroundColor: 'var(--paper-tint)' }}
              />
            ) : (
              <div style={{ width: '48px', height: '48px', backgroundColor: 'var(--ink-black)', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, flexShrink: 0 }}>
                {leader.name?.charAt(0)}
              </div>
            )}

            <div style={{ minWidth: 0 }}>
              <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '19px', fontWeight: 800, color: 'var(--ink-black)', margin: 0, lineHeight: 1.2 }}>
                {leader.name}
              </h3>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-slate)', marginTop: '3px' }}>
                {leader.constituency}, {leader.state}
              </div>
            </div>
          </a>

          {leader.portfolio && (
            <p style={{ fontFamily: 'var(--font-editorial)', fontStyle: 'italic', fontSize: '13.5px', color: 'var(--ink-graphite)', margin: '10px 0 0 0', lineHeight: 1.45 }}>
              {leader.portfolio}
            </p>
          )}
        </div>

        {/* Footer Ledger Line */}
        <div style={{ borderTop: '1px solid var(--rule-light)', paddingTop: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700, color: 'var(--ink-black)', letterSpacing: '0.04em' }}>
          <span>
            {(leader.pulse?.totalRatings || 0) > 0
              ? `${leader.pulse.approvalPct}% APPROVAL (${leader.pulse.totalRatings} BALLOTS)`
              : 'INSPECT DOSSIER & SCORECARD'}
          </span>
          <span>→</span>
        </div>
      </article>

      <ShareLeaderModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        leader={leader}
      />
    </>
  );
}
