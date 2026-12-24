import React from 'react';
import { getVibrantPartyColor } from '../utils/party_utils';
import PartyBadge from './PartyBadge';

/**
 * Reusable vivid semicircular seat/vote hemicycle dot-arc (same visual language as Kalyan LS & KDMC).
 * Supports both integer seat counts (`items: [{ party, count }]`) and percentage shares (`items: [{ party, pct }]`).
 */
export default function ChamberHemicycle({
  items = [],
  total = 0,
  centerValue = '',
  centerLabel = '',
  maxDots = 122,
  showStackedBar = true,
  showLegend = true
}) {
  const cleanItems = (items || []).filter(it => (Number(it.value) || 0) > 0);
  if (cleanItems.length === 0) return null;

  const sumVal = total > 0 ? total : cleanItems.reduce((s, it) => s + (Number(it.value) || 0), 0);
  const dotTarget = Math.min(maxDots, Math.max(40, Math.round(sumVal <= maxDots ? sumVal : 100)));

  const dotsData = [];
  cleanItems.forEach(it => {
    const color = it.color || getVibrantPartyColor(it.party);
    const n = sumVal > 0 ? Math.round((Number(it.value) / sumVal) * dotTarget) : 0;
    for (let k = 0; k < n && dotsData.length < dotTarget; k++) {
      dotsData.push({ label: it.party, color });
    }
  });
  while (dotsData.length < dotTarget && cleanItems.length > 0) {
    const last = cleanItems[cleanItems.length - 1];
    dotsData.push({ label: last.party, color: last.color || getVibrantPartyColor(last.party) });
  }

  const weights = [14, 18, 21, 23, 26];
  const weightSum = weights.reduce((a, b) => a + b, 0);
  const rows = weights.map((w, idx) => ({
    r: 58 + idx * 14,
    count: Math.max(8, Math.round((w / weightSum) * dotsData.length))
  }));
  // Ensure sum of row capacities covers all dots
  const capDiff = dotsData.length - rows.reduce((s, r) => s + r.count, 0);
  rows[rows.length - 1].count += capDiff;

  const arcDots = [];
  let di = 0;
  rows.forEach(({ r, count }) => {
    const safeCount = Math.max(1, count);
    for (let i = 0; i < safeCount && di < dotsData.length; i++, di++) {
      const angle = Math.PI - (i / Math.max(1, safeCount - 1)) * Math.PI;
      arcDots.push({
        x: Number((150 + r * Math.cos(angle)).toFixed(1)),
        y: Number((132 - r * Math.sin(angle)).toFixed(1)),
        color: dotsData[di].color,
        label: dotsData[di].label
      });
    }
  });

  return (
    <div>
      {showStackedBar && (
        <div style={{ display: 'flex', height: '12px', width: '100%', overflow: 'hidden', border: '1px solid #0F172A', marginBottom: '14px' }}>
          {cleanItems.map((it, idx) => {
            const pct = sumVal > 0 ? (Number(it.value) / sumVal) * 100 : 0;
            return (
              <div
                key={`${it.party}-${idx}`}
                title={`${it.party}: ${it.display || it.value} (${pct.toFixed(1)}%)`}
                style={{ width: `${pct}%`, backgroundColor: it.color || getVibrantPartyColor(it.party) }}
              />
            );
          })}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '24px', padding: '14px 12px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
        <svg viewBox="0 0 300 148" style={{ width: '100%', maxWidth: '330px', height: 'auto', display: 'block' }} aria-label={centerLabel || 'Chamber Distribution'}>
          {arcDots.map((d, idx) => (
            <circle key={idx} cx={d.x} cy={d.y} r="4.5" fill={d.color}>
              <title>{d.label}</title>
            </circle>
          ))}
          <text x="150" y="114" textAnchor="middle" fontFamily="var(--font-serif)" fontSize="26" fontWeight="900" fill="#0F172A">
            {centerValue || sumVal}
          </text>
          <text x="150" y="130" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9.5" fontWeight="700" fill="#475569" letterSpacing="1">
            {centerLabel}
          </text>
        </svg>

        {showLegend && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', minWidth: '215px', maxWidth: '300px', flex: '0 1 260px', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
            {cleanItems.slice(0, 8).map((it, idx) => {
              const color = it.color || getVibrantPartyColor(it.party);
              return (
                <div
                  key={`${it.party}-lg-${idx}`}
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '14px', borderBottom: '1px dashed #CBD5E1', paddingBottom: '3px' }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                    <i style={{ display: 'inline-block', width: 8, height: 8, backgroundColor: color, flexShrink: 0 }} />
                    <PartyBadge party={it.party} size={15} compact />
                  </span>
                  <strong style={{ color: '#0F172A', whiteSpace: 'nowrap' }}>{it.display ?? it.value}</strong>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
