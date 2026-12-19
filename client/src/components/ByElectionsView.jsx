import React, { useState, useEffect, useMemo } from 'react';
import { Helmet } from 'react-helmet-async';
import { api } from '../api/client';
import { db } from '../firebase';
import { collection, getDocs } from 'firebase/firestore';
import { getPartySymbol, getPartyFlag } from '../utils/party_utils';
import { BY_ELECTIONS_DATA } from '../data/by_elections_data';
import Search from 'lucide-react/dist/esm/icons/search';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';

export default function ByElectionsView({ defaultLevel = 'ALL', onSelectByElection }) {
  const [bypolls, setBypolls] = useState(BY_ELECTIONS_DATA);
  const [selectedLevel, setSelectedLevel] = useState(defaultLevel);
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (defaultLevel) setSelectedLevel(defaultLevel);
  }, [defaultLevel]);

  useEffect(() => {
    let isMounted = true;
    async function fetchDynamic() {
      try {
        let liveDocs = [];
        try {
          const apiData = await api.getLiveElections();
          if (Array.isArray(apiData) && apiData.length > 0) liveDocs = apiData;
        } catch {}

        if (liveDocs.length === 0) {
          const snap = await getDocs(collection(db, 'live_elections'));
          snap.forEach(docSnap => {
            liveDocs.push({ id: docSnap.id, ...docSnap.data() });
          });
        }

        if (isMounted && liveDocs.length > 0) {
          const mapped = [];
          liveDocs.forEach(item => {
            const title = item.title || '';
            const isBypoll = (item.type && item.type.toUpperCase().includes('BY')) ||
                             title.toLowerCase().includes('bypoll') ||
                             title.toLowerCase().includes('by-election');
            if (!isBypoll) return;

            const constName = item.constituency || title.split(' ')[0];
            if (!constName || constName.toLowerCase() === 'unknown' || constName.toLowerCase() === 'n/a') return;

            let level = 'Vidhan Sabha';
            let type = 'ASSEMBLY';
            const lowerTitle = title.toLowerCase();
            if (lowerTitle.includes('lok sabha') || lowerTitle.includes('parliamentary') || lowerTitle.includes(' ls')) {
              level = 'Lok Sabha';
              type = 'LOK_SABHA';
            } else if (lowerTitle.includes('municipal') || lowerTitle.includes('panchayat') || lowerTitle.includes('corporation')) {
              level = 'Municipal';
              type = 'MUNICIPAL';
            }

            const docStatus = item.status === 'RESULT' || item.winner ? 'RESULT' :
                              item.status === 'COUNTING' || item.liveCount ? 'COUNTING' : 'UPCOMING';

            const st = item.state || 'India';
            const stateSlug = st.toLowerCase().replace(/[^a-z0-9]/g, '-');
            const constituencySlug = constName.toLowerCase().replace(/[^a-z0-9]/g, '-');

            mapped.push({
              id: item.id || `live-${constName}`,
              constituency: constName,
              constituencySlug,
              state: st,
              stateSlug,
              type,
              level,
              date: item.date || '2026',
              status: docStatus,
              liveCount: item.liveCount || (item.leadCandidate ? {
                leading: item.leadCandidate,
                party: item.leadParty || 'IND',
                margin: item.leadMargin || 'Leading'
              } : null),
              result: item.winner ? {
                winner: item.winner,
                party: item.winningParty || 'IND',
                margin: item.margin || 'Declared',
                runnerUp: item.runnerUp || null,
                runnerUpParty: item.runnerUpParty || null
              } : null
            });
          });

          if (mapped.length > 0) {
            const combined = [...BY_ELECTIONS_DATA];
            mapped.forEach(m => {
              if (!combined.some(c => c.constituency.toLowerCase() === m.constituency.toLowerCase())) {
                combined.unshift(m);
              }
            });
            setBypolls(combined);
          }
        }
      } catch {}
    }
    fetchDynamic();
    return () => { isMounted = false; };
  }, []);

  const handleCardClick = (bp) => {
    const sSlug = bp.stateSlug || bp.state.toLowerCase().replace(/[^a-z0-9]/g, '-');
    const cSlug = bp.constituencySlug || bp.constituency.toLowerCase().replace(/[^a-z0-9]/g, '-');
    if (onSelectByElection) {
      onSelectByElection(sSlug, cSlug);
    } else {
      window.history.pushState({}, '', `/by-elections/${sSlug}/${cSlug}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const filteredList = useMemo(() => {
    return bypolls.filter(bp => {
      if (selectedLevel !== 'ALL' && bp.type !== selectedLevel) return false;
      if (selectedStatus === 'RESULT' && bp.status !== 'RESULT') return false;
      if (selectedStatus === 'COUNTING' && bp.status !== 'COUNTING') return false;
      if (selectedStatus === 'UPCOMING' && bp.status !== 'UPCOMING') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const hay = `${bp.constituency || ''} ${bp.state || ''} ${bp.result?.winner || ''} ${bp.result?.party || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bypolls, selectedLevel, selectedStatus, searchQuery]);

  return (
    <div>
      <Helmet>
        <title>By-Election Results India 2024–2026: Lok Sabha &amp; Vidhan Sabha Bypoll Winners | The Opinar Gazette</title>
        <meta name="description" content="Track official Indian by-election results and live count for Lok Sabha, Vidhan Sabha and Municipal seats." />
        <link rel="canonical" href="https://www.opinar.in/by-elections" />
      </Helmet>

      {/* FILTER LEDGER BAR */}
      <div className="gazette-card" style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '24px' }}>
        <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: '360px' }}>
          <Search size={15} color="#575753" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
          <input
            type="text"
            placeholder="Search bypoll constituency, state, or winner..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ paddingLeft: '36px' }}
          />
        </div>

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {[
            { id: 'ALL', label: 'All Chambers' },
            { id: 'LOK_SABHA', label: 'Lok Sabha' },
            { id: 'ASSEMBLY', label: 'Vidhan Sabha' },
            { id: 'MUNICIPAL', label: 'Municipal' }
          ].map(lvl => (
            <button
              key={lvl.id}
              type="button"
              onClick={() => setSelectedLevel(lvl.id)}
              className={`broadsheet-tab ${selectedLevel === lvl.id ? 'active' : ''}`}
            >
              {lvl.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {[
            { id: 'ALL', label: 'All Status' },
            { id: 'RESULT', label: 'Declared' },
            { id: 'UPCOMING', label: 'Scheduled' }
          ].map(st => (
            <button
              key={st.id}
              type="button"
              onClick={() => setSelectedStatus(st.id)}
              className={`broadsheet-tab ${selectedStatus === st.id ? 'active' : ''}`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* BY-ELECTION CARDS GRID */}
      {filteredList.length === 0 ? (
        <div className="gazette-card" style={{ textAlign: 'center', padding: '48px', fontFamily: 'var(--font-editorial)', fontStyle: 'italic', color: 'var(--ink-slate)' }}>
          No special by-elections match your current filter selection.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '18px' }}>
          {filteredList.map(bp => {
            const isResult = bp.status === 'RESULT' && bp.result;
            const isCounting = bp.status === 'COUNTING';
            const partySymbol = isResult ? getPartySymbol(bp.result.party) : '';

            return (
              <article
                key={bp.id}
                onClick={() => handleCardClick(bp)}
                className="gazette-card"
                style={{
                  borderTop: '2px solid var(--ink-black)',
                  padding: '20px 22px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                  cursor: 'pointer'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <span className="badge badge-verified">{bp.level}</span>
                  {isResult ? (
                    <span className="badge badge-official">✓ RETURN DECLARED</span>
                  ) : isCounting ? (
                    <span className="badge badge-trending">● COUNTING LIVE</span>
                  ) : (
                    <span className="badge badge-closed">SCHEDULED</span>
                  )}
                </div>

                <div>
                  <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, color: 'var(--ink-black)', margin: 0 }}>
                    {bp.constituency}
                  </h3>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-slate)', marginTop: '3px' }}>
                    {bp.state} • {bp.date}
                  </div>
                </div>

                {isResult && (
                  <div style={{ backgroundColor: 'var(--paper-tint)', padding: '12px 14px', border: '1px solid var(--rule-hairline)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-pewter)', fontWeight: 700, letterSpacing: '0.08em' }}>
                        DECLARED WINNER
                      </span>
                      <span className="badge badge-official" style={{ gap: '4px' }}>
                        {getPartyFlag(bp.result.party) ? (
                          <img src={getPartyFlag(bp.result.party)} alt="" loading="lazy" style={{ width: '12px', height: '12px', objectFit: 'contain', backgroundColor: '#FFFFFF', padding: '1px' }} />
                        ) : (
                          <span>{partySymbol}</span>
                        )}
                        <span>{bp.result.party}</span>
                      </span>
                    </div>

                    <div style={{ fontFamily: 'var(--font-serif)', fontSize: '16.5px', fontWeight: 800, color: 'var(--ink-black)' }}>
                      {bp.result.winner}
                    </div>

                    {bp.result.margin && (
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px', color: 'var(--ink-charcoal)', fontWeight: 600, marginTop: '3px' }}>
                        MARGIN: {bp.result.margin}
                      </div>
                    )}

                    {bp.result.runnerUp && (
                      <div style={{ fontFamily: 'var(--font-editorial)', fontSize: '12.5px', color: 'var(--ink-slate)', marginTop: '8px', borderTop: '1px solid var(--rule-light)', paddingTop: '6px' }}>
                        Runner-up: {bp.result.runnerUp} ({bp.result.runnerUpParty})
                      </div>
                    )}
                  </div>
                )}

                {isCounting && bp.liveCount && (
                  <div style={{ backgroundColor: 'var(--paper-tint)', padding: '12px 14px', border: '1px solid var(--ink-black)' }}>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-black)', fontWeight: 700, letterSpacing: '0.08em', marginBottom: '4px' }}>
                      LEADING CONTENDER
                    </div>
                    <div style={{ fontFamily: 'var(--font-serif)', fontSize: '16px', fontWeight: 800, color: 'var(--ink-black)' }}>
                      {bp.liveCount.leading} ({bp.liveCount.party})
                    </div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px', color: 'var(--ink-charcoal)', marginTop: '3px' }}>
                      LEAD: {bp.liveCount.margin}
                    </div>
                  </div>
                )}

                {!isResult && !isCounting && (
                  <div style={{ backgroundColor: 'var(--paper-canvas)', padding: '12px 14px', border: '1px solid var(--rule-light)', fontFamily: 'var(--font-editorial)', fontStyle: 'italic', fontSize: '13.5px', color: 'var(--ink-slate)' }}>
                    Polling scheduled. Official Election Commission returns will be recorded upon counting.
                  </div>
                )}

                <div style={{ marginTop: 'auto', paddingTop: '8px', borderTop: '1px solid var(--rule-light)', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', color: 'var(--ink-black)', fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, gap: '5px' }}>
                  <span>INSPECT RETURN SHEET</span>
                  <ArrowRight size={13} />
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
