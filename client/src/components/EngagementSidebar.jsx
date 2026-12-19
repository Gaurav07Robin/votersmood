import React, { useState, useEffect } from 'react';
import { api } from '../api/client';

const TARGET_SCOPES = [
  { value: 'mh2024', label: 'Maharashtra 2024 Assembly Elections' },
  { value: 'delhi2025', label: 'Delhi 2025 Assembly Elections' },
  { value: 'bihar2025', label: 'Bihar 2025 Assembly Elections' },
  { value: 'wb2026', label: 'West Bengal 2026 Assembly Elections' },
  { value: 'up2027', label: 'Uttar Pradesh 2027 Assembly Elections' },
  { value: 'central', label: 'Central Government Administration' }
];

export default function EngagementSidebar() {
  const [trending, setTrending] = useState([]);

  useEffect(() => {
    api.getCommunityPolls().then(data => {
      const pollsList = Array.isArray(data) ? data : (data?.polls || []);
      const counts = {};
      pollsList.forEach(p => {
        if (p.targetElection) {
          counts[p.targetElection] = (counts[p.targetElection] || 0) + 1;
        }
      });

      const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
      setTrending(sorted);
    }).catch(() => {});
  }, []);

  const getLabel = (val) => {
    const found = TARGET_SCOPES.find(s => s.value === val);
    return found ? found.label : val;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
      <div>
        <div className="broadsheet-section-header">
          <h3 className="broadsheet-section-title">Active Electoral Jurisdictions</h3>
        </div>
        <div className="gazette-card" style={{ padding: '18px 20px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {trending.length > 0 ? trending.map(([election, count], idx) => (
              <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '10px', borderBottom: idx !== trending.length - 1 ? '1px solid var(--rule-light)' : 'none', gap: '10px' }}>
                <span style={{ fontFamily: 'var(--font-serif)', fontSize: '14px', fontWeight: 700, color: 'var(--ink-black)', lineHeight: 1.3 }}>
                  {getLabel(election)}
                </span>
                <span className="badge badge-verified" style={{ flexShrink: 0 }}>
                  {count} BALLOTS
                </span>
              </div>
            )) : (
              <div style={{ fontFamily: 'var(--font-editorial)', fontStyle: 'italic', fontSize: '14px', color: 'var(--ink-pewter)' }}>
                No community ballots indexed yet.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
