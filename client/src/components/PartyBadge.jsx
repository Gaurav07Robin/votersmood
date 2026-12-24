import React, { useState } from 'react';
import { getPartyFlag, getVibrantPartyColor } from '../utils/party_utils';

/**
 * Reusable political party emblem + code badge.
 * Always prefers the downloaded official party image from /party-symbols/,
 * rendered cleanly in true color (.party-symbol-img bypasses grayscale).
 */
export default function PartyBadge({
  party,
  size = 18,
  showLabel = true,
  labelStyle = {},
  boxed = false,
  compact = false,
  title
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const label = String(party || 'IND').trim();
  const upper = label.toUpperCase();
  const imgUrl = !imgFailed ? getPartyFlag(label) : null;
  const accent = getVibrantPartyColor(label);
  const isInd = upper === 'IND' || upper === 'INDEPENDENT';

  const emblem = imgUrl ? (
    <img
      src={imgUrl}
      alt={`${label} symbol`}
      loading="lazy"
      className="party-symbol-img"
      onError={() => setImgFailed(true)}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        objectFit: 'contain',
        backgroundColor: '#FFFFFF',
        border: boxed ? `1px solid ${accent}` : '1px solid #E2E8F0',
        padding: size >= 30 ? '4px' : '1.5px',
        display: 'block',
        flexShrink: 0
      }}
    />
  ) : (
    <span
      aria-hidden="true"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: isInd ? '#F1F5F9' : `${accent}18`,
        border: `1px solid ${isInd ? '#94A3B8' : accent}`,
        color: isInd ? '#475569' : accent,
        fontFamily: 'var(--font-mono)',
        fontSize: `${Math.max(8, Math.round(size * 0.42))}px`,
        fontWeight: 900,
        lineHeight: 1,
        flexShrink: 0
      }}
    >
      {isInd ? '○' : label.replace(/[^A-Z0-9]/gi, '').slice(0, 2).toUpperCase() || '•'}
    </span>
  );

  if (!showLabel) {
    return (
      <span title={title || label} style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
        {emblem}
      </span>
    );
  }

  return (
    <span
      title={title || label}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: compact ? '5px' : '6px',
        fontFamily: 'var(--font-mono)',
        fontSize: compact ? '10px' : '11px',
        fontWeight: 800,
        color: '#0F172A',
        lineHeight: 1.1,
        whiteSpace: 'nowrap',
        ...(boxed ? {
          backgroundColor: '#FFFFFF',
          border: `1px solid ${accent}66`,
          padding: compact ? '2px 6px 2px 3px' : '3px 8px 3px 4px'
        } : {}),
        ...labelStyle
      }}
    >
      {emblem}
      <span style={labelStyle.color ? { color: labelStyle.color } : undefined}>{label}</span>
    </span>
  );
}
