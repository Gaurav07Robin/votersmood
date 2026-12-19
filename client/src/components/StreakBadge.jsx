import React, { useState } from 'react';

export default function StreakBadge({ isVerified = false, size = '15px', fontSize = '9.5px' }) {
  const [isHovered, setIsHovered] = useState(false);

  const tooltipText = isVerified
    ? '7-DAY STREAK — Verified Gazette Contributor ✓'
    : 'CONTRIBUTE 7 CONSECUTIVE DAYS TO CLAIM VERIFIED STAMP';

  return (
    <div
      style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <span
        title={tooltipText}
        style={{
          color: '#FFFFFF',
          backgroundColor: 'var(--ink-black)',
          width: size,
          height: size,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: fontSize,
          fontFamily: 'var(--font-mono)',
          fontWeight: 800,
          border: '1px solid var(--ink-black)',
          flexShrink: 0,
          cursor: 'pointer'
        }}
      >
        ✓
      </span>

      {isHovered && (
        <div
          style={{
            position: 'absolute',
            bottom: '135%',
            left: '50%',
            transform: 'translateX(-50%)',
            backgroundColor: 'var(--ink-black)',
            color: '#FFFFFF',
            border: '1px solid #FFFFFF',
            outline: '1px solid var(--ink-black)',
            padding: '5px 10px',
            fontSize: '10px',
            fontFamily: 'var(--font-mono)',
            letterSpacing: '0.05em',
            whiteSpace: 'nowrap',
            zIndex: 9999,
            pointerEvents: 'none'
          }}
        >
          {tooltipText}
        </div>
      )}
    </div>
  );
}
