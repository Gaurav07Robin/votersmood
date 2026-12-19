import React, { useState, useMemo } from 'react';
import { Helmet } from 'react-helmet-async';
import statesDistrictsData from '../data/india_states_districts.json';
import { api } from '../api/client';
import IndiaMapExplorer from './IndiaMapExplorer';

const RURAL_ISSUES = [
  { key: 'roads', label: 'Rural Roads / PMGSY', icon: '🛣️' },
  { key: 'water', label: 'Drinking Water / Irrigation', icon: '💧' },
  { key: 'electricity', label: 'Feeder Power Supply', icon: '⚡' },
  { key: 'healthSchools', label: 'PHCs & Govt Schools', icon: '🏥' },
  { key: 'jobsSafety', label: 'MGNREGA & Rural Livelihood', icon: '🌾' }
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
      <Helmet>
        <title>Panchayati Raj &amp; Zilla Parishad Elections India | Opinar</title>
        <meta name="description" content="Explore India's 3-tier Panchayati Raj system across Zilla Parishads, Panchayat Samitis, and Gram Panchayats by State & District on Opinar." />
        <link rel="canonical" href="https://www.opinar.in/elections/panchayats" />
      </Helmet>

      {/* Top Explainer + Map Toggle */}
      <div style={{ backgroundColor: '#27272A', border: '1px solid #3F3F46', borderRadius: '12px', padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#10B981', letterSpacing: '0.06em', marginBottom: '4px' }}>
            73RD CONSTITUTIONAL AMENDMENT • 3-TIER RURAL GOVERNANCE
          </div>
          <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#FFFFFF', margin: '0 0 6px 0' }}>
            Zilla Parishad → Panchayat Samiti (Block) → Gram Panchayat
          </h2>
          <p style={{ fontSize: '13.5px', color: '#A1A1AA', margin: 0 }}>
            Browse all {(statesDistrictsData || []).reduce((acc, s) => acc + (s.districts?.length || 0), 0)} districts across India and rate local Zilla Parishad / Rural civic priorities.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowDistrictMap(!showDistrictMap)}
          style={{
            padding: '9px 16px',
            borderRadius: '8px',
            border: '1px solid #38BDF8',
            backgroundColor: showDistrictMap ? '#0284C7' : '#18181B',
            color: '#FFFFFF',
            fontWeight: 700,
            fontSize: '13px',
            cursor: 'pointer'
          }}
        >
          {showDistrictMap ? 'Hide District Map' : '🗺️ Open Interactive District Map'}
        </button>
      </div>

      {showDistrictMap && (
        <IndiaMapExplorer initialLayer="districts" dark={true} defaultState={selectedState} />
      )}

      {/* District Browser & Rural Civic Pulse */}
      <div className="two-column-grid" style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '18px', alignItems: 'start' }}>
        <div style={{ backgroundColor: '#27272A', border: '1px solid #3F3F46', borderRadius: '12px', padding: '18px' }}>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '14px' }}>
            <select
              value={selectedState}
              onChange={(e) => { setSelectedState(e.target.value); setSelectedDistrict(''); setSearchDistrict(''); }}
              style={{ flex: '1 1 180px', padding: '8px 12px', backgroundColor: '#18181B', color: '#FFF', border: '1px solid #3F3F46', borderRadius: '8px', fontSize: '13.5px' }}
            >
              {statesList.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <input
              type="text"
              value={searchDistrict}
              onChange={(e) => setSearchDistrict(e.target.value)}
              placeholder={`Search districts in ${selectedState}...`}
              style={{ flex: '1 1 180px', padding: '8px 12px', backgroundColor: '#18181B', color: '#FFF', border: '1px solid #3F3F46', borderRadius: '8px', fontSize: '13.5px' }}
            />
          </div>

          <div style={{ fontSize: '12px', color: '#A1A1AA', marginBottom: '10px' }}>
            Showing {stateDistricts.length} Districts / Zilla Parishad Regions in <strong style={{ color: '#FFF' }}>{selectedState}</strong>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))', gap: '8px', maxHeight: '300px', overflowY: 'auto' }}>
            {stateDistricts.map(dist => {
              const active = dist === activeDistrict;
              return (
                <button
                  key={dist}
                  type="button"
                  onClick={() => setSelectedDistrict(dist)}
                  style={{
                    textAlign: 'left',
                    padding: '9px 10px',
                    borderRadius: '8px',
                    border: active ? '1.5px solid #10B981' : '1px solid #3F3F46',
                    backgroundColor: active ? 'rgba(16, 185, 129, 0.14)' : '#18181B',
                    color: active ? '#6EE7B7' : '#E4E4E7',
                    fontSize: '12.5px',
                    fontWeight: active ? 700 : 500,
                    cursor: 'pointer'
                  }}
                >
                  📍 {dist}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected District / Zilla Parishad Pulse */}
        <div style={{ backgroundColor: '#27272A', border: '1px solid #3F3F46', borderRadius: '12px', padding: '20px' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700, color: '#10B981', marginBottom: '4px' }}>
            ZILLA PARISHAD PULSE • ग्राम पंचायत सर्वे
          </div>
          <h3 style={{ fontSize: '20px', fontWeight: 800, color: '#FFFFFF', margin: '0 0 6px 0' }}>
            {activeDistrict || selectedState} District Panchayat
          </h3>
          <p style={{ fontSize: '12.5px', color: '#A1A1AA', margin: '0 0 14px 0' }}>
            Rate rural civic infrastructure under {activeDistrict || selectedState}, {selectedState}:
          </p>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
            {[
              { key: 'satisfied', label: '👍 Working Well', cnt: activePulse?.satisfied || 0 },
              { key: 'neutral', label: '😐 Average', cnt: activePulse?.neutral || 0 },
              { key: 'dissatisfied', label: '👎 Needs Attention', cnt: activePulse?.dissatisfied || 0 }
            ].map(b => (
              <button
                key={b.key}
                type="button"
                disabled={saving}
                onClick={() => handleDistrictPulse({ rating: b.key })}
                style={{
                  flex: '1 1 auto',
                  padding: '8px 10px',
                  borderRadius: '8px',
                  border: '1px solid #3F3F46',
                  backgroundColor: '#18181B',
                  color: '#FFFFFF',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                {b.label} ({b.cnt})
              </button>
            ))}
          </div>

          <div style={{ fontSize: '12px', color: '#A1A1AA', marginBottom: '8px', fontWeight: 600 }}>
            Tap Rural Priority Issue:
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
                  style={{
                    padding: '5px 10px',
                    borderRadius: '99px',
                    border: '1px solid #3F3F46',
                    backgroundColor: '#18181B',
                    color: '#E4E4E7',
                    fontSize: '11.5px',
                    cursor: 'pointer'
                  }}
                >
                  {iss.icon} {iss.label}{cnt > 0 ? ` (${cnt})` : ''}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* State-Wise 3-Tier Panchayati Raj Summary Cards */}
      <div>
        <h3 style={{ fontSize: '17px', fontWeight: 700, color: '#FFFFFF', margin: '0 0 12px 0' }}>
          Major State Panchayati Raj Structures (SEC Polls)
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>
          {THREE_TIER_STATES.map((item) => (
            <div
              key={item.state}
              onClick={() => { setSelectedState(item.state); setSelectedDistrict(''); }}
              style={{
                backgroundColor: selectedState === item.state ? '#1E293B' : '#27272A',
                border: selectedState === item.state ? '1px solid #10B981' : '1px solid #3F3F46',
                borderRadius: '10px',
                padding: '14px 16px',
                cursor: 'pointer'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <strong style={{ color: '#FFFFFF', fontSize: '14.5px' }}>{item.state}</strong>
                <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: '#10B981', fontWeight: 700 }}>
                  Cycle: {item.lastCycle}
                </span>
              </div>
              <div style={{ display: 'flex', gap: '12px', fontSize: '12px', color: '#E4E4E7', marginBottom: '6px' }}>
                <span>Zilla Parishads: <strong>{item.zpCount}</strong></span>
                <span>Blocks: <strong>{item.blocks}</strong></span>
              </div>
              <div style={{ fontSize: '11.5px', color: '#A1A1AA', marginBottom: '4px' }}>
                Gram Panchayats: <strong style={{ color: '#D4D4D8' }}>{item.gramPanchayats}</strong>
              </div>
              <div style={{ fontSize: '11.5px', color: '#94A3B8', lineHeight: 1.4 }}>{item.notes}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
