import React, { useState, useMemo } from 'react';
import { Helmet } from 'react-helmet-async';
import statesDistrictsData from '../data/india_states_districts.json';
import { api } from '../api/client';
import IndiaMapExplorer from './IndiaMapExplorer';

const RURAL_ISSUES = [
  { key: 'roads', label: 'Rural Roads / PMGSY' },
  { key: 'water', label: 'Drinking Water & Irrigation' },
  { key: 'electricity', label: 'Feeder Power Supply' },
  { key: 'healthSchools', label: 'PHCs & Rural Schools' },
  { key: 'jobsSafety', label: 'MGNREGA & Livelihood' }
];

const THREE_TIER_STATES = [
  { state: 'Uttar Pradesh', zpCount: 75, blocks: 826, gramPanchayats: '~58,189', lastCycle: '2021', notes: 'Direct Gram Pradhan + Ward/BTC + Zilla Parishad tier elections' },
  { state: 'Maharashtra', zpCount: 34, blocks: 351, gramPanchayats: '~27,920', lastCycle: '2022–2024', notes: 'Zilla Parishads & Panchayat Samitis cover 34 rural districts (excluding Mumbai)' },
  { state: 'Bihar', zpCount: 38, blocks: 534, gramPanchayats: '~8,058', lastCycle: '2021', notes: 'Non-party symbol Gram Panchayat & Zilla Parishad elections via SEC Bihar' },
  { state: 'Rajasthan', zpCount: 33, blocks: 352, gramPanchayats: '~11,307', lastCycle: '2020–2021', notes: 'Party-symbol contests for Zilla Parishad and Panchayat Samiti members' },
  { state: 'Madhya Pradesh', zpCount: 52, blocks: 313, gramPanchayats: '~23,012', lastCycle: '2022', notes: 'Full 3-tier Panchayati Raj conducted by State Election Commission MP' },
  { state: 'West Bengal', zpCount: 22, blocks: 341, gramPanchayats: '~3,317', lastCycle: '2023', notes: 'High-turnout 3-tier Zilla Parishad, Panchayat Samiti & Gram Panchayat polls' },
  { state: 'Karnataka', zpCount: 31, blocks: 237, gramPanchayats: '~5,953', lastCycle: '2020–2021', notes: 'Gram Panchayat & Taluk/Zilla Panchayat 3-tier local self-governance' },
  { state: 'Kerala', zpCount: 14, blocks: 152, gramPanchayats: '941', lastCycle: '2020', notes: 'Recognised for high local fiscal devolution across Gram & District Panchayats' },
  { state: 'Tamil Nadu', zpCount: 37, blocks: 388, gramPanchayats: '~12,525', lastCycle: '2019–2021', notes: 'District Panchayat Wards, Panchayat Union Wards & Village Panchayats' },
  { state: 'Odisha', zpCount: 30, blocks: 314, gramPanchayats: '~6,794', lastCycle: '2022', notes: '853 Zilla Parishad zones contested across 30 districts' },
  { state: 'Gujarat', zpCount: 33, blocks: 248, gramPanchayats: '~14,292', lastCycle: '2021', notes: 'District Panchayat & Taluka Panchayat polls on party symbols' },
  { state: 'Andhra Pradesh', zpCount: 13, blocks: 660, gramPanchayats: '~13,371', lastCycle: '2021', notes: 'ZPTC (Zilla Parishad Territorial Constituency) & MPTC structure' }
];

const toSlug = (t) => String(t || '').replace(/&/g, 'and').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const getVoterToken = () => {
  try {
    let tok = localStorage.getItem('opinar_voter_token');
    if (!tok) {
      tok = 'v_' + Math.random().toString(36).slice(2, 12) + '_' + Date.now().toString(36);
      localStorage.setItem('opinar_voter_token', tok);
    }
    return tok;
  } catch {
    return 'v_session_guest';
  }
};

export default function PanchayatView() {
  const [selectedState, setSelectedState] = useState('Uttar Pradesh');
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [searchDistrict, setSearchDistrict] = useState('');
  const [showDistrictMap, setShowDistrictMap] = useState(false);
  const [pulseState, setPulseState] = useState({});
  const [saving, setSaving] = useState(false);

  const statesList = useMemo(() => (statesDistrictsData || []).map(s => s.name).sort(), []);

  const stateDistricts = useMemo(() => {
    const found = (statesDistrictsData || []).find(s => s.name === selectedState);
    const list = found?.districts || [];
    if (!searchDistrict.trim()) return list;
    const q = searchDistrict.toLowerCase().trim();
    return list.filter(d => d.toLowerCase().includes(q));
  }, [selectedState, searchDistrict]);

  const activeDistrict = selectedDistrict && stateDistricts.includes(selectedDistrict)
    ? selectedDistrict
    : (stateDistricts[0] || '');

  const seatKey = activeDistrict ? `zp_${toSlug(selectedState)}_${toSlug(activeDistrict)}` : null;
  const activePulse = seatKey ? (pulseState[seatKey] || { satisfied: 0, neutral: 0, dissatisfied: 0, issues: {} }) : null;

  const handleDistrictPulse = async (payload) => {
    if (!seatKey || saving) return;
    setSaving(true);
    try {
      const res = await api.voteConstituencyPulse({ seatKey, voterToken: getVoterToken(), ...payload });
      if (res?.pulse) {
        setPulseState(prev => ({ ...prev, [seatKey]: res.pulse }));
      }
    } catch {}
    setSaving(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <Helmet>
        <title>Panchayati Raj &amp; Zilla Parishad Elections India | The Opinar Gazette</title>
        <meta name="description" content="Explore India's 3-tier Panchayati Raj system across Zilla Parishads, Panchayat Samitis, and Gram Panchayats by State & District on Opinar." />
        <link rel="canonical" href="https://www.opinar.in/elections/panchayats" />
      </Helmet>

      {/* Top 73rd Amendment Ledger Banner */}
      <div className="gazette-card" style={{ padding: '22px 24px', borderTop: '2px solid var(--ink-black)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div className="broadsheet-kicker" style={{ marginBottom: '4px' }}>
            73RD CONSTITUTIONAL AMENDMENT • THREE-TIER RURAL SELF-GOVERNANCE
          </div>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '22px', fontWeight: 800, color: 'var(--ink-black)', margin: '0 0 6px 0' }}>
            Zilla Parishad → Panchayat Samiti (Block) → Gram Panchayat
          </h2>
          <p style={{ fontFamily: 'var(--font-editorial)', fontSize: '14.5px', color: 'var(--ink-graphite)', margin: 0 }}>
            Inspect all {(statesDistrictsData || []).reduce((acc, s) => acc + (s.districts?.length || 0), 0)} district jurisdictions across India and record rural civic priorities.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowDistrictMap(!showDistrictMap)}
          className={showDistrictMap ? 'btn-primary' : 'btn-secondary'}
        >
          {showDistrictMap ? 'HIDE DISTRICT ATLAS' : 'OPEN DISTRICT ATLAS'}
        </button>
      </div>

      {showDistrictMap && (
        <IndiaMapExplorer initialLayer="districts" defaultState={selectedState} />
      )}

      {/* District Gazetteer & Zilla Parishad Ballot */}
      <div className="two-column-grid" style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '20px', alignItems: 'start' }}>
        <div className="gazette-card" style={{ padding: '20px 22px', borderTop: '2px solid var(--ink-black)' }}>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '14px' }}>
            <select
              value={selectedState}
              onChange={(e) => { setSelectedState(e.target.value); setSelectedDistrict(''); setSearchDistrict(''); }}
              style={{ flex: '1 1 180px' }}
            >
              {statesList.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <input
              type="text"
              value={searchDistrict}
              onChange={(e) => setSearchDistrict(e.target.value)}
              placeholder={`Filter districts in ${selectedState}...`}
              style={{ flex: '1 1 180px' }}
            />
          </div>

          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-slate)', marginBottom: '12px', letterSpacing: '0.04em' }}>
            SHOWING {stateDistricts.length} ZILLA PARISHAD JURISDICTIONS IN <strong style={{ color: 'var(--ink-black)' }}>{selectedState.toUpperCase()}</strong>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))', gap: '8px', maxHeight: '300px', overflowY: 'auto' }}>
            {stateDistricts.map(dist => {
              const active = dist === activeDistrict;
              return (
                <button
                  key={dist}
                  type="button"
                  onClick={() => setSelectedDistrict(dist)}
                  className={`broadsheet-tab ${active ? 'active' : ''}`}
                  style={{ textAlign: 'left', justifyContent: 'flex-start', padding: '8px 10px', fontSize: '11px' }}
                >
                  § {dist}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected District / Zilla Parishad Ballot */}
        <div className="gazette-card" style={{ padding: '22px 24px', borderTop: '2px solid var(--ink-black)' }}>
          <div className="broadsheet-kicker" style={{ marginBottom: '4px' }}>
            ZILLA PARISHAD BALLOT • ग्राम पंचायत सर्वे
          </div>
          <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '22px', fontWeight: 800, color: 'var(--ink-black)', margin: '0 0 6px 0' }}>
            {activeDistrict || selectedState} District Panchayat
          </h3>
          <p style={{ fontFamily: 'var(--font-editorial)', fontSize: '14px', color: 'var(--ink-slate)', margin: '0 0 16px 0' }}>
            Evaluate rural civic infrastructure under {activeDistrict || selectedState}, {selectedState}:
          </p>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '16px' }}>
            {[
              { key: 'satisfied', label: '[✓] Working Well', cnt: activePulse?.satisfied || 0 },
              { key: 'neutral', label: '[•] Average', cnt: activePulse?.neutral || 0 },
              { key: 'dissatisfied', label: '[✕] Needs Attention', cnt: activePulse?.dissatisfied || 0 }
            ].map(b => (
              <button
                key={b.key}
                type="button"
                disabled={saving}
                onClick={() => handleDistrictPulse({ rating: b.key })}
                className="broadsheet-tab"
                style={{ flex: '1 1 auto', justifyContent: 'center' }}
              >
                {b.label} ({b.cnt})
              </button>
            ))}
          </div>

          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-pewter)', marginBottom: '8px', fontWeight: 700, letterSpacing: '0.06em' }}>
            RECORD RURAL PRIORITY SUBJECT:
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {RURAL_ISSUES.map(iss => {
              const cnt = activePulse?.issues?.[iss.key] || 0;
              return (
                <button
                  key={iss.key}
                  type="button"
                  disabled={saving}
                  onClick={() => handleDistrictPulse({ issueKey: iss.key })}
                  className="broadsheet-tab"
                  style={{ padding: '4px 10px', fontSize: '10.5px' }}
                >
                  {iss.label}{cnt > 0 ? ` (${cnt})` : ''}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* State-Wise 3-Tier Panchayati Raj Register */}
      <div>
        <div className="broadsheet-section-header">
          <h3 className="broadsheet-section-title">State Panchayati Raj Structures (SEC Registers)</h3>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '16px' }}>
          {THREE_TIER_STATES.map((item) => {
            const isSelected = selectedState === item.state;
            return (
              <div
                key={item.state}
                onClick={() => { setSelectedState(item.state); setSelectedDistrict(''); }}
                className="gazette-card"
                style={{
                  borderTop: isSelected ? '3px solid var(--ink-black)' : '1px solid var(--rule-hairline)',
                  backgroundColor: isSelected ? 'var(--paper-tint)' : 'var(--paper-sheet)',
                  padding: '18px 20px',
                  cursor: 'pointer'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <strong style={{ fontFamily: 'var(--font-serif)', color: 'var(--ink-black)', fontSize: '17px' }}>{item.state}</strong>
                  <span className="badge badge-official">CYCLE: {item.lastCycle}</span>
                </div>
                <div style={{ display: 'flex', gap: '14px', fontFamily: 'var(--font-mono)', fontSize: '11.5px', color: 'var(--ink-charcoal)', marginBottom: '6px' }}>
                  <span>ZILLA PARISHADS: <strong>{item.zpCount}</strong></span>
                  <span>BLOCKS: <strong>{item.blocks}</strong></span>
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-slate)', marginBottom: '8px' }}>
                  GRAM PANCHAYATS: <strong style={{ color: 'var(--ink-black)' }}>{item.gramPanchayats}</strong>
                </div>
                <div style={{ fontFamily: 'var(--font-editorial)', fontSize: '13.5px', color: 'var(--ink-graphite)', lineHeight: 1.5 }}>
                  {item.notes}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
