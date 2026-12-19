import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../api/client';
import { getPartyColor, getPartyFlag, getPartySymbol } from '../utils/party_utils';
import stateMetadata from '../data/state_elections_metadata.json';

const BICAMERAL_MLC_STATES = new Set([
  'uttar pradesh', 'maharashtra', 'bihar', 'karnataka', 'andhra pradesh', 'telangana'
]);

const normAlpha = (text) => String(text || '')
  .replace(/\s*\((sc|st|gen|bl)\)\s*/gi, '')
  .replace(/&/g, 'and')
  .toLowerCase()
  .replace(/[^a-z0-9]/g, '');

const toSlug = (text) => String(text || '')
  .replace(/_/g, ' ')
  .replace(/&/g, 'and')
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '');

const STATE_ALIAS = {
  'orissa': 'odisha',
  'uttaranchal': 'uttarakhand',
  'pondicherry': 'puducherry',
  'andaman and nicobar': 'andaman and nicobar islands',
  'nct of delhi': 'delhi',
  'jammu and kashmir': 'jammu and kashmir'
};

const normState = (s) => {
  const clean = String(s || '').replace(/_/g, ' ').replace(/&/g, 'and').toLowerCase().trim();
  return STATE_ALIAS[clean] || clean;
};

// Geographic projection tuned for India bounding box (lon 67.8..97.6, lat 6.4..37.3)
const projectPoint = ([lon, lat]) => {
  const x = ((lon - 67.8) / (97.6 - 67.8)) * 600 + 20;
  const y = ((37.3 - lat) / (37.3 - 6.4)) * 660 + 20;
  return [Number(x.toFixed(1)), Number(y.toFixed(1))];
};

const geomToSvgPath = (geometry) => {
  if (!geometry) return '';
  const ringToPath = (ring) => {
    if (!Array.isArray(ring) || ring.length === 0) return '';
    return ring.map((pt, i) => {
      const [x, y] = projectPoint(pt);
      return `${i === 0 ? 'M' : 'L'}${x},${y}`;
    }).join('') + 'Z';
  };

  if (geometry.type === 'Polygon') {
    return (geometry.coordinates || []).map(ringToPath).join(' ');
  }
  if (geometry.type === 'MultiPolygon') {
    return (geometry.coordinates || []).map(poly => (poly || []).map(ringToPath).join(' ')).join(' ');
  }
  return '';
};

const navigateClient = (url) => {
  window.history.pushState({}, '', url);
  window.dispatchEvent(new Event('popstate'));
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

export default function IndiaMapExplorer({ initialLayer = 'ls', dark = true, defaultState = '' }) {
  const [layer, setLayer] = useState(initialLayer); // 'ls' | 'states' | 'districts'
  const [geoCache, setGeoCache] = useState({});
  const [ls2019Index, setLs2019Index] = useState({});
  const [loadingLayer, setLoadingLayer] = useState(true);
  const [stateFilter, setStateFilter] = useState(defaultState || '');
  const [searchTerm, setSearchTerm] = useState('');
  const [hoveredFeature, setHoveredFeature] = useState(null);
  const [selectedFeature, setSelectedFeature] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });

  const LAYER_FILES = {
    ls: '/maps/india_ls_pcs.geojson',
    states: '/maps/india_states.geojson',
    districts: '/maps/india_districts.geojson'
  };

  // Fetch GeoJSON layer on demand
  useEffect(() => {
    let active = true;
    if (geoCache[layer]) {
      setLoadingLayer(false);
      return;
    }
    setLoadingLayer(true);
    fetch(LAYER_FILES[layer])
      .then(r => r.json())
      .then(data => {
        if (!active) return;
        const prepared = (data.features || []).map((f, idx) => ({
          id: f.id ?? idx,
          props: f.properties || {},
          pathD: geomToSvgPath(f.geometry)
        })).filter(x => x.pathD);
        setGeoCache(prev => ({ ...prev, [layer]: prepared }));
        setLoadingLayer(false);
      })
      .catch(() => {
        if (active) setLoadingLayer(false);
      });
    return () => { active = false; };
  }, [layer]);

  // Fetch 2019 Lok Sabha constituency results once when in Lok Sabha mode
  useEffect(() => {
    if (layer !== 'ls' || Object.keys(ls2019Index).length > 0) return;
    let active = true;
    api.getConstituenciesByYear({ type: 'LOK_SABHA', year: 2019 })
      .then(list => {
        if (!active || !Array.isArray(list)) return;
        const idxMap = {};
        for (const rec of list) {
          const stKey = normState(rec.state);
          const pcKey = normAlpha(rec.constituency);
          idxMap[`${stKey}::${pcKey}`] = rec;
          if (!idxMap[`pc::${pcKey}`]) idxMap[`pc::${pcKey}`] = rec;
        }
        setLs2019Index(idxMap);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [layer]);

  // Index latest state assembly metadata for States layer
  const latestStateMeta = useMemo(() => {
    const map = {};
    (stateMetadata || []).forEach(d => {
      const k = normState(d.state || d.State);
      const y = Number(d.year || d.Year || 0);
      if (!k || !y) return;
      if (!map[k] || map[k].year < y) {
        const pw = d.partyWins || d.party_wins || {};
        const topEntry = Object.entries(pw).filter(([p]) => p !== 'Others').sort((a, b) => b[1] - a[1])[0];
        map[k] = {
          state: d.state,
          year: y,
          totalSeats: d.totalSeats || d.total_seats || 0,
          leadParty: topEntry?.[0] || null,
          leadSeats: topEntry?.[1] || 0
        };
      }
    });
    return map;
  }, []);

  const features = geoCache[layer] || [];

  const availableStates = useMemo(() => {
    const set = new Set();
    features.forEach(f => {
      const st = f.props.state || f.props.name;
      if (st) set.add(st);
    });
    return Array.from(set).sort();
  }, [features]);

  const matchLsRecord = (props) => {
    const stKey = normState(props.state);
    const pcKey = normAlpha(props.pc);
    return ls2019Index[`${stKey}::${pcKey}`] || ls2019Index[`pc::${pcKey}`] || null;
  };

  const getFeatureLabel = (f) => {
    if (!f) return '';
    if (layer === 'ls') return `${f.props.pc || 'Seat'} (${f.props.state || ''})`;
    if (layer === 'states') return f.props.name || '';
    return `${f.props.district || ''} (${f.props.state || ''})`;
  };

  const matchesFilter = (f) => {
    const st = f.props.state || f.props.name || '';
    if (stateFilter && normState(st) !== normState(stateFilter)) return false;
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase().trim();
      const hay = `${f.props.pc || ''} ${f.props.district || ''} ${st}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  };

  const getFeatureFill = (f, isSelected, isHovered) => {
    const activeHighlight = stateFilter || searchTerm.trim();
    const isMatched = matchesFilter(f);
    if (activeHighlight && !isMatched) {
      return dark ? '#18181B' : '#F1F5F9';
    }

    if (layer === 'ls') {
      const rec = matchLsRecord(f.props);
      const base = rec?.party ? getPartyColor(rec.party) : (dark ? '#3F3F46' : '#CBD5E1');
      if (isSelected) return '#38BDF8';
      if (isHovered) return '#60A5FA';
      return base;
    }

    if (layer === 'states') {
      const stMeta = latestStateMeta[normState(f.props.name)];
      const base = stMeta?.leadParty ? getPartyColor(stMeta.leadParty) : (dark ? '#334155' : '#94A3B8');
      if (isSelected) return '#38BDF8';
      if (isHovered) return '#60A5FA';
      return base;
    }

    if (isSelected) return '#38BDF8';
    if (isHovered) return '#60A5FA';
    return dark ? '#334155' : '#CBD5E1';
  };

  const activeFeature = selectedFeature || hoveredFeature;
  const bgCard = dark ? '#27272A' : '#FFFFFF';
  const bgPanel = dark ? '#18181B' : '#F8FAFC';
  const borderCol = dark ? '#3F3F46' : '#E2E8F0';
  const txtPrimary = dark ? '#FFFFFF' : '#0F172A';
  const txtMuted = dark ? '#A1A1AA' : '#64748B';

  const vbW = 640 / zoom;
  const vbH = 700 / zoom;
  const vbX = Math.max(0, Math.min(640 - vbW, (640 - vbW) / 2 + pan.x));
  const vbY = Math.max(0, Math.min(700 - vbH, (700 - vbH) / 2 + pan.y));

  return (
    <div style={{ backgroundColor: bgCard, border: `1px solid ${borderCol}`, borderRadius: '14px', padding: '20px', marginBottom: '24px' }}>
      {/* Top Controls Row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
        <div>
          <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#38BDF8', letterSpacing: '0.06em', marginBottom: '2px' }}>
            INTERACTIVE INDIA ELECTORAL ATLAS
          </div>
          <h2 style={{ fontSize: '20px', fontWeight: 800, color: txtPrimary, margin: 0 }}>
            Click Any Constituency, State or District
          </h2>
        </div>

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', backgroundColor: bgPanel, padding: '4px', borderRadius: '10px', border: `1px solid ${borderCol}` }}>
          {[
            { id: 'ls', label: '🏛️ Lok Sabha (543)' },
            { id: 'states', label: '🗺️ States & MLC (35)' },
            { id: 'districts', label: '📍 Districts & Zilla Parishad' }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => { setLayer(tab.id); setSelectedFeature(null); setHoveredFeature(null); }}
              style={{
                padding: '7px 12px',
                borderRadius: '7px',
                border: 'none',
                backgroundColor: layer === tab.id ? '#2563EB' : 'transparent',
                color: layer === tab.id ? '#FFFFFF' : txtMuted,
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filter & Zoom Bar */}
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '14px' }}>
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder={layer === 'ls' ? 'Search constituency (e.g. Varanasi, Panaji)...' : layer === 'states' ? 'Search state / UT...' : 'Search district...'}
          style={{ flex: '1 1 200px', padding: '8px 12px', fontSize: '13px', backgroundColor: bgPanel, color: txtPrimary, border: `1px solid ${borderCol}`, borderRadius: '8px' }}
        />
        <select
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
          style={{ width: 'auto', minWidth: '170px', padding: '8px 10px', fontSize: '13px', backgroundColor: bgPanel, color: txtPrimary, border: `1px solid ${borderCol}`, borderRadius: '8px' }}
        >
          <option value="">All States & UTs</option>
          {availableStates.map(s => <option key={s} value={s}>{s}</option>)}
        </select>

        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <button type="button" onClick={() => setZoom(z => Math.min(4, Number((z + 0.5).toFixed(1))))} style={{ padding: '7px 11px', borderRadius: '7px', border: `1px solid ${borderCol}`, backgroundColor: bgPanel, color: txtPrimary, fontWeight: 700, cursor: 'pointer' }}>+</button>
          <button type="button" onClick={() => setZoom(z => Math.max(1, Number((z - 0.5).toFixed(1))))} style={{ padding: '7px 11px', borderRadius: '7px', border: `1px solid ${borderCol}`, backgroundColor: bgPanel, color: txtPrimary, fontWeight: 700, cursor: 'pointer' }}>−</button>
          <button type="button" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); setStateFilter(''); setSearchTerm(''); setSelectedFeature(null); }} style={{ padding: '7px 10px', borderRadius: '7px', border: `1px solid ${borderCol}`, backgroundColor: bgPanel, color: txtMuted, fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>Reset</button>
        </div>
      </div>

      {/* Main Split: SVG Map Left + Inspector Panel Right */}
      <div className="two-column-grid" style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: '18px', alignItems: 'start' }}>
        <div style={{ backgroundColor: bgPanel, borderRadius: '12px', border: `1px solid ${borderCol}`, padding: '8px', position: 'relative', minHeight: '420px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {loadingLayer ? (
            <div style={{ color: txtMuted, fontSize: '13px', fontFamily: 'var(--font-mono)' }}>LOADING GEOJSON MAP LAYER...</div>
          ) : (
            <svg
              viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
              style={{ width: '100%', height: 'auto', maxHeight: '540px', display: 'block', touchAction: 'manipulation' }}
              role="img"
              aria-label="Interactive Electoral Map of India"
            >
              {features.map((f) => {
                const isSelected = selectedFeature?.id === f.id;
                const isHovered = hoveredFeature?.id === f.id;
                return (
                  <path
                    key={f.id}
                    d={f.pathD}
                    fill={getFeatureFill(f, isSelected, isHovered)}
                    fillOpacity={isSelected || isHovered ? 0.95 : 0.82}
                    stroke={isSelected ? '#FFFFFF' : (dark ? '#09090B' : '#FFFFFF')}
                    strokeWidth={isSelected ? 1.4 / zoom : (layer === 'states' ? 0.9 / zoom : 0.45 / zoom)}
                    style={{ cursor: 'pointer', transition: 'fill 120ms ease' }}
                    onMouseEnter={() => setHoveredFeature(f)}
                    onMouseLeave={() => setHoveredFeature(null)}
                    onClick={() => setSelectedFeature(f)}
                  >
                    <title>{getFeatureLabel(f)}</title>
                  </path>
                );
              })}
            </svg>
          )}
        </div>

        {/* Detail Inspector Card */}
        <div style={{ backgroundColor: bgPanel, borderRadius: '12px', border: `1px solid ${borderCol}`, padding: '18px', minHeight: '280px' }}>
          {!activeFeature ? (
            <div style={{ color: txtMuted, fontSize: '13.5px', lineHeight: 1.6 }}>
              <div style={{ fontSize: '26px', marginBottom: '8px' }}>🗺️</div>
              <strong style={{ color: txtPrimary, display: 'block', marginBottom: '6px' }}>Select any region on the map</strong>
              Hover or click any Parliamentary Constituency, State, or District polygon to view party strength, sitting winner, local body governance tier, and jump directly to full tables.
              <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: `1px solid ${borderCol}`, fontSize: '12px' }}>
                <div>🟠 BJP &nbsp; 🔵 INC &nbsp; 🔴 SP / CPI(M) &nbsp; 🟢 AITC / BJD</div>
                <div style={{ marginTop: '4px' }}>🟡 TDP &nbsp; ⚪ Regional / Allies</div>
              </div>
            </div>
          ) : layer === 'ls' ? (() => {
            const rec = matchLsRecord(activeFeature.props);
            const stateName = rec?.state || activeFeature.props.state || '';
            const seatName = rec?.constituency || activeFeature.props.pc || '';
            const sSlug = rec?.stateSlug || toSlug(stateName);
            const cSlug = rec?.constituencySlug || toSlug(seatName);
            const party = rec?.party;
            const flagUrl = getPartyFlag(party);
            return (
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: '#38BDF8', fontWeight: 700, marginBottom: '4px' }}>
                  LOK SABHA SEAT {activeFeature.props.pcNo ? `#${activeFeature.props.pcNo}` : ''} • {stateName.toUpperCase()}
                </div>
                <h3 style={{ fontSize: '22px', fontWeight: 800, color: txtPrimary, margin: '0 0 12px 0' }}>{seatName}</h3>

                {rec ? (
                  <div style={{ backgroundColor: bgCard, borderRadius: '10px', padding: '14px', border: `1px solid ${borderCol}`, marginBottom: '14px' }}>
                    <div style={{ fontSize: '11px', color: txtMuted, marginBottom: '4px' }}>2019 ELECTED MP &amp; PARTY</div>
                    <div style={{ fontSize: '16px', fontWeight: 800, color: txtPrimary, marginBottom: '6px' }}>{rec.winner}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                      {flagUrl ? (
                        <img src={flagUrl} alt="" style={{ width: '18px', height: '18px', objectFit: 'contain', backgroundColor: '#FFF', borderRadius: '3px' }} />
                      ) : (
                        <span>{getPartySymbol(party)}</span>
                      )}
                      <span style={{ fontWeight: 700, color: getPartyColor(party) }}>{party}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', color: txtMuted }}>
                      <span>Margin: <strong style={{ color: '#10B981' }}>{Number(rec.margin || 0).toLocaleString()}</strong></span>
                      {rec.turnout_percentage && <span>Turnout: <strong style={{ color: txtPrimary }}>{rec.turnout_percentage}%</strong></span>}
                    </div>
                  </div>
                ) : (
                  <div style={{ fontSize: '13px', color: txtMuted, marginBottom: '14px' }}>
                    Delimitation boundary in {stateName}. Open full constituency archive to browse election cycles.
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => navigateClient(`/elections/lok-sabha/2019/${sSlug}/${cSlug}`)}
                    style={{ padding: '10px 14px', borderRadius: '8px', border: 'none', backgroundColor: '#2563EB', color: '#FFFFFF', fontWeight: 700, fontSize: '13px', cursor: 'pointer' }}
                  >
                    Open Full Seat History &amp; Mood Poll →
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateClient(`/elections/state/${sSlug}`)}
                    style={{ padding: '9px 14px', borderRadius: '8px', border: `1px solid ${borderCol}`, backgroundColor: 'transparent', color: txtPrimary, fontWeight: 600, fontSize: '12.5px', cursor: 'pointer' }}
                  >
                    Explore {stateName} Assembly Hub →
                  </button>
                </div>
              </div>
            );
          })() : layer === 'states' ? (() => {
            const stName = activeFeature.props.name || '';
            const stSlug = toSlug(stName === 'Orissa' ? 'Odisha' : stName === 'Uttaranchal' ? 'Uttarakhand' : stName);
            const meta = latestStateMeta[normState(stName)];
            const hasMlc = BICAMERAL_MLC_STATES.has(normState(stName));
            return (
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: '#38BDF8', fontWeight: 700, marginBottom: '4px' }}>
                  STATE / UNION TERRITORY HUB
                </div>
                <h3 style={{ fontSize: '22px', fontWeight: 800, color: txtPrimary, margin: '0 0 12px 0' }}>{stName}</h3>
                {meta && (
                  <div style={{ backgroundColor: bgCard, borderRadius: '10px', padding: '14px', border: `1px solid ${borderCol}`, marginBottom: '12px', fontSize: '13px' }}>
                    <div style={{ color: txtMuted, marginBottom: '4px' }}>Latest Assembly Cycle: <strong style={{ color: txtPrimary }}>{meta.year}</strong></div>
                    <div style={{ color: txtMuted, marginBottom: '4px' }}>Assembly Strength: <strong style={{ color: txtPrimary }}>{meta.totalSeats} Seats</strong></div>
                    {meta.leadParty && (
                      <div style={{ color: txtMuted }}>
                        Leading Party: <strong style={{ color: getPartyColor(meta.leadParty) }}>{meta.leadParty} ({meta.leadSeats})</strong>
                      </div>
                    )}
                    <div style={{ marginTop: '8px', fontSize: '12px', color: hasMlc ? '#10B981' : txtMuted }}>
                      {hasMlc ? '✓ Bicameral Legislature (Vidhan Sabha + Vidhan Parishad MLC)' : '• Unicameral Legislature (Vidhan Sabha)'}
                    </div>
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => navigateClient(`/elections/state/${stSlug}`)}
                    style={{ padding: '10px 14px', borderRadius: '8px', border: 'none', backgroundColor: '#2563EB', color: '#FFFFFF', fontWeight: 700, fontSize: '13px', cursor: 'pointer' }}
                  >
                    Open {stName} Election Results →
                  </button>
                  <button
                    type="button"
                    onClick={() => { setStateFilter(stName); setLayer('ls'); setSelectedFeature(null); }}
                    style={{ padding: '9px 14px', borderRadius: '8px', border: `1px solid ${borderCol}`, backgroundColor: 'transparent', color: txtPrimary, fontWeight: 600, fontSize: '12.5px', cursor: 'pointer' }}
                  >
                    Zoom Into Lok Sabha Seats in {stName}
                  </button>
                </div>
              </div>
            );
          })() : (() => {
            const dist = activeFeature.props.district || '';
            const st = activeFeature.props.state || '';
            const stSlug = toSlug(st);
            return (
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: '#38BDF8', fontWeight: 700, marginBottom: '4px' }}>
                  DISTRICT / ZILLA PARISHAD TIER
                </div>
                <h3 style={{ fontSize: '22px', fontWeight: 800, color: txtPrimary, margin: '0 0 8px 0' }}>{dist}</h3>
                <p style={{ fontSize: '13px', color: txtMuted, margin: '0 0 14px 0' }}>
                  District governance under <strong style={{ color: txtPrimary }}>{st}</strong> covering Zilla Parishad, Block Samitis, and Urban Local Bodies.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => navigateClient(`/elections/state/${stSlug}`)}
                    style={{ padding: '10px 14px', borderRadius: '8px', border: 'none', backgroundColor: '#2563EB', color: '#FFFFFF', fontWeight: 700, fontSize: '13px', cursor: 'pointer' }}
                  >
                    Explore {st} Assembly &amp; MLAs →
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateClient('/elections/municipal')}
                    style={{ padding: '9px 14px', borderRadius: '8px', border: `1px solid ${borderCol}`, backgroundColor: 'transparent', color: txtPrimary, fontWeight: 600, fontSize: '12.5px', cursor: 'pointer' }}
                  >
                    View Municipal Bodies in District →
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
