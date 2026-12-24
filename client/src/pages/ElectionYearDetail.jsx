import { Helmet } from 'react-helmet-async';
import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../api/client';
import { db } from '../firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';
import Search from 'lucide-react/dist/esm/icons/search';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import ArrowLeft from 'lucide-react/dist/esm/icons/arrow-left';
import LayoutGrid from 'lucide-react/dist/esm/icons/layout-grid';
import List from 'lucide-react/dist/esm/icons/list';
import { getVibrantPartyColor } from '../utils/party_utils';
import PartyBadge from '../components/PartyBadge';
import ChamberHemicycle from '../components/ChamberHemicycle';
import geographyData from '../data/geography.json';

const slugify = (text) => text.toString().replace(/&/g, 'and').toLowerCase().trim()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '');

const cleanName = (n) => (n || '').toLowerCase()
  .replace(/\s*\(sc\)\s*|\s*\(st\)\s*/gi, '')
  .replace(/cantt\.?/gi, 'cantonment')
  .replace(/[^a-z0-9]/g, '')
  .trim();

export default function ElectionYearDetail({ year, isLS = true, state = null, onBack, onSelectConstituency }) {
  const [constituencies, setConstituencies] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedState, setSelectedState] = useState(state || 'All');
  const [selectedDistrict, setSelectedDistrict] = useState('All');
  const [districtSearch, setDistrictSearch] = useState('');
  const [selectedParty, setSelectedParty] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState('grid');

  const scrollRef = React.useRef(null);

  useEffect(() => {
    if (state) setSelectedState(state);
  }, [state]);

  useEffect(() => {
    async function fetchData() {
      try {
        let data = [];
        try {
          const archiveList = await api.getConstituenciesByYear({
            type: isLS ? 'LOK_SABHA' : 'ASSEMBLY',
            year,
            state: !isLS && state ? slugify(state) : undefined
          });
          if (Array.isArray(archiveList) && archiveList.length > 0) {
            data = archiveList.map((d, idx) => ({
              ...d,
              id: `${d.stateSlug}_${d.year}_${d.constituencySlug || idx}`,
              winner: d.winner || d.candidates?.[0]?.name || 'Unknown',
              party: d.party || d.candidates?.[0]?.party || 'IND'
            }));
          }
        } catch (apiErr) {
          console.warn('Archive lookup fallback to Firestore:', apiErr.message);
        }

        if (data.length === 0) {
          const q = query(collection(db, 'elections_constituencies'), where('year', '==', parseInt(year, 10)));
          const snapshot = await getDocs(q);
          data = snapshot.docs.map(doc => {
            const d = doc.data();
            const winnerName = d.winner || d.candidates?.[0]?.name || 'Unknown';
            const winnerParty = d.party || d.candidates?.[0]?.party || 'IND';
            return {
              ...d,
              id: doc.id,
              constituency: d.constituency || doc.id.split('_').slice(-1)[0].replace(/-/g, ' ').toUpperCase(),
              state: (d.state || '').replace(/_/g, ' ').trim(),
              winner: winnerName,
              party: winnerParty,
              candidates: d.candidates && d.candidates.length > 0 ? d.candidates : [
                { name: winnerName, party: winnerParty, position: 1, votes: d.votes || 0 }
              ]
            };
          });

          if (isLS) {
            data = data.filter(c => c.id.startsWith('LS_') || c.electionType !== 'ASSEMBLY');
          } else if (state) {
            const cleanTarget = state.replace(/_/g, ' ').trim().toLowerCase();
            data = data.filter(c => !c.id.startsWith('LS_') && c.state.replace(/_/g, ' ').trim().toLowerCase() === cleanTarget);
          }
        }

        data.sort((a, b) => (a.constituency || '').localeCompare(b.constituency || ''));
        setConstituencies(data);
      } catch (error) {
        console.error('Error fetching constituencies:', error);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [year, isLS, state]);

  const states = useMemo(() => {
    const set = new Set(constituencies.map(c => c.state).filter(Boolean));
    return ['All', ...Array.from(set).sort()];
  }, [constituencies]);

  const scopedConstituencies = useMemo(() => {
    if (!isLS || selectedState === 'All') return constituencies;
    const cleanTarget = selectedState.replace(/_/g, ' ').trim().toLowerCase();
    return constituencies.filter(c => c.state.replace(/_/g, ' ').trim().toLowerCase() === cleanTarget);
  }, [constituencies, selectedState, isLS]);

  const constituencyDistrictMap = useMemo(() => {
    const map = new Map();
    const targetState = (state || selectedState || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!targetState || targetState === 'all') return map;

    const stateObj = geographyData.find(s =>
      s.name.toLowerCase().replace(/[^a-z0-9]/g, '') === targetState
    );

    if (stateObj && stateObj.districts) {
      for (const [dist, list] of Object.entries(stateObj.districts)) {
        if (Array.isArray(list)) {
          list.forEach(item => {
            map.set(cleanName(item.name), dist);
          });
        }
      }
    }
    return map;
  }, [state, selectedState]);

  const enrichedConstituencies = useMemo(() => {
    return scopedConstituencies.map(c => ({
      ...c,
      district: constituencyDistrictMap.get(cleanName(c.constituency)) || c.district || 'Other'
    }));
  }, [scopedConstituencies, constituencyDistrictMap]);

  const districts = useMemo(() => {
    if (isLS) return [];
    const counts = {};
    enrichedConstituencies.forEach(c => {
      const d = c.district || 'Other';
      counts[d] = (counts[d] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => a[0].localeCompare(b[0]));
  }, [isLS, enrichedConstituencies]);

  useEffect(() => {
    setSelectedParty('All');
    setSelectedDistrict('All');
  }, [selectedState, state]);

  useEffect(() => {
    setSelectedParty('All');
  }, [selectedDistrict]);

  const districtScopedConstituencies = useMemo(() => {
    if (isLS || selectedDistrict === 'All') return enrichedConstituencies;
    return enrichedConstituencies.filter(c => c.district === selectedDistrict);
  }, [enrichedConstituencies, selectedDistrict, isLS]);

  const parties = useMemo(() => {
    const counts = {};
    districtScopedConstituencies.forEach(c => {
      const p = c.party || c.candidates?.[0]?.party;
      if (p) counts[p] = (counts[p] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [districtScopedConstituencies]);

  const filtered = useMemo(() => {
    return districtScopedConstituencies.filter(c => {
      const party = c.party || c.candidates?.[0]?.party;
      const matchParty = selectedParty === 'All' || party === selectedParty;
      const matchSearch = (c.constituency || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (c.winner || c.candidates?.[0]?.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (c.district || '').toLowerCase().includes(searchQuery.toLowerCase());
      return matchParty && matchSearch;
    });
  }, [districtScopedConstituencies, selectedParty, searchQuery]);

  const activeTitle = isLS ? `Lok Sabha ${year}` : `${state || selectedState} Assembly ${year}`;
  const stateLabel = state || selectedState;
  const seoTitle = isLS
    ? `Lok Sabha Results ${year}: Seats & Party Tally | The Opinar Gazette`
    : (`${stateLabel} Election Results ${year}: Seats | Opinar`.length <= 60
      ? `${stateLabel} Election Results ${year}: Seats | Opinar`
      : `${stateLabel} Results ${year} | Opinar`);
  const seoDescription = `Explore official ${year} ${isLS ? 'Lok Sabha parliamentary general election' : (state || selectedState) + ' Vidhan Sabha assembly election'} results across ${scopedConstituencies.length} constituencies.`;
  const canonicalUrl = isLS
    ? `https://www.opinar.in/elections/lok-sabha/${year}`
    : `https://www.opinar.in/elections/state/${slugify(state || selectedState)}/${year}`;

  return (
    <div className="container page-main-container" style={{ padding: '28px 28px 56px' }}>
      <Helmet>
        <title>{seoTitle}</title>
        <meta name="description" content={seoDescription} />
        <link rel="canonical" href={canonicalUrl} />
        <meta property="og:title" content={seoTitle} />
        <meta property="og:description" content={seoDescription} />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:type" content="website" />
      </Helmet>

      {/* RETURN STRIP */}
      <div style={{ marginBottom: '14px' }}>
        <button onClick={onBack} className="btn-secondary" style={{ height: '30px', fontSize: '10.5px', padding: '0 12px' }}>
          <ArrowLeft size={13} /> RETURN TO ELECTORAL CHRONOLOGY
        </button>
      </div>

      {/* BROADSHEET HEADER */}
      <header className="broadsheet-page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <div className="broadsheet-kicker">
              CONSTITUENCY ROLLS &amp; DECLARED WINNERS • {year} CYCLE
            </div>
            <h1 className="broadsheet-title" style={{ marginBottom: '6px' }}>
              {activeTitle} — Constituency Returns
            </h1>
            <p className="broadsheet-deck">
              {scopedConstituencies.length} contested constituencies indexed with winning candidates, party affiliations, and victory margins.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`broadsheet-tab ${viewMode === 'grid' ? 'active' : ''}`}
              title="Dossier Grid"
            >
              <LayoutGrid size={14} /> GRID
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`broadsheet-tab ${viewMode === 'table' ? 'active' : ''}`}
              title="Ledger Table"
            >
              <List size={14} /> LEDGER
            </button>
          </div>
        </div>
      </header>

      {loading ? (
        <div style={{ padding: '48px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--ink-pewter)', letterSpacing: '0.08em' }}>
          TYPESETTING {year} CONSTITUENCY RETURNS...
        </div>
      ) : (
        <div className="two-column-grid" style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: '28px', alignItems: 'start' }}>
          {/* LEFT INDEX SIDEBAR */}
          <aside className="gazette-card" style={{ padding: '16px', borderTop: '2px solid var(--ink-black)' }}>
            {isLS ? (
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.1em', color: 'var(--ink-black)', paddingBottom: '8px', marginBottom: '10px', borderBottom: '1px solid var(--rule-hairline)' }}>
                  INDEX BY STATE / UT
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', maxHeight: '70vh', overflowY: 'auto' }}>
                  {states.map(s => {
                    const cleanS = (s || '').replace(/_/g, ' ').trim().toLowerCase();
                    const stateCount = s === 'All'
                      ? constituencies.length
                      : constituencies.filter(c => (c.state || '').replace(/_/g, ' ').trim().toLowerCase() === cleanS).length;
                    const isSelected = selectedState.replace(/_/g, ' ').trim().toLowerCase() === cleanS;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSelectedState(s)}
                        style={{
                          textAlign: 'left',
                          padding: '8px 10px',
                          border: 'none',
                          borderLeft: isSelected ? '3px solid var(--ink-black)' : '3px solid transparent',
                          fontFamily: 'var(--font-serif)',
                          fontSize: '13.5px',
                          fontWeight: isSelected ? 800 : 500,
                          cursor: 'pointer',
                          backgroundColor: isSelected ? 'var(--paper-tint)' : 'transparent',
                          color: 'var(--ink-black)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center'
                        }}
                      >
                        <span>{s}</span>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-pewter)' }}>{stateCount}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '8px', marginBottom: '10px', borderBottom: '1px solid var(--rule-hairline)' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.08em' }}>
                    INDEX BY DISTRICT
                  </span>
                  {districts.length > 0 && (
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-pewter)' }}>
                      {districts.length}
                    </span>
                  )}
                </div>

                {districts.length > 8 && (
                  <div style={{ marginBottom: '10px' }}>
                    <input
                      type="text"
                      placeholder="Filter district..."
                      value={districtSearch}
                      onChange={(e) => setDistrictSearch(e.target.value)}
                      style={{ fontSize: '12px', padding: '6px 10px' }}
                    />
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', maxHeight: '70vh', overflowY: 'auto' }}>
                  <button
                    type="button"
                    onClick={() => setSelectedDistrict('All')}
                    style={{
                      textAlign: 'left',
                      padding: '8px 10px',
                      border: 'none',
                      borderLeft: selectedDistrict === 'All' ? '3px solid var(--ink-black)' : '3px solid transparent',
                      fontFamily: 'var(--font-serif)',
                      fontSize: '13.5px',
                      fontWeight: selectedDistrict === 'All' ? 800 : 500,
                      cursor: 'pointer',
                      backgroundColor: selectedDistrict === 'All' ? 'var(--paper-tint)' : 'transparent',
                      color: 'var(--ink-black)',
                      display: 'flex',
                      justifyContent: 'space-between'
                    }}
                  >
                    <span>All Districts</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-pewter)' }}>{scopedConstituencies.length}</span>
                  </button>
                  {districts
                    .filter(([d]) => !districtSearch || d.toLowerCase().includes(districtSearch.toLowerCase()))
                    .map(([district, count]) => {
                      const isSelected = selectedDistrict === district;
                      return (
                        <button
                          key={district}
                          type="button"
                          onClick={() => setSelectedDistrict(isSelected ? 'All' : district)}
                          style={{
                            textAlign: 'left',
                            padding: '8px 10px',
                            border: 'none',
                            borderLeft: isSelected ? '3px solid var(--ink-black)' : '3px solid transparent',
                            fontFamily: 'var(--font-serif)',
                            fontSize: '13.5px',
                            fontWeight: isSelected ? 800 : 500,
                            cursor: 'pointer',
                            backgroundColor: isSelected ? 'var(--paper-tint)' : 'transparent',
                            color: 'var(--ink-black)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center'
                          }}
                        >
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginRight: '6px' }}>{district}</span>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-pewter)', flexShrink: 0 }}>{count}</span>
                        </button>
                      );
                    })}
                </div>
              </div>
            )}
          </aside>

          {/* RIGHT CONSTITUENCY PANEL */}
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '22px', color: 'var(--ink-black)', margin: 0, fontWeight: 800 }}>
                  {selectedDistrict !== 'All'
                    ? `${selectedDistrict} District`
                    : (selectedParty === 'All' ? 'All Contested Seats' : `Seats Won by ${selectedParty}`)}
                </h2>
                {selectedDistrict !== 'All' && (
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-slate)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span>{districtScopedConstituencies.length} SEATS</span>
                    <button
                      type="button"
                      onClick={() => { setSelectedDistrict('All'); setSelectedParty('All'); }}
                      style={{ background: 'none', border: 'none', color: 'var(--ink-black)', cursor: 'pointer', padding: 0, fontSize: '11px', textDecoration: 'underline', fontFamily: 'var(--font-mono)', fontWeight: 700 }}
                    >
                      CLEAR DISTRICT
                    </button>
                  </div>
                )}
              </div>

              <div style={{ position: 'relative', width: '280px', maxWidth: '100%' }}>
                <Search size={15} color="#575753" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type="text"
                  placeholder="Search seat or candidate..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ paddingLeft: '36px' }}
                />
              </div>
            </div>

            {/* Compact Chamber Seat-Share Hemicycle Card */}
            {parties.length > 0 && districtScopedConstituencies.length > 1 && (
              <div className="gazette-card" style={{ padding: '16px 18px', marginBottom: '18px', borderTop: `3px solid ${getVibrantPartyColor(parties[0][0])}` }}>
                <ChamberHemicycle
                  items={parties.slice(0, 8).map(([p, cnt]) => ({ party: p, value: cnt, display: `${cnt} seats`, color: getVibrantPartyColor(p) }))}
                  total={districtScopedConstituencies.length}
                  centerValue={String(districtScopedConstituencies.length)}
                  centerLabel={`${selectedDistrict !== 'All' ? selectedDistrict.toUpperCase() : (isLS && selectedState !== 'All' ? selectedState.toUpperCase() : activeTitle.toUpperCase())}`}
                  maxDots={100}
                />
              </div>
            )}

            {/* Party Filter Bar */}
            <div ref={scrollRef} style={{ display: 'flex', overflowX: 'auto', gap: '6px', paddingBottom: '12px', marginBottom: '20px', borderBottom: '1px solid var(--rule-hairline)' }}>
              <button
                type="button"
                onClick={() => setSelectedParty('All')}
                className={`broadsheet-tab ${selectedParty === 'All' ? 'active' : ''}`}
                style={{ flexShrink: 0 }}
              >
                ALL PARTIES ({districtScopedConstituencies.length})
              </button>
              {parties.map(([party, seatCount]) => {
                const isSelected = selectedParty === party;
                return (
                  <button
                    key={party}
                    type="button"
                    onClick={() => setSelectedParty(isSelected ? 'All' : party)}
                    className={`broadsheet-tab ${isSelected ? 'active' : ''}`}
                    style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    <PartyBadge party={party} size={15} compact labelStyle={isSelected ? { color: '#FFFFFF' } : {}} />
                    <span style={{ opacity: 0.8 }}>({seatCount})</span>
                  </button>
                );
              })}
            </div>

            {/* Constituency Cards or Broadsheet Ledger Table */}
            {filtered.length === 0 ? (
              <div className="gazette-card" style={{ textAlign: 'center', padding: '48px', fontFamily: 'var(--font-editorial)', fontStyle: 'italic', color: 'var(--ink-slate)' }}>
                No constituencies matched your active filter selection.
              </div>
            ) : viewMode === 'grid' ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '18px' }}>
                {filtered.map(c => {
                  const winnerName = c.winner || c.candidates?.[0]?.name || 'Unknown';
                  const partyName = c.party || c.candidates?.[0]?.party || 'IND';
                  const pColor = getVibrantPartyColor(partyName);
                  return (
                    <div
                      key={`${c.state}-${c.constituency}-${c.id}`}
                      onClick={() => onSelectConstituency(year, slugify(c.state), slugify(c.constituency), isLS, c.state, c.id)}
                      className="gazette-card"
                      style={{
                        padding: '18px 20px',
                        borderTop: `3px solid ${pColor}`,
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '14px'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-pewter)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                            {c.state}{c.district && c.district !== 'Other' ? ` • ${c.district}` : ''}
                          </div>
                          <div style={{ fontFamily: 'var(--font-serif)', fontSize: '18.5px', fontWeight: 800, color: 'var(--ink-black)', marginTop: '2px' }}>
                            {c.constituency}
                          </div>
                        </div>
                        <PartyBadge party={partyName} size={22} showLabel={false} boxed />
                      </div>

                      <div style={{ backgroundColor: `${pColor}0D`, padding: '12px', border: `1px solid ${pColor}33`, borderLeft: `3px solid ${pColor}` }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#64748B', letterSpacing: '0.06em' }}>
                            {isLS ? 'RETURNED MP' : 'RETURNED MLA'}
                          </span>
                          <PartyBadge party={partyName} size={14} compact labelStyle={{ color: pColor }} />
                        </div>
                        <div style={{ fontFamily: 'var(--font-serif)', fontSize: '15.5px', fontWeight: 800, color: 'var(--ink-black)', marginTop: '3px' }}>
                          {winnerName}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px', fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-slate)' }}>
                          <span>MARGIN: {typeof c.margin === 'number' ? c.margin.toLocaleString() : (c.margin || 'N/A')}</span>
                          {c.votes ? <span>VOTES: {c.votes.toLocaleString()}</span> : null}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '5px', fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, color: 'var(--ink-black)', marginTop: 'auto' }}>
                        <span>INSPECT RETURN</span>
                        <ArrowRight size={13} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="gazette-card table-responsive" style={{ padding: 0, borderTop: '2px solid var(--ink-black)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13.5px' }}>
                  <thead>
                    <tr style={{ backgroundColor: 'var(--paper-tint)', borderBottom: '2px solid var(--ink-black)', fontFamily: 'var(--font-mono)', fontSize: '10.5px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--ink-black)' }}>
                      <th style={{ padding: '12px 16px' }}>Constituency</th>
                      {!isLS && <th style={{ padding: '12px 16px' }}>District</th>}
                      <th style={{ padding: '12px 16px' }}>State</th>
                      <th style={{ padding: '12px 16px' }}>Returned Winner</th>
                      <th style={{ padding: '12px 16px' }}>Party</th>
                      <th style={{ padding: '12px 16px', textAlign: 'right' }}>Margin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(c => {
                      const winnerName = c.winner || c.candidates?.[0]?.name || 'Unknown';
                      const partyName = c.party || c.candidates?.[0]?.party || 'IND';
                      return (
                        <tr
                          key={`${c.state}-${c.constituency}-${c.id}`}
                          onClick={() => onSelectConstituency(year, slugify(c.state), slugify(c.constituency), isLS, c.state, c.id)}
                          style={{ borderBottom: '1px solid var(--rule-light)', cursor: 'pointer' }}
                          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'var(--paper-tint)'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
                        >
                          <td style={{ padding: '12px 16px', fontFamily: 'var(--font-serif)', fontWeight: 800, color: 'var(--ink-black)' }}>{c.constituency}</td>
                          {!isLS && <td style={{ padding: '12px 16px', fontFamily: 'var(--font-editorial)', color: 'var(--ink-graphite)' }}>{c.district || '—'}</td>}
                          <td style={{ padding: '12px 16px', fontFamily: 'var(--font-editorial)', color: 'var(--ink-slate)' }}>{c.state}</td>
                          <td style={{ padding: '12px 16px', fontFamily: 'var(--font-serif)', fontWeight: 700, color: 'var(--ink-black)' }}>{winnerName}</td>
                          <td style={{ padding: '12px 16px' }}>
                            <PartyBadge party={partyName} size={17} compact />
                          </td>
                          <td style={{ padding: '12px 16px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '12.5px', color: 'var(--ink-charcoal)' }}>
                            {typeof c.margin === 'number' ? c.margin.toLocaleString() : (c.margin || '—')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
