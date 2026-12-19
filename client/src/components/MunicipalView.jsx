import React, { useState, useEffect, useMemo } from 'react';
import { Helmet } from 'react-helmet-async';
import { db } from '../firebase';
import { collection, getDocs } from 'firebase/firestore';
import { getPartySymbol, getPartyFlag } from '../utils/party_utils';
import { api } from '../api/client';
import defaultMunicipalData from '../data/municipal_elections_data.json';
import { getAllStates, getDistrictsByState } from '../utils/geo_utils';
import Search from 'lucide-react/dist/esm/icons/search';

const MONO_WARD_SHADES = ['#0A0A0A', '#3F3F3C', '#6B6B66', '#94948E', '#BDBDB6', '#D8D8D2'];

export default function MunicipalView() {
  const [data, setData] = useState(defaultMunicipalData);
  const [selectedTier, setSelectedTier] = useState('ALL');
  const [selectedState, setSelectedState] = useState('ALL');
  const [selectedDistrict, setSelectedDistrict] = useState('ALL');
  const [selectedYear, setSelectedYear] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyBehemoths, setOnlyBehemoths] = useState(false);
  const [activeBody, setActiveBody] = useState(null);
  const [wardSearch, setWardSearch] = useState('');
  const [munPulseMap, setMunPulseMap] = useState({});
  const [savingMunPulse, setSavingMunPulse] = useState(false);

  const yearsList = useMemo(() => {
    return Array.from(new Set(data.map(d => d.year).filter(Boolean))).sort((a, b) => b - a);
  }, [data]);

  const statesList = useMemo(() => {
    try {
      const fromLib = getAllStates() || [];
      const fromData = Array.from(new Set(defaultMunicipalData.map(d => d.state))).filter(Boolean);
      return Array.from(new Set([...fromData, ...fromLib])).sort();
    } catch {
      return Array.from(new Set(defaultMunicipalData.map(d => d.state))).sort();
    }
  }, []);

  const districtsList = useMemo(() => {
    if (selectedState === 'ALL') {
      return Array.from(new Set(data.map(d => d.district))).filter(Boolean).sort();
    }
    try {
      const libDistricts = getDistrictsByState(selectedState) || [];
      const dataDistricts = data
        .filter(d => d.state?.toLowerCase() === selectedState.toLowerCase())
        .map(d => d.district)
        .filter(Boolean);
      return Array.from(new Set([...dataDistricts, ...libDistricts])).sort();
    } catch {
      return data
        .filter(d => d.state?.toLowerCase() === selectedState.toLowerCase())
        .map(d => d.district)
        .filter(Boolean)
        .sort();
    }
  }, [selectedState, data]);

  useEffect(() => {
    let isMounted = true;
    async function fetchRemote() {
      try {
        const snap = await getDocs(collection(db, 'municipal_elections'));
        if (!snap.empty && isMounted) {
          const remoteList = [];
          snap.forEach(docSnap => {
            remoteList.push({ id: docSnap.id, ...docSnap.data() });
          });

          if (remoteList.length > 0) {
            const combined = [...defaultMunicipalData];
            remoteList.forEach(rem => {
              const idx = combined.findIndex(c => c.id === rem.id || (c.name && rem.name && c.name.toLowerCase() === rem.name.toLowerCase()));
              if (idx >= 0) combined[idx] = { ...combined[idx], ...rem };
              else combined.unshift(rem);
            });
            setData(combined);
          }
        }
      } catch {}
    }
    fetchRemote();
    return () => { isMounted = false; };
  }, []);

  const filteredList = useMemo(() => {
    return data.filter(item => {
      if (item.type === 'GRAM_PANCHAYAT') return false;
      if (onlyBehemoths && !item.isBehemoth) return false;
      if (selectedTier !== 'ALL' && item.type !== selectedTier) return false;
      if (selectedState !== 'ALL' && item.state?.toLowerCase() !== selectedState.toLowerCase()) return false;
      if (selectedDistrict !== 'ALL') {
        const itemDist = (item.district || '').toLowerCase();
        const selDist = selectedDistrict.toLowerCase();
        if (!itemDist.includes(selDist) && !selDist.includes(itemDist)) return false;
      }
      if (selectedYear !== 'ALL' && String(item.year) !== String(selectedYear)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const hay = `${item.name || ''} ${item.state || ''} ${item.district || ''} ${item.mayor || ''} ${item.rulingParty || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, selectedTier, selectedState, selectedDistrict, selectedYear, searchQuery, onlyBehemoths]);

  const seoTitle = selectedDistrict !== 'ALL'
    ? `${selectedDistrict} (${selectedState}) Municipal Election Results: Wards, Seats & Mayor | The Opinar Gazette`
    : selectedState !== 'ALL'
    ? `${selectedState} Municipal Corporation & Local Body Election Results | The Opinar Gazette`
    : `Municipal Election Results India (1952–2026): Ward Standings, Majorities & Mayors | The Opinar Gazette`;

  const seoDescription = `Explore official ward results, party seat majorities, and mayors across ${filteredList.length} Indian urban local bodies.`;

  return (
    <div>
      <Helmet>
        <title>{seoTitle}</title>
        <meta name="description" content={seoDescription} />
        <link rel="canonical" href="https://www.opinar.in/elections/municipal" />
      </Helmet>

      {/* MUNICIPAL REGISTER FILTER BAR */}
      <div className="gazette-card" style={{ padding: '18px 20px', marginBottom: '22px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {[
              { id: 'ALL', label: 'All Urban Bodies' },
              { id: 'MAHANAGAR_PALIKA', label: 'Mahanagar Palika' },
              { id: 'NAGAR_PALIKA', label: 'Nagar Palika' },
              { id: 'NAGAR_PARISHAD', label: 'Nagar Parishad' },
              { id: 'NAGAR_PANCHAYAT', label: 'Nagar Panchayat' }
            ].map(tier => (
              <button
                key={tier.id}
                type="button"
                onClick={() => setSelectedTier(tier.id)}
                className={`broadsheet-tab ${selectedTier === tier.id ? 'active' : ''}`}
              >
                {tier.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setOnlyBehemoths(!onlyBehemoths)}
            className={`broadsheet-tab ${onlyBehemoths ? 'active' : ''}`}
          >
            ★ Metropolitan Behemoths Only (BMC, MCD, KMC)
          </button>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: '1 1 220px' }}>
            <Search size={14} color="#575753" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              placeholder="Search corporation, city, district, or mayor..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ paddingLeft: '34px' }}
            />
          </div>

          <select
            value={selectedState}
            onChange={(e) => { setSelectedState(e.target.value); setSelectedDistrict('ALL'); }}
            style={{ width: 'auto', minWidth: '175px' }}
          >
            <option value="ALL">All States ({statesList.length})</option>
            {statesList.map(st => <option key={st} value={st}>{st}</option>)}
          </select>

          <select
            value={selectedDistrict}
            onChange={(e) => setSelectedDistrict(e.target.value)}
            style={{ width: 'auto', minWidth: '175px' }}
          >
            <option value="ALL">All Districts ({districtsList.length})</option>
            {districtsList.map(dist => <option key={dist} value={dist}>{dist}</option>)}
          </select>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            style={{ width: 'auto', minWidth: '135px' }}
          >
            <option value="ALL">All Cycles ({yearsList.length})</option>
            {yearsList.map(yr => <option key={yr} value={yr}>{yr}</option>)}
          </select>

          {(selectedState !== 'ALL' || selectedDistrict !== 'ALL' || selectedYear !== 'ALL' || selectedTier !== 'ALL' || searchQuery || onlyBehemoths) && (
            <button
              type="button"
              onClick={() => {
                setSelectedTier('ALL');
                setSelectedState('ALL');
                setSelectedDistrict('ALL');
                setSelectedYear('ALL');
                setSearchQuery('');
                setOnlyBehemoths(false);
              }}
              className="btn-secondary"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* COUNT FOLIO */}
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px', color: 'var(--ink-slate)', marginBottom: '16px', letterSpacing: '0.04em' }}>
        INDEXING <strong style={{ color: 'var(--ink-black)' }}>{filteredList.length}</strong> URBAN LOCAL CORPORATIONS &amp; COUNCILS
        {selectedState !== 'ALL' && <span> • STATE: <strong style={{ color: 'var(--ink-black)' }}>{selectedState.toUpperCase()}</strong></span>}
        {selectedDistrict !== 'ALL' && <span> • DISTRICT: <strong style={{ color: 'var(--ink-black)' }}>{selectedDistrict.toUpperCase()}</strong></span>}
      </div>

      {/* MUNICIPAL CARDS GRID */}
      {filteredList.length === 0 ? (
        <div className="gazette-card" style={{ padding: '48px 24px', textAlign: 'center' }}>
          <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, margin: '0 0 6px 0' }}>No Urban Local Bodies Matched</h3>
          <p style={{ fontFamily: 'var(--font-editorial)', fontStyle: 'italic', color: 'var(--ink-slate)', margin: 0 }}>
            Reset your district, state, or cycle filters to inspect the complete municipal register.
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '18px' }}>
          {filteredList.map((mb) => {
            const isBehemoth = mb.isBehemoth;
            return (
              <article
                key={mb.id}
                onClick={() => { setActiveBody(mb); setWardSearch(''); }}
                className="gazette-card"
                style={{
                  borderTop: isBehemoth ? '3px solid var(--ink-black)' : '1px solid var(--rule-hairline)',
                  padding: '20px 22px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                  cursor: 'pointer'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <span className={isBehemoth ? 'badge badge-official' : 'badge badge-verified'}>
                    {isBehemoth ? '★ ' : ''}{mb.tierLabel || mb.type.replace('_', ' ')}
                  </span>
                  <span className="badge badge-published">
                    {mb.status === 'COUNTING' ? '● COUNTING LIVE' : '✓ DECLARED'}
                  </span>
                </div>

                <div>
                  <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '19px', fontWeight: 800, color: 'var(--ink-black)', margin: 0, lineHeight: 1.25 }}>
                    {mb.name}
                  </h3>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-slate)', marginTop: '4px' }}>
                    {mb.district} • {mb.state} • <strong>{mb.year}</strong>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'var(--paper-tint)', padding: '8px 12px', fontFamily: 'var(--font-mono)', fontSize: '11.5px', border: '1px solid var(--rule-light)' }}>
                  <span>TOTAL WARDS: <strong>{mb.totalSeats}</strong></span>
                  <span>MAJORITY: <strong>{mb.majoritySeats || Math.floor(mb.totalSeats / 2) + 1}</strong></span>
                </div>

                {/* Monochrome Graduated Ward Share Bar */}
                {Array.isArray(mb.partyStandings) && mb.partyStandings.length > 0 && (
                  <div>
                    <div style={{ display: 'flex', height: '8px', overflow: 'hidden', backgroundColor: 'var(--paper-deep)', border: '1px solid var(--ink-black)', marginBottom: '8px' }}>
                      {mb.partyStandings.map((p, pIdx) => {
                        const pct = mb.totalSeats > 0 ? (p.seats / mb.totalSeats) * 100 : 0;
                        const shade = MONO_WARD_SHADES[pIdx % MONO_WARD_SHADES.length];
                        return (
                          <div
                            key={pIdx}
                            style={{ width: `${pct}%`, backgroundColor: shade, height: '100%' }}
                            title={`${p.party}: ${p.seats} seats (${pct.toFixed(1)}%)`}
                          />
                        );
                      })}
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {mb.partyStandings.slice(0, 5).map((p, pIdx) => (
                        <span key={pIdx} className={pIdx === 0 ? 'badge badge-official' : 'badge badge-featured'} style={{ gap: '4px' }}>
                          {getPartyFlag(p.party) ? (
                            <img src={getPartyFlag(p.party)} alt="" loading="lazy" style={{ width: '12px', height: '12px', objectFit: 'contain', backgroundColor: '#FFFFFF', padding: '1px' }} />
                          ) : (
                            <span>{getPartySymbol(p.party)}</span>
                          )}
                          <span>{p.party}: {p.seats}</span>
                        </span>
                      ))}
                      {mb.partyStandings.length > 5 && (
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-pewter)', alignSelf: 'center' }}>
                          +{mb.partyStandings.length - 5} MORE
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {(mb.rulingParty || mb.mayor) && (
                  <div style={{ backgroundColor: 'var(--paper-canvas)', padding: '10px 12px', border: '1px solid var(--rule-hairline)', marginTop: 'auto', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                    {mb.rulingParty && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: mb.mayor ? '4px' : 0 }}>
                        <span style={{ color: 'var(--ink-pewter)' }}>RULING PARTY:</span>
                        <strong style={{ color: 'var(--ink-black)' }}>{mb.rulingParty}</strong>
                      </div>
                    )}
                    {mb.mayor && (
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: 'var(--ink-pewter)' }}>MAYOR / HEAD:</span>
                        <span style={{ color: 'var(--ink-charcoal)', fontWeight: 600 }}>{mb.mayor}</span>
                      </div>
                    )}
                  </div>
                )}

                {mb.summary && (
                  <div style={{ fontFamily: 'var(--font-editorial)', fontSize: '13.5px', color: 'var(--ink-graphite)', lineHeight: 1.5 }}>
                    {mb.summary}
                  </div>
                )}

                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, color: 'var(--ink-black)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '8px', borderTop: '1px solid var(--rule-light)' }}>
                  <span>INSPECT {mb.totalSeats} WARDS &amp; PARTY LEDGER</span>
                  <span>→</span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* BROADSHEET CORPORATION & WARD LEDGER MODAL */}
      {activeBody && (
        <div
          onClick={() => setActiveBody(null)}
          style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(10,10,10,0.72)', zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ backgroundColor: 'var(--paper-sheet)', border: '2px solid var(--ink-black)', boxShadow: 'var(--shadow-modal)', width: '100%', maxWidth: '720px', maxHeight: '88vh', overflowY: 'auto', padding: '28px', color: 'var(--ink-black)' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '16px', paddingBottom: '12px', borderBottom: '4px double var(--ink-black)' }}>
              <div>
                <div style={{ fontSize: '10.5px', fontFamily: 'var(--font-mono)', color: 'var(--ink-pewter)', fontWeight: 700, letterSpacing: '0.08em' }}>
                  {(activeBody.tierLabel || activeBody.type).toUpperCase()} • {activeBody.state.toUpperCase()} • {activeBody.year}
                </div>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '24px', fontWeight: 900, margin: '4px 0 0 0' }}>{activeBody.name}</h2>
              </div>
              <button type="button" onClick={() => setActiveBody(null)} className="btn-secondary" style={{ height: '30px', padding: '0 10px', fontSize: '10.5px' }}>
                ✕ CLOSE
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', marginBottom: '18px' }}>
              <div style={{ backgroundColor: 'var(--paper-tint)', padding: '12px', border: '1px solid var(--rule-hairline)' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-pewter)' }}>TOTAL WARDS</div>
                <div style={{ fontFamily: 'var(--font-serif)', fontSize: '22px', fontWeight: 800 }}>{activeBody.totalSeats}</div>
              </div>
              <div style={{ backgroundColor: 'var(--paper-tint)', padding: '12px', border: '1px solid var(--rule-hairline)' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-pewter)' }}>MAJORITY MARK</div>
                <div style={{ fontFamily: 'var(--font-serif)', fontSize: '22px', fontWeight: 800 }}>{activeBody.majoritySeats || Math.floor((activeBody.totalSeats || 0) / 2) + 1}</div>
              </div>
              <div style={{ backgroundColor: 'var(--paper-tint)', padding: '12px', border: '1px solid var(--rule-hairline)' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-pewter)' }}>RULING / MAYOR</div>
                <div style={{ fontFamily: 'var(--font-serif)', fontSize: '14.5px', fontWeight: 800, marginTop: '4px' }}>{activeBody.rulingParty || '—'} {activeBody.mayor ? `(${activeBody.mayor})` : ''}</div>
              </div>
            </div>

            {Array.isArray(activeBody.partyStandings) && activeBody.partyStandings.length > 0 && (
              <div style={{ backgroundColor: 'var(--paper-canvas)', border: '1px solid var(--rule-hairline)', padding: '16px', marginBottom: '18px' }}>
                <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '17px', fontWeight: 800, margin: '0 0 12px 0' }}>Party-Wise Ward Distribution</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {activeBody.partyStandings.map((ps, idx) => {
                    const pct = activeBody.totalSeats ? Math.round((ps.seats / activeBody.totalSeats) * 100) : 0;
                    const flag = getPartyFlag(ps.party);
                    return (
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span style={{ width: '100px', fontFamily: 'var(--font-mono)', fontSize: '12px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          {flag ? <img src={flag} alt="" style={{ width: '14px', height: '14px', objectFit: 'contain', backgroundColor: '#FFF', padding: '1px' }} /> : getPartySymbol(ps.party)}
                          <span>{ps.party}</span>
                        </span>
                        <div style={{ flex: 1, height: '8px', backgroundColor: 'var(--paper-deep)', border: '1px solid var(--rule-hairline)' }}>
                          <div style={{ width: `${pct}%`, height: '100%', backgroundColor: idx === 0 ? 'var(--ink-black)' : 'var(--ink-slate)' }} />
                        </div>
                        <span style={{ width: '84px', textAlign: 'right', fontSize: '12px', fontFamily: 'var(--font-mono)' }}>
                          {ps.seats} ({pct}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div style={{ backgroundColor: 'var(--paper-canvas)', border: '1px solid var(--rule-hairline)', padding: '16px', marginBottom: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '17px', fontWeight: 800, margin: 0 }}>Ward-Level Register (Wards 1–{activeBody.totalSeats})</h3>
                {Array.isArray(activeBody.wards) && activeBody.wards.length > 0 && (
                  <input
                    type="text"
                    value={wardSearch}
                    onChange={(e) => setWardSearch(e.target.value)}
                    placeholder="Filter ward no. / councillor..."
                    style={{ width: '210px', padding: '6px 10px', fontSize: '12px' }}
                  />
                )}
              </div>
              {Array.isArray(activeBody.wards) && activeBody.wards.length > 0 ? (
                <div style={{ maxHeight: '220px', overflowY: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '2px solid var(--ink-black)', fontFamily: 'var(--font-mono)', fontSize: '10.5px', textTransform: 'uppercase' }}>
                        <th style={{ padding: '6px 8px' }}>Ward</th>
                        <th style={{ padding: '6px 8px' }}>Councillor</th>
                        <th style={{ padding: '6px 8px' }}>Party</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeBody.wards
                        .filter(w => !wardSearch || `${w.wardNo} ${w.wardName} ${w.winner} ${w.party}`.toLowerCase().includes(wardSearch.toLowerCase()))
                        .map((w, i) => (
                          <tr key={i} style={{ borderBottom: '1px solid var(--rule-light)' }}>
                            <td style={{ padding: '7px 8px', fontFamily: 'var(--font-mono)' }}>#{w.wardNo} {w.wardName}</td>
                            <td style={{ padding: '7px 8px', fontFamily: 'var(--font-serif)', fontWeight: 700 }}>{w.winner}</td>
                            <td style={{ padding: '7px 8px', fontFamily: 'var(--font-mono)' }}>{w.party}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div style={{ fontFamily: 'var(--font-editorial)', fontSize: '14px', color: 'var(--ink-graphite)', lineHeight: 1.6 }}>
                  This {activeBody.tierLabel || 'urban local body'} comprises <strong>{activeBody.totalSeats} elected wards</strong> across {activeBody.district || activeBody.state}. Aggregate party ward totals are tabulated above; individual councillor rolls populate progressively from State Election Commission archives.
                </div>
              )}
            </div>

            {/* Municipal Civic Mood Ballot */}
            {(() => {
              const sk = `mun_${activeBody.id}`;
              const mp = munPulseMap[sk] || { satisfied: 0, neutral: 0, dissatisfied: 0, issues: {} };
              const voteMun = async (payload) => {
                if (savingMunPulse) return;
                setSavingMunPulse(true);
                try {
                  let tok = localStorage.getItem('opinar_voter_token');
                  if (!tok) {
                    tok = 'v_' + Math.random().toString(36).slice(2, 12);
                    localStorage.setItem('opinar_voter_token', tok);
                  }
                  const res = await api.voteConstituencyPulse({ seatKey: sk, voterToken: tok, ...payload });
                  if (res?.pulse) setMunPulseMap(prev => ({ ...prev, [sk]: res.pulse }));
                } catch {}
                setSavingMunPulse(false);
              };
              return (
                <div style={{ backgroundColor: 'var(--paper-tint)', border: '1px solid var(--rule-hairline)', padding: '16px' }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, letterSpacing: '0.06em', marginBottom: '10px' }}>
                    MUNICIPAL CIVIC SERVICE BALLOT — {activeBody.name.toUpperCase()}
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
                    {[
                      { k: 'satisfied', l: '[✓] Satisfactory Services', c: mp.satisfied || 0 },
                      { k: 'neutral', l: '[•] Average', c: mp.neutral || 0 },
                      { k: 'dissatisfied', l: '[✕] Requires Reform', c: mp.dissatisfied || 0 }
                    ].map(btn => (
                      <button key={btn.k} type="button" onClick={() => voteMun({ rating: btn.k })} className="broadsheet-tab" style={{ flex: '1 1 auto', justifyContent: 'center' }}>
                        {btn.l} ({btn.c})
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {[
                      { k: 'roads', l: 'Roads & Pavements' },
                      { k: 'water', l: 'Water & Drainage' },
                      { k: 'electricity', l: 'Street Lighting' },
                      { k: 'healthSchools', l: 'Sanitation & Dispensaries' }
                    ].map(iss => (
                      <button key={iss.k} type="button" onClick={() => voteMun({ issueKey: iss.k })} className="broadsheet-tab" style={{ padding: '4px 10px', fontSize: '10.5px' }}>
                        {iss.l}{(mp.issues?.[iss.k] || 0) > 0 ? ` (${mp.issues[iss.k]})` : ''}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
