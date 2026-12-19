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

export default function IndiaMapExplorer({ initialLayer = 'ls', defaultState = '' }) {
  const [layer, setLayer] = useState(initialLayer);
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

  /* Monochrome Cartographic Fill Scale */
  const getFeatureFill = (f, isSelected, isHovered) => {
    const activeHighlight = stateFilter || searchTerm.trim();
    const isMatched = matchesFilter(f);
    if (activeHighlight && !isMatched) {
      return '#ECECE8';
    }

    if (isSelected) return '#0A0A0A';
    if (isHovered) return '#2E2E2C';

    if (layer === 'ls') {
      const rec = matchLsRecord(f.props);
      return rec?.party ? getPartyColor(rec.party) : '#C8C8C2';
    }

    if (layer === 'states') {
      const stMeta = latestStateMeta[normState(f.props.name)];
      return stMeta?.leadParty ? getPartyColor(stMeta.leadParty) : '#B8B8B0';
    }

    return '#C8C8C2';
  };

  const activeFeature = selectedFeature || hoveredFeature;

  const vbW = 640 / zoom;
  const vbH = 700 / zoom;
  const vbX = Math.max(0, Math.min(640 - vbW, (640 - vbW) / 2 + pan.x));
  const vbY = Math.max(0, Math.min(700 - vbH, (700 - vbH) / 2 + pan.y));

  return (
    <div className="gazette-card" style={{ padding: '22px 24px', marginBottom: '26px', borderTop: '2px solid var(--ink-black)' }}>
      {/* Top Cartographic Controls */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px', paddingBottom: '12px', borderBottom: '1px solid var(--rule-hairline)' }}>
        <div>
          <div className="broadsheet-kicker" style={{ marginBottom: '2px' }}>
            ENGRAVED CARTOGRAPHIC ATLAS • REPUBLIC OF INDIA
          </div>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '21px', fontWeight: 800, color: 'var(--ink-black)', margin: 0 }}>
            Inspect Any Constituency, State, or District Boundary
          </h2>
        </div>

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {[
            { id: 'ls', label: 'I. Lok Sabha (543)' },
            { id: 'states', label: 'II. States & MLC (35)' },
            { id: 'districts', label: 'III. Districts & Zilla Parishad' }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => { setLayer(tab.id); setSelectedFeature(null); setHoveredFeature(null); }}
              className={`broadsheet-tab ${layer === tab.id ? 'active' : ''}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filter & Scale Controls */}
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '16px' }}>
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder={layer === 'ls' ? 'Search parliamentary seat (e.g. Varanasi, Panaji)...' : layer === 'states' ? 'Search state or union territory...' : 'Search administrative district...'}
          style={{ flex: '1 1 220px' }}
        />
        <select
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
          style={{ width: 'auto', minWidth: '180px' }}
        >
          <option value="">All States &amp; UTs</option>
          {availableStates.map(s => <option key={s} value={s}>{s}</option>)}
        </select>

        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <button type="button" onClick={() => setZoom(z => Math.min(4, Number((z + 0.5).toFixed(1))))} className="btn-secondary" style={{ padding: '0 12px' }}>+</button>
          <button type="button" onClick={() => setZoom(z => Math.max(1, Number((z - 0.5).toFixed(1))))} className="btn-secondary" style={{ padding: '0 12px' }}>−</button>
          <button type="button" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); setStateFilter(''); setSearchTerm(''); setSelectedFeature(null); }} className="btn-secondary" style={{ fontSize: '10.5px' }}>RESET PLATE</button>
        </div>
      </div>

      {/* Split Plate: Engraved SVG Map Left + Gazetteer Ledger Right */}
      <div className="two-column-grid" style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: '20px', alignItems: 'start' }}>
        <div style={{ backgroundColor: 'var(--paper-canvas)', border: '1px solid var(--ink-black)', padding: '12px', position: 'relative', minHeight: '430px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {loadingLayer ? (
            <div style={{ color: 'var(--ink-pewter)', fontSize: '11.5px', fontFamily: 'var(--font-mono)', letterSpacing: '0.08em' }}>
              ENGRAVING CARTOGRAPHIC PLATE...
            </div>
          ) : (
            <svg
              viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
              style={{ width: '100%', height: 'auto', maxHeight: '540px', display: 'block', touchAction: 'manipulation' }}
              role="img"
              aria-label="Monochrome Cartographic Electoral Map of India"
            >
              {features.map((f) => {
                const isSelected = selectedFeature?.id === f.id;
                const isHovered = hoveredFeature?.id === f.id;
                return (
                  <path
                    key={f.id}
                    d={f.pathD}
                    fill={getFeatureFill(f, isSelected, isHovered)}
                    fillOpacity={isSelected ? 1 : (isHovered ? 0.92 : 0.85)}
                    stroke={isSelected ? '#FFFFFF' : '#F5F5F2'}
                    strokeWidth={isSelected ? 1.5 / zoom : (layer === 'states' ? 0.95 / zoom : 0.45 / zoom)}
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

        {/* Gazetteer Detail Ledger */}
        <div style={{ backgroundColor: 'var(--paper-tint)', border: '1px solid var(--rule-hairline)', borderTop: '2px solid var(--ink-black)', padding: '20px', minHeight: '290px' }}>
          {!activeFeature ? (
            <div style={{ fontFamily: 'var(--font-editorial)', color: 'var(--ink-graphite)', fontSize: '14.5px', lineHeight: 1.65 }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700, color: 'var(--ink-pewter)', letterSpacing: '0.1em', marginBottom: '6px' }}>
                § CARTOGRAPHIC GAZETTEER
              </div>
              <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '18px', color: 'var(--ink-black)', display: 'block', marginBottom: '8px' }}>
                Select Any Region on the Map Plate
              </strong>
              Hover or click any Parliamentary Constituency, State, or District boundary to inspect returned winners, majority margins, and jump directly to full archival rolls.
              <div style={{ marginTop: '16px', paddingTop: '12px', borderTop: '1px solid var(--rule-hairline)', fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-charcoal)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div><span style={{ display: 'inline-block', width: '10px', height: '10px', backgroundColor: '#0A0A0A', marginRight: '6px' }} /> DEEP INK — BJP / NDA MAJORITY</div>
                <div><span style={{ display: 'inline-block', width: '10px', height: '10px', backgroundColor: '#3A3A38', marginRight: '6px' }} /> GRAPHITE — INC / UPA SEATS</div>
                <div><span style={{ display: 'inline-block', width: '10px', height: '10px', backgroundColor: '#666660', marginRight: '6px' }} /> PEWTER — REGIONAL &amp; STATE PARTIES</div>
                <div><span style={{ display: 'inline-block', width: '10px', height: '10px', backgroundColor: '#C8C8C2', border: '1px solid #73736E', marginRight: '6px' }} /> SILVER — DELIMITATION BOUNDARY</div>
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
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-pewter)', fontWeight: 700, letterSpacing: '0.08em', marginBottom: '4px' }}>
                  LOK SABHA CONSTITUENCY {activeFeature.props.pcNo ? `NO. ${activeFeature.props.pcNo}` : ''} • {stateName.toUpperCase()}
                </div>
                <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '24px', fontWeight: 900, color: 'var(--ink-black)', margin: '0 0 14px 0' }}>{seatName}</h3>

                {rec ? (
                  <div style={{ backgroundColor: 'var(--paper-sheet)', padding: '14px', border: '1px solid var(--rule-hairline)', marginBottom: '16px' }}>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-pewter)', marginBottom: '4px' }}>RETURNED MP &amp; PARTY</div>
                    <div style={{ fontFamily: 'var(--font-serif)', fontSize: '17px', fontWeight: 800, color: 'var(--ink-black)', marginBottom: '8px' }}>{rec.winner}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                      {flagUrl ? (
                        <img src={flagUrl} alt="" style={{ width: '16px', height: '16px', objectFit: 'contain', backgroundColor: '#FFF', border: '1px solid var(--rule-hairline)', padding: '1px' }} />
                      ) : (
                        <span>{getPartySymbol(party)}</span>
                      )}
                      <span className="badge badge-official">{party}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: '11.5px', color: 'var(--ink-slate)' }}>
                      <span>MARGIN: <strong style={{ color: 'var(--ink-black)' }}>{Number(rec.margin || 0).toLocaleString()}</strong></span>
                      {rec.turnout_percentage && <span>TURNOUT: <strong style={{ color: 'var(--ink-black)' }}>{rec.turnout_percentage}%</strong></span>}
                    </div>
                  </div>
                ) : (
                  <div style={{ fontFamily: 'var(--font-editorial)', fontSize: '14px', color: 'var(--ink-slate)', marginBottom: '16px' }}>
                    Delimitation boundary in {stateName}. Open the full constituency register to inspect electoral cycles.
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => navigateClient(`/elections/lok-sabha/2019/${sSlug}/${cSlug}`)}
                    className="btn-primary"
                    style={{ width: '100%' }}
                  >
                    Open Full Seat Return &amp; Ballot →
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateClient(`/elections/state/${sSlug}`)}
                    className="btn-secondary"
                    style={{ width: '100%' }}
                  >
                    Inspect {stateName} Assembly Archive →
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
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-pewter)', fontWeight: 700, letterSpacing: '0.08em', marginBottom: '4px' }}>
                  STATE / UNION TERRITORY REGISTER
                </div>
                <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '24px', fontWeight: 900, color: 'var(--ink-black)', margin: '0 0 14px 0' }}>{stName}</h3>
                {meta && (
                  <div style={{ backgroundColor: 'var(--paper-sheet)', padding: '14px', border: '1px solid var(--rule-hairline)', marginBottom: '14px', fontFamily: 'var(--font-mono)', fontSize: '12px' }}>
                    <div style={{ color: 'var(--ink-slate)', marginBottom: '6px' }}>LATEST CYCLE: <strong style={{ color: 'var(--ink-black)' }}>{meta.year}</strong></div>
                    <div style={{ color: 'var(--ink-slate)', marginBottom: '6px' }}>CHAMBER STRENGTH: <strong style={{ color: 'var(--ink-black)' }}>{meta.totalSeats} SEATS</strong></div>
                    {meta.leadParty && (
                      <div style={{ color: 'var(--ink-slate)' }}>
                        LEADING PARTY: <strong style={{ color: 'var(--ink-black)' }}>{meta.leadParty} ({meta.leadSeats})</strong>
                      </div>
                    )}
                    <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--rule-light)', fontSize: '11px', color: 'var(--ink-charcoal)' }}>
                      {hasMlc ? '✓ Bicameral Legislature (Vidhan Sabha + Vidhan Parishad)' : '• Unicameral Legislature (Vidhan Sabha)'}
                    </div>
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => navigateClient(`/elections/state/${stSlug}`)}
                    className="btn-primary"
                    style={{ width: '100%' }}
                  >
                    Open {stName} Assembly Returns →
                  </button>
                  <button
                    type="button"
                    onClick={() => { setStateFilter(stName); setLayer('ls'); setSelectedFeature(null); }}
                    className="btn-secondary"
                    style={{ width: '100%' }}
                  >
                    Inspect Lok Sabha Seats in {stName}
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
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-pewter)', fontWeight: 700, letterSpacing: '0.08em', marginBottom: '4px' }}>
                  ADMINISTRATIVE DISTRICT &amp; ZILLA PARISHAD
                </div>
                <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '24px', fontWeight: 900, color: 'var(--ink-black)', margin: '0 0 8px 0' }}>{dist}</h3>
                <p style={{ fontFamily: 'var(--font-editorial)', fontSize: '14.5px', color: 'var(--ink-graphite)', margin: '0 0 16px 0', lineHeight: 1.6 }}>
                  District jurisdiction within <strong style={{ color: 'var(--ink-black)' }}>{st}</strong> encompassing Zilla Parishad wards, Block Samitis, and Urban Local Bodies.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => navigateClient(`/elections/state/${stSlug}`)}
                    className="btn-primary"
                    style={{ width: '100%' }}
                  >
                    Inspect {st} Assembly &amp; MLAs →
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateClient('/elections/municipal')}
                    className="btn-secondary"
                    style={{ width: '100%' }}
                  >
                    Browse Municipal Corporations →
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
