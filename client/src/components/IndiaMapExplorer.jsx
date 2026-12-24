import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { api } from '../api/client';
import { getPartySymbol, getPartyFlag, getVibrantPartyColor, getAdminDivisionColor } from '../utils/party_utils';
import stateMetadata from '../data/state_elections_metadata.json';

const BICAMERAL_MLC_STATES = new Set([
  'uttar pradesh', 'maharashtra', 'bihar', 'karnataka', 'andhra pradesh', 'telangana'
]);

const LAYER_CONFIG = {
  states: {
    id: 'states',
    label: 'States & UTs',
    short: 'States',
    kind: 'political',
    rank: 1,
    file: '/maps/india_states.geojson',
    placeholder: 'Search state or UT (e.g. Maharashtra, Goa)...'
  },
  ls: {
    id: 'ls',
    label: 'Lok Sabha',
    short: 'Lok Sabha',
    kind: 'political',
    rank: 2,
    file: '/maps/india_ls_pcs.geojson',
    placeholder: 'Search Lok Sabha seat (e.g. Varanasi, Panaji)...'
  },
  districts: {
    id: 'districts',
    label: 'Districts',
    short: 'Districts',
    kind: 'bureaucratic',
    rank: 3,
    file: '/maps/india_districts.geojson',
    placeholder: 'Search district (e.g. Pune, Lucknow, Bastar)...'
  },
  assembly: {
    id: 'assembly',
    label: 'Vidhan Sabha',
    short: 'Vidhan Sabha',
    kind: 'political',
    rank: 4,
    file: '/maps/india_assembly.geojson',
    placeholder: 'Search Vidhan Sabha constituency (e.g. Jayanagar, Baramati)...'
  },
  subdivisions: {
    id: 'subdivisions',
    label: 'Sub-Divisions & Blocks',
    short: 'Sub-Div / Blocks',
    kind: 'bureaucratic',
    rank: 5,
    file: '/maps/india_subdivisions.geojson',
    placeholder: 'Search sub-division, tehsil, or block...'
  }
};

const MUNICIPAL_TIERS = [
  { id: 'ALL', label: 'All ULBs' },
  { id: 'MAHANAGAR_PALIKA', label: 'Mahanagar Palika' },
  { id: 'NAGAR_PALIKA', label: 'Nagar Palika' },
  { id: 'NAGAR_PARISHAD', label: 'Nagar Parishad' },
  { id: 'NAGAR_PANCHAYAT', label: 'Nagar Panchayat' }
];

const MUN_TYPE_SHORT = {
  MAHANAGAR_PALIKA: 'Mahanagar Palika',
  NAGAR_PALIKA: 'Nagar Palika',
  NAGAR_PARISHAD: 'Nagar Parishad',
  NAGAR_PANCHAYAT: 'Nagar Panchayat'
};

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
  'andaman & nicobar': 'andaman and nicobar islands',
  'nct of delhi': 'delhi',
  'jammu & kashmir': 'jammu and kashmir',
  'dadra & nagar haveli': 'dadra and nagar haveli',
  'daman & diu': 'daman and diu'
};

const normState = (s) => {
  const clean = String(s || '').replace(/_/g, ' ').replace(/&/g, 'and').toLowerCase().trim();
  return STATE_ALIAS[clean] || clean;
};

const MAP_W = 640;
const MAP_H = 690;

const projectPoint = ([lon, lat]) => {
  const x = ((lon - 67.8) / (97.6 - 67.8)) * 600 + 20;
  const y = ((37.2 - lat) / (37.2 - 6.5)) * 666 + 12;
  return [Number(x.toFixed(1)), Number(y.toFixed(1))];
};

const prepareGeometry = (geometry) => {
  if (!geometry) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let mainRing = [];

  const ringToPath = (ring) => {
    if (!Array.isArray(ring) || ring.length === 0) return '';
    if (ring.length > mainRing.length) mainRing = ring;
    return ring.map((pt, i) => {
      const [x, y] = projectPoint(pt);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      return `${i === 0 ? 'M' : 'L'}${x},${y}`;
    }).join('') + 'Z';
  };

  let pathD = '';
  if (geometry.type === 'Polygon') {
    pathD = (geometry.coordinates || []).map(ringToPath).join(' ');
  } else if (geometry.type === 'MultiPolygon') {
    pathD = (geometry.coordinates || []).map(poly => (poly || []).map(ringToPath).join(' ')).join(' ');
  }
  if (!pathD || !Number.isFinite(minX)) return null;

  let sx = 0, sy = 0, cnt = 0;
  for (const pt of mainRing) {
    const [x, y] = projectPoint(pt);
    sx += x; sy += y; cnt++;
  }
  const centroid = cnt > 0 ? [Number((sx / cnt).toFixed(1)), Number((sy / cnt).toFixed(1))] : [(minX + maxX) / 2, (minY + maxY) / 2];

  return { pathD, centroid, bbox: [minX, minY, maxX, maxY] };
};

const navigateClient = (url) => {
  window.history.pushState({}, '', url);
  window.dispatchEvent(new Event('popstate'));
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

const BasePolygonLayer = React.memo(function BasePolygonLayer({
  features,
  baseLayerId,
  zoom,
  selectedId,
  hoveredId,
  stateFilterNorm,
  searchTermLower,
  getFillColor,
  onFeatureHover,
  onFeatureLeave,
  onFeatureClick
}) {
  const strokeW = baseLayerId === 'states'
    ? 1.0 / zoom
    : baseLayerId === 'ls' || baseLayerId === 'districts'
      ? 0.55 / zoom
      : 0.35 / zoom;

  const hasFilter = Boolean(stateFilterNorm || searchTermLower);

  return (
    <g>
      {features.map((f) => {
        const isSelected = selectedId === f.id;
        const isHovered = hoveredId === f.id;
        const stNorm = normState(f.props.state || f.props.name || '');
        let matched = true;
        if (stateFilterNorm && stNorm !== stateFilterNorm) matched = false;
        if (matched && searchTermLower) {
          const hay = `${f.props.pc || ''} ${f.props.ac || ''} ${f.props.district || f.props.dist || ''} ${f.props.subdist || ''} ${f.props.state || f.props.name || ''}`.toLowerCase();
          if (!hay.includes(searchTermLower)) matched = false;
        }

        const baseFill = getFillColor(f);
        const fill = (hasFilter && !matched) ? '#E5E7EB' : baseFill;
        const opacity = isSelected ? 1 : (isHovered ? 0.95 : (hasFilter && !matched ? 0.35 : 0.86));

        return (
          <path
            key={f.id}
            d={f.pathD}
            fill={fill}
            fillOpacity={opacity}
            stroke={isSelected ? '#0F172A' : (isHovered ? '#111827' : '#FFFFFF')}
            strokeWidth={isSelected ? Math.max(1.4 / zoom, 0.3) : (isHovered ? Math.max(1.1 / zoom, 0.25) : strokeW)}
            style={{ cursor: 'pointer' }}
            onMouseEnter={(e) => onFeatureHover(f, e)}
            onMouseMove={(e) => onFeatureHover(f, e)}
            onMouseLeave={onFeatureLeave}
            onClick={(e) => { e.stopPropagation(); onFeatureClick(f); }}
          />
        );
      })}
    </g>
  );
});

const OverlayBoundaryLayer = React.memo(function OverlayBoundaryLayer({ features, layerId, zoom }) {
  if (!features?.length) return null;
  const strokeColor = layerId === 'states' ? '#0F172A' : layerId === 'ls' ? '#1E293B' : '#334155';
  const strokeWidth = layerId === 'states'
    ? 1.5 / zoom
    : layerId === 'ls'
      ? 1.05 / zoom
      : 0.7 / zoom;

  return (
    <g pointerEvents="none">
      {features.map((f) => (
        <path
          key={`ov-${f.id}`}
          d={f.pathD}
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity={0.55}
          strokeWidth={strokeWidth * 1.9}
          strokeLinejoin="round"
        />
      ))}
      {features.map((f) => (
        <path
          key={`ov2-${f.id}`}
          d={f.pathD}
          fill="none"
          stroke={strokeColor}
          strokeOpacity={0.9}
          strokeWidth={strokeWidth}
          strokeDasharray={layerId === 'ls' || layerId === 'districts' ? `${3 / zoom} ${2 / zoom}` : undefined}
          strokeLinejoin="round"
        />
      ))}
    </g>
  );
});

export default function IndiaMapExplorer({ initialLayer = 'ls', defaultState = '', fullScreen = false }) {
  const safeInitial = LAYER_CONFIG[initialLayer] ? initialLayer : 'ls';
  const [activeLayers, setActiveLayers] = useState([safeInitial]);
  const [showMunicipal, setShowMunicipal] = useState(false);
  const [municipalTier, setMunicipalTier] = useState('ALL');

  const [geoCache, setGeoCache] = useState({});
  const [munPoints, setMunPoints] = useState([]);
  const [ls2019Index, setLs2019Index] = useState({});
  const [aeLatestIndex, setAeLatestIndex] = useState({});
  const [loadingMap, setLoadingMap] = useState(true);

  const [stateFilter] = useState(defaultState || '');
  const [searchTerm] = useState('');

  const [hoveredTarget, setHoveredTarget] = useState(null); // { kind: 'poly'|'mun', feature }
  const [pinnedTarget, setPinnedTarget] = useState(null);
  const [cursorPx, setCursorPx] = useState(null);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);

  const containerRef = useRef(null);
  const dragStateRef = useRef({ active: false, moved: false, startX: 0, startY: 0, origPanX: 0, origPanY: 0 });

  // Order active layers: finest rank becomes interactive baseLayer; coarser rank (if 2) becomes boundary overlay
  const sortedLayers = useMemo(() => {
    return [...activeLayers].sort((a, b) => LAYER_CONFIG[b].rank - LAYER_CONFIG[a].rank);
  }, [activeLayers]);

  const baseLayer = sortedLayers[0] || 'ls';
  const overlayLayer = sortedLayers[1] || null;

  // Toggle polygon layer keeping strictly max 2 polygon layers at once
  const handleToggleLayer = (id) => {
    setPinnedTarget(null);
    setHoveredTarget(null);
    setActiveLayers(prev => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev; // Keep at least 1 base map layer visible
        return prev.filter(x => x !== id);
      }
      if (prev.length < 2) {
        return [...prev, id];
      }
      // Replace the older selected layer with the new one so user stays at max 2 polygon layers
      return [prev[1], id];
    });
  };

  // Load any needed GeoJSON layer
  useEffect(() => {
    let active = true;
    const missing = activeLayers.filter(id => !geoCache[id]);
    if (missing.length === 0) {
      setLoadingMap(false);
      return;
    }
    setLoadingMap(true);
    Promise.all(
      missing.map(async (layerId) => {
        const res = await fetch(LAYER_CONFIG[layerId].file);
        const data = await res.json();
        const prepared = (data.features || []).map((f, idx) => {
          const g = prepareGeometry(f.geometry);
          if (!g) return null;
          return {
            id: `${layerId}-${f.id ?? idx}`,
            props: f.properties || {},
            pathD: g.pathD,
            centroid: g.centroid,
            bbox: g.bbox
          };
        }).filter(Boolean);
        return [layerId, prepared];
      })
    ).then((entries) => {
      if (!active) return;
      setGeoCache(prev => {
        const next = { ...prev };
        for (const [id, list] of entries) next[id] = list;
        return next;
      });
      setLoadingMap(false);
    }).catch(() => {
      if (active) setLoadingMap(false);
    });
    return () => { active = false; };
  }, [activeLayers]);

  // Load Lok Sabha election records when LS is base
  useEffect(() => {
    if (baseLayer !== 'ls' || Object.keys(ls2019Index).length > 0) return;
    let active = true;
    api.getConstituenciesByYear({ type: 'LOK_SABHA', year: 2019 })
      .then(list => {
        if (!active || !Array.isArray(list)) return;
        const idxMap = {};
        for (const rec of list) {
          const stKey = normState(rec.state);
          const pcKey = normAlpha(rec.constituency);
          const tv = Number(rec.total_votes || 0);
          const tp = Number(rec.turnout_percentage || 0);
          const enriched = {
            ...rec,
            electors: tv > 0 && tp > 0 ? Math.round(tv / (tp / 100)) : null
          };
          idxMap[`${stKey}::${pcKey}`] = enriched;
          if (!idxMap[`pc::${pcKey}`]) idxMap[`pc::${pcKey}`] = enriched;
        }
        setLs2019Index(idxMap);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [baseLayer]);

  // Load Vidhan Sabha election/MLA records when Assembly is base
  useEffect(() => {
    if (baseLayer !== 'assembly' || Object.keys(aeLatestIndex).length > 0) return;
    let active = true;
    api.getAtlasAssemblyLatest()
      .then(data => {
        if (!active || !data || typeof data !== 'object') return;
        setAeLatestIndex(data);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [baseLayer]);

  // Load Municipal body points when Municipal overlay is active
  useEffect(() => {
    if (!showMunicipal || munPoints.length > 0) return;
    let active = true;
    fetch('/maps/india_municipal_points.json')
      .then(r => r.json())
      .then(list => {
        if (!active || !Array.isArray(list)) return;
        const prepared = list
          .filter(m => Array.isArray(m.coords) && m.coords.length === 2)
          .map(m => ({ ...m, svgPt: projectPoint(m.coords) }));
        setMunPoints(prepared);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [showMunicipal]);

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

  const baseFeatures = geoCache[baseLayer] || [];
  const overlayFeatures = overlayLayer ? (geoCache[overlayLayer] || []) : [];

  const availableStates = useMemo(() => {
    const set = new Set();
    baseFeatures.forEach(f => {
      const st = f.props.state || f.props.name;
      if (st) set.add(st);
    });
    return Array.from(set).sort();
  }, [baseFeatures]);

  // Auto-zoom to selected state cleanly
  useEffect(() => {
    if (!stateFilter || baseFeatures.length === 0) return;
    const targetNorm = normState(stateFilter);
    const matches = baseFeatures.filter(f => normState(f.props.state || f.props.name || '') === targetNorm);
    if (matches.length === 0) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const f of matches) {
      if (!f.bbox) continue;
      if (f.bbox[0] < minX) minX = f.bbox[0];
      if (f.bbox[1] < minY) minY = f.bbox[1];
      if (f.bbox[2] > maxX) maxX = f.bbox[2];
      if (f.bbox[3] > maxY) maxY = f.bbox[3];
    }
    if (!Number.isFinite(minX)) return;
    const bw = Math.max(40, maxX - minX);
    const bh = Math.max(40, maxY - minY);
    const nextZoom = Math.min(8, Math.max(1.4, Number(Math.min(MAP_W / (bw * 1.45), MAP_H / (bh * 1.45)).toFixed(2))));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const vbW = MAP_W / nextZoom;
    const vbH = MAP_H / nextZoom;
    setZoom(nextZoom);
    setPan({
      x: cx - vbW / 2 - (MAP_W - vbW) / 2,
      y: cy - vbH / 2 - (MAP_H - vbH) / 2
    });
  }, [stateFilter, baseLayer, baseFeatures.length]);

  const matchLsRecord = useCallback((props) => {
    const stKey = normState(props.state);
    const pcKey = normAlpha(props.pc);
    return ls2019Index[`${stKey}::${pcKey}`] || ls2019Index[`pc::${pcKey}`] || null;
  }, [ls2019Index]);

  const matchAeRecord = useCallback((props) => {
    const stKey = normAlpha(normState(props.state));
    const acKey = normAlpha(props.ac);
    return aeLatestIndex[`${stKey}::${acKey}`] || null;
  }, [aeLatestIndex]);

  const getFillColor = useCallback((f) => {
    if (baseLayer === 'ls') {
      const rec = matchLsRecord(f.props);
      return rec?.party ? getVibrantPartyColor(rec.party) : '#CBD5E1';
    }
    if (baseLayer === 'assembly') {
      const rec = matchAeRecord(f.props);
      return rec?.p ? getVibrantPartyColor(rec.p) : '#CBD5E1';
    }
    if (baseLayer === 'states') {
      const stMeta = latestStateMeta[normState(f.props.name)];
      return stMeta?.leadParty ? getVibrantPartyColor(stMeta.leadParty) : '#94A3B8';
    }
    if (baseLayer === 'districts') {
      return getAdminDivisionColor(f.props.district, f.props.state);
    }
    if (baseLayer === 'subdivisions') {
      return getAdminDivisionColor(f.props.subdist, f.props.dist || f.props.state);
    }
    return '#CBD5E1';
  }, [baseLayer, matchLsRecord, matchAeRecord, latestStateMeta]);

  const filteredMunicipalPoints = useMemo(() => {
    if (!showMunicipal) return [];
    const stNorm = stateFilter ? normState(stateFilter) : '';
    const q = searchTerm.toLowerCase().trim();
    return munPoints.filter(m => {
      if (municipalTier !== 'ALL' && m.type !== municipalTier) return false;
      if (stNorm && normState(m.state) !== stNorm) return false;
      if (q && !`${m.name} ${m.district} ${m.state}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [showMunicipal, munPoints, municipalTier, stateFilter, searchTerm]);

  const vbW = MAP_W / zoom;
  const vbH = MAP_H / zoom;
  const vbX = Math.max(-60, Math.min(MAP_W - vbW + 60, (MAP_W - vbW) / 2 + pan.x));
  const vbY = Math.max(-60, Math.min(MAP_H - vbH + 60, (MAP_H - vbH) / 2 + pan.y));

  // Mouse handlers for BasePolygonLayer
  const handleFeatureHover = useCallback((f, e) => {
    if (dragStateRef.current.active) return;
    setHoveredTarget({ kind: 'poly', feature: f });
    if (containerRef.current && e) {
      const rect = containerRef.current.getBoundingClientRect();
      setCursorPx({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    }
  }, []);

  const handleFeatureLeave = useCallback(() => {
    setHoveredTarget(null);
  }, []);

  const handleFeatureClick = useCallback((f) => {
    if (dragStateRef.current.moved) return;
    setPinnedTarget(prev => (prev?.feature?.id === f.id ? null : { kind: 'poly', feature: f }));
  }, []);

  // Drag-to-pan handlers
  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    dragStateRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y
    };
    setIsPanning(true);
  };

  const onPointerMove = (e) => {
    if (!dragStateRef.current.active) return;
    const dxPx = e.clientX - dragStateRef.current.startX;
    const dyPx = e.clientY - dragStateRef.current.startY;
    if (Math.abs(dxPx) > 4 || Math.abs(dyPx) > 4) {
      dragStateRef.current.moved = true;
    }
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || !rect.width) return;
    const scale = Math.max(vbW / rect.width, vbH / rect.height);
    setPan({
      x: dragStateRef.current.origPanX - dxPx * scale,
      y: dragStateRef.current.origPanY - dyPx * scale
    });
  };

  const onPointerUp = () => {
    dragStateRef.current.active = false;
    setIsPanning(false);
    setTimeout(() => { dragStateRef.current.moved = false; }, 30);
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handleWheel = (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.25 : 0.8;
      setZoom(z => Math.min(16, Math.max(1, Number((z * factor).toFixed(2)))));
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  const activeCallout = pinnedTarget || hoveredTarget;
  const isPinned = Boolean(pinnedTarget);

  // Compute callout screen position (if pinned, follow SVG centroid across zoom/pan; if hovered, follow cursor)
  const calloutPosition = useMemo(() => {
    if (!activeCallout || !containerRef.current) return null;
    const rect = containerRef.current.getBoundingClientRect();
    let ax = cursorPx?.x ?? rect.width / 2;
    let ay = cursorPx?.y ?? rect.height / 2;

    if (isPinned || !cursorPx) {
      const pt = activeCallout.kind === 'mun'
        ? activeCallout.feature.svgPt
        : activeCallout.feature.centroid;
      if (pt) {
        // viewBox preserveAspectRatio="xMidYMid meet"
        const scale = Math.min(rect.width / vbW, rect.height / vbH);
        const offsetX = (rect.width - vbW * scale) / 2;
        const offsetY = (rect.height - vbH * scale) / 2;
        ax = offsetX + (pt[0] - vbX) * scale;
        ay = offsetY + (pt[1] - vbY) * scale;
      }
    }

    const boxW = 304;
    const boxH = 215;
    const placeLeft = ax > rect.width - boxW - 36;
    const left = placeLeft ? Math.max(12, ax - boxW - 18) : Math.min(rect.width - boxW - 12, ax + 18);
    const top = Math.max(12, Math.min(rect.height - boxH - 12, ay - boxH / 2));
    const arrowY = Math.max(18, Math.min(boxH - 18, ay - top));

    return { left, top, arrowY, placeLeft, ax, ay };
  }, [activeCallout, isPinned, cursorPx, vbX, vbY, vbW, vbH]);

  const buildCalloutContent = () => {
    if (!activeCallout) return null;

    if (activeCallout.kind === 'mun') {
      const m = activeCallout.feature;
      const accent = getVibrantPartyColor(m.rulingParty);
      const flag = getPartyFlag(m.rulingParty);
      return {
        accent,
        kicker: `${MUN_TYPE_SHORT[m.type] || m.type} • ${m.state}`.toUpperCase(),
        title: m.name,
        subtitle: `District: ${m.district} • ${m.year || ''} Poll`,
        personLabel: 'MAYOR / CHAIRPERSON',
        personName: m.mayor || 'Municipal Council',
        party: m.rulingParty,
        flag,
        metrics: [
          { label: 'SEATS WON / TOTAL', value: m.majoritySeats ? `${m.partyStandings?.[0]?.seats || m.majoritySeats}+ / ${m.totalSeats}` : `${m.totalSeats} Wards` },
          { label: 'RULING ALLIANCE', value: m.rulingAlliance || m.rulingParty || '—' },
          { label: 'STATUS', value: m.status || 'Elected' }
        ],
        ctaLabel: 'Open Municipal Ward Ledger →',
        ctaPath: '/elections/municipal'
      };
    }

    const f = activeCallout.feature;

    if (baseLayer === 'ls') {
      const rec = matchLsRecord(f.props);
      const stateName = rec?.state || f.props.state || '';
      const seatName = rec?.constituency || f.props.pc || '';
      const party = rec?.party;
      return {
        accent: getVibrantPartyColor(party),
        kicker: `LOK SABHA SEAT ${f.props.pcNo ? `#${f.props.pcNo}` : ''} • ${stateName}`.toUpperCase(),
        title: seatName,
        subtitle: `${stateName} Parliamentary Constituency`,
        personLabel: 'MEMBER OF PARLIAMENT (MP)',
        personName: rec?.winner || 'Official Archive Record',
        party,
        flag: getPartyFlag(party),
        metrics: [
          { label: 'ELECTORS (EST.)', value: rec?.electors ? rec.electors.toLocaleString() : '—' },
          { label: 'VOTES POLLED', value: rec?.total_votes ? Number(rec.total_votes).toLocaleString() : '—' },
          { label: 'WINNING MARGIN', value: rec?.margin ? Number(rec.margin).toLocaleString() : '—' },
          { label: 'TURNOUT', value: rec?.turnout_percentage ? `${rec.turnout_percentage}%` : '—' }
        ],
        ctaLabel: 'Inspect Full Seat Return →',
        ctaPath: `/elections/lok-sabha/2019/${rec?.stateSlug || toSlug(stateName)}/${rec?.constituencySlug || toSlug(seatName)}`
      };
    }

    if (baseLayer === 'assembly') {
      const rec = matchAeRecord(f.props);
      const stateName = rec?.s || f.props.state || '';
      const acName = rec?.c || f.props.ac || '';
      const party = rec?.p;
      return {
        accent: getVibrantPartyColor(party),
        kicker: `VIDHAN SABHA AC ${f.props.acNo ? `#${f.props.acNo}` : ''} • ${stateName}`.toUpperCase(),
        title: acName,
        subtitle: `District: ${rec?.d || f.props.dist || '—'} • PC: ${f.props.pc || '—'}`,
        personLabel: 'SITTING MLA / WINNER',
        personName: rec?.w || 'Constituency Record',
        party,
        flag: getPartyFlag(party),
        photo: rec?.ph || null,
        metrics: [
          { label: 'ELECTORS (EST.)', value: rec?.el ? rec.el.toLocaleString() : '—' },
          { label: 'VOTES POLLED', value: rec?.tv ? Number(rec.tv).toLocaleString() : '—' },
          { label: 'MARGIN', value: rec?.m ? Number(rec.m).toLocaleString() : '—' },
          { label: 'TURNOUT', value: rec?.tp ? `${rec.tp}%` : '—' }
        ],
        ctaLabel: rec?.y ? `Inspect ${rec.y} Assembly Return →` : `Inspect ${stateName} Assembly →`,
        ctaPath: rec?.y
          ? `/elections/state/${rec.ss || toSlug(stateName)}/${rec.y}/${rec.cs || toSlug(acName)}`
          : `/elections/state/${toSlug(stateName)}`
      };
    }

    if (baseLayer === 'states') {
      const stName = f.props.name || '';
      const stSlug = toSlug(normState(stName));
      const meta = latestStateMeta[normState(stName)];
      const hasMlc = BICAMERAL_MLC_STATES.has(normState(stName));
      return {
        accent: getVibrantPartyColor(meta?.leadParty),
        kicker: 'STATE / UNION TERRITORY',
        title: stName,
        subtitle: hasMlc ? 'Bicameral (Vidhan Sabha + Parishad)' : 'Unicameral (Vidhan Sabha)',
        personLabel: 'LEADING ASSEMBLY PARTY',
        personName: meta?.leadParty ? `${meta.leadParty} (${meta.leadSeats} seats)` : 'Archive Tracked',
        party: meta?.leadParty,
        flag: getPartyFlag(meta?.leadParty),
        metrics: [
          { label: 'LATEST CYCLE', value: meta?.year || '—' },
          { label: 'ASSEMBLY SEATS', value: meta?.totalSeats || '—' }
        ],
        ctaLabel: `Open ${stName} Assembly Archive →`,
        ctaPath: `/elections/state/${stSlug}`
      };
    }

    if (baseLayer === 'districts') {
      const dist = f.props.district || '';
      const st = f.props.state || '';
      return {
        accent: getAdminDivisionColor(dist, st),
        kicker: `ADMINISTRATIVE DISTRICT • ${st}`.toUpperCase(),
        title: dist,
        subtitle: `Zilla Parishad & Revenue District in ${st}`,
        personLabel: 'BUREAUCRATIC TIER',
        personName: 'District Collectorate / Zilla Parishad',
        metrics: [
          { label: 'STATE / UT', value: st },
          { label: 'TIER', value: 'District / ZP' }
        ],
        ctaLabel: `Inspect ${st} Seats & MLAs →`,
        ctaPath: `/elections/state/${toSlug(normState(st))}`
      };
    }

    // Sub-divisions / Tehsils / Blocks
    const sub = f.props.subdist || '';
    const dist = f.props.dist || '';
    const st = f.props.state || '';
    return {
      accent: getAdminDivisionColor(sub, dist || st),
      kicker: `SUB-DIVISION / TEHSIL / BLOCK • ${st}`.toUpperCase(),
      title: sub,
      subtitle: `District: ${dist} • LGD Code: ${f.props.code || '—'}`,
      personLabel: 'ADMINISTRATIVE JURISDICTION',
      personName: 'Sub-Divisional / Tehsil / Block HQ',
      metrics: [
        { label: 'DISTRICT', value: dist || '—' },
        { label: 'STATE / UT', value: st || '—' }
      ],
      ctaLabel: `Open ${st} Electoral Register →`,
      ctaPath: `/elections/state/${toSlug(normState(st))}`
    };
  };

  const calloutData = buildCalloutContent();

  return (
    <div
      style={{
        width: '100%',
        margin: 0,
        padding: 0,
        backgroundColor: '#F4F6F9',
        ...(fullScreen ? { height: 'calc(100vh - 68px)', display: 'flex', flexDirection: 'column', overflow: 'hidden' } : {})
      }}
    >
      {/* FLUSH UPPER FILTER BAR (Touches Navbar directly, zero extra borders) */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '6px',
          padding: '5px 14px',
          backgroundColor: 'var(--paper-sheet)',
          borderBottom: '1px solid var(--rule-light)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '5px' }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 700, color: 'var(--ink-pewter)', letterSpacing: '0.07em', marginRight: '2px' }}>
            POLITICAL:
          </span>
          {['states', 'ls', 'assembly'].map(id => {
            const cfg = LAYER_CONFIG[id];
            const isOn = activeLayers.includes(id);
            const isBase = baseLayer === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleToggleLayer(id)}
                className={`broadsheet-tab ${isOn ? 'active' : ''}`}
                style={{ height: '26px', fontSize: '10px', padding: '0 9px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                title={isOn ? (isBase ? 'Primary colored interactive layer' : 'Boundary overlay layer') : 'Click to add layer (max 2 boundary layers)'}
              >
                <span>{cfg.label}</span>
                {isOn && activeLayers.length === 2 && (
                  <span style={{ fontSize: '8px', padding: '0 3px', border: '1px solid currentColor', opacity: 0.85 }}>
                    {isBase ? 'FILL' : 'BORDER'}
                  </span>
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => { setShowMunicipal(s => !s); if (pinnedTarget?.kind === 'mun') setPinnedTarget(null); }}
            className={`broadsheet-tab ${showMunicipal ? 'active' : ''}`}
            style={{
              height: '26px',
              fontSize: '10px',
              padding: '0 9px',
              borderColor: showMunicipal ? '#0D9488' : undefined,
              backgroundColor: showMunicipal ? '#0D9488' : undefined,
              color: showMunicipal ? '#FFFFFF' : undefined
            }}
          >
            Municipal Bodies (47)
          </button>

          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 700, color: 'var(--ink-pewter)', letterSpacing: '0.07em', marginLeft: '6px', marginRight: '2px' }}>
            ADMIN:
          </span>
          {['districts', 'subdivisions'].map(id => {
            const cfg = LAYER_CONFIG[id];
            const isOn = activeLayers.includes(id);
            const isBase = baseLayer === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleToggleLayer(id)}
                className={`broadsheet-tab ${isOn ? 'active' : ''}`}
                style={{ height: '26px', fontSize: '10px', padding: '0 9px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <span>{cfg.label}</span>
                {isOn && activeLayers.length === 2 && (
                  <span style={{ fontSize: '8px', padding: '0 3px', border: '1px solid currentColor', opacity: 0.85 }}>
                    {isBase ? 'FILL' : 'BORDER'}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {showMunicipal && MUNICIPAL_TIERS.map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMunicipalTier(t.id)}
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '9.5px',
                fontWeight: 700,
                padding: '2px 7px',
                height: '24px',
                cursor: 'pointer',
                border: '1px solid var(--rule-hairline)',
                backgroundColor: municipalTier === t.id ? '#0F766E' : '#FFFFFF',
                color: municipalTier === t.id ? '#FFFFFF' : 'var(--ink-charcoal)'
              }}
            >
              {t.label}
            </button>
          ))}
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', color: 'var(--ink-slate)', backgroundColor: 'var(--paper-tint)', border: '1px solid var(--rule-hairline)', padding: '2px 7px' }}>
            BOUNDARY LAYERS: <strong>{activeLayers.length}/2</strong>{showMunicipal ? ' + ULB PINS' : ''}
          </div>
        </div>
      </div>

      {/* FULL-SCREEN BORDERLESS MAP CANVAS */}
      <div
        ref={containerRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        onClick={() => { if (!dragStateRef.current.moved) setPinnedTarget(null); }}
        style={{
          position: 'relative',
          width: '100%',
          ...(fullScreen ? { flex: 1, minHeight: 0 } : { height: '560px' }),
          backgroundColor: '#F4F6F9',
          overflow: 'hidden',
          cursor: isPanning ? 'grabbing' : 'grab',
          userSelect: 'none'
        }}
      >
        {loadingMap && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 30,
              backgroundColor: 'rgba(244, 246, 249, 0.85)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontFamily: 'var(--font-mono)',
              fontSize: '12px',
              fontWeight: 700,
              letterSpacing: '0.08em',
              color: 'var(--ink-black)'
            }}
          >
            LOADING {LAYER_CONFIG[baseLayer].label.toUpperCase()} BOUNDARIES...
          </div>
        )}

        <svg
          viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
          style={{ width: '100%', height: '100%', display: 'block' }}
          role="img"
          aria-label="Interactive Political and Administrative Atlas of India"
        >
          <BasePolygonLayer
            features={baseFeatures}
            baseLayerId={baseLayer}
            zoom={zoom}
            selectedId={pinnedTarget?.kind === 'poly' ? pinnedTarget.feature.id : null}
            hoveredId={hoveredTarget?.kind === 'poly' ? hoveredTarget.feature.id : null}
            stateFilterNorm={stateFilter ? normState(stateFilter) : ''}
            searchTermLower={searchTerm.toLowerCase().trim()}
            getFillColor={getFillColor}
            onFeatureHover={handleFeatureHover}
            onFeatureLeave={handleFeatureLeave}
            onFeatureClick={handleFeatureClick}
          />

          {overlayLayer && (
            <OverlayBoundaryLayer
              features={overlayFeatures}
              layerId={overlayLayer}
              zoom={zoom}
            />
          )}

          {/* Optional 3rd Overlay: Municipal Bodies City Markers */}
          {showMunicipal && (
            <g>
              {filteredMunicipalPoints.map((m) => {
                const isPinnedMun = pinnedTarget?.kind === 'mun' && pinnedTarget.feature.id === m.id;
                const isHovMun = hoveredTarget?.kind === 'mun' && hoveredTarget.feature.id === m.id;
                const pinFill = getVibrantPartyColor(m.rulingParty);
                const r = (m.type === 'MAHANAGAR_PALIKA' ? 5.2 : m.type === 'NAGAR_PALIKA' ? 4.2 : 3.6) / Math.sqrt(zoom);
                return (
                  <g
                    key={`mun-${m.id}`}
                    transform={`translate(${m.svgPt[0]}, ${m.svgPt[1]})`}
                    style={{ cursor: 'pointer' }}
                    onMouseEnter={(e) => {
                      if (dragStateRef.current.active) return;
                      setHoveredTarget({ kind: 'mun', feature: m });
                      if (containerRef.current) {
                        const rect = containerRef.current.getBoundingClientRect();
                        setCursorPx({ x: e.clientX - rect.left, y: e.clientY - rect.top });
                      }
                    }}
                    onMouseLeave={() => setHoveredTarget(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!dragStateRef.current.moved) {
                        setPinnedTarget(prev => (prev?.feature?.id === m.id ? null : { kind: 'mun', feature: m }));
                      }
                    }}
                  >
                    <circle
                      r={isPinnedMun || isHovMun ? r * 1.45 : r}
                      fill={pinFill}
                      stroke="#FFFFFF"
                      strokeWidth={1.3 / Math.sqrt(zoom)}
                    />
                    <circle
                      r={isPinnedMun || isHovMun ? r * 1.75 : r * 1.25}
                      fill="none"
                      stroke="#0F172A"
                      strokeWidth={0.65 / Math.sqrt(zoom)}
                    />
                  </g>
                );
              })}
            </g>
          )}
        </svg>

        {/* Compact Floating Zoom Overlay inside Bottom-Right Corner of Map */}
        <div
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            right: '14px',
            bottom: '14px',
            zIndex: 20,
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
            backgroundColor: 'rgba(255, 255, 255, 0.94)',
            border: '1px solid #CBD5E1',
            padding: '4px',
            boxShadow: '0 2px 10px rgba(15, 23, 42, 0.12)'
          }}
        >
          <button
            type="button"
            onClick={() => setZoom(z => Math.min(16, Number((z * 1.4).toFixed(2))))}
            style={{ width: '28px', height: '28px', border: 'none', backgroundColor: '#F8FAFC', fontWeight: 800, fontSize: '15px', cursor: 'pointer', color: '#0F172A' }}
            title="Zoom In"
          >+</button>
          <button
            type="button"
            onClick={() => setZoom(z => Math.max(1, Number((z / 1.4).toFixed(2))))}
            style={{ width: '28px', height: '28px', border: 'none', backgroundColor: '#F8FAFC', fontWeight: 800, fontSize: '15px', cursor: 'pointer', color: '#0F172A' }}
            title="Zoom Out"
          >−</button>
          {zoom > 1 && (
            <button
              type="button"
              onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}
              style={{ width: '28px', height: '24px', border: 'none', backgroundColor: '#0F172A', color: '#FFFFFF', fontFamily: 'var(--font-mono)', fontSize: '9px', fontWeight: 700, cursor: 'pointer' }}
              title="Reset Zoom (1×)"
            >1×</button>
          )}
        </div>

        {/* Bottom-Left Compact Color Legend */}
        <div
          style={{
            position: 'absolute',
            left: '12px',
            bottom: '12px',
            zIndex: 15,
            backgroundColor: 'rgba(255, 255, 255, 0.94)',
            border: '1px solid #CBD5E1',
            padding: '7px 10px',
            fontFamily: 'var(--font-mono)',
            fontSize: '10px',
            color: 'var(--ink-charcoal)',
            pointerEvents: 'none',
            maxWidth: '340px'
          }}
        >
          {LAYER_CONFIG[baseLayer].kind === 'political' || showMunicipal ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
              <span style={{ fontWeight: 700, color: '#0F172A' }}>{LAYER_CONFIG[baseLayer].short.toUpperCase()}:</span>
              <span><i style={{ display: 'inline-block', width: 9, height: 9, backgroundColor: '#F97316', marginRight: 4 }} />BJP</span>
              <span><i style={{ display: 'inline-block', width: 9, height: 9, backgroundColor: '#0284C7', marginRight: 4 }} />INC</span>
              <span><i style={{ display: 'inline-block', width: 9, height: 9, backgroundColor: '#10B981', marginRight: 4 }} />TMC/BJD</span>
              <span><i style={{ display: 'inline-block', width: 9, height: 9, backgroundColor: '#DC2626', marginRight: 4 }} />SP/Left</span>
              <span><i style={{ display: 'inline-block', width: 9, height: 9, backgroundColor: '#2563EB', marginRight: 4 }} />Regional</span>
            </div>
          ) : (
            <div>
              <strong>{LAYER_CONFIG[baseLayer].label.toUpperCase()}</strong> • Multi-hue Administrative Boundaries ({baseFeatures.length.toLocaleString()} units)
            </div>
          )}
          <div style={{ marginTop: '3px', color: 'var(--ink-pewter)', fontSize: '9.5px' }}>
            Scroll to zoom • Drag to pan • Hover for details • Click to pin card
          </div>
        </div>

        {/* FLOATING RECTANGULAR CALLOUT BOX WITH POINTER ARROW */}
        {activeCallout && calloutData && calloutPosition && (
          <div
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              position: 'absolute',
              left: `${calloutPosition.left}px`,
              top: `${calloutPosition.top}px`,
              width: '304px',
              zIndex: 40,
              backgroundColor: '#FFFFFF',
              border: '1.5px solid #0F172A',
              borderTop: `4px solid ${calloutData.accent || '#0F172A'}`,
              boxShadow: '0 10px 28px rgba(15, 23, 42, 0.22)',
              padding: '12px 14px',
              pointerEvents: isPinned ? 'auto' : 'none'
            }}
          >
            {/* Pointer Arrow pointing toward hovered/pinned coordinate */}
            <div
              style={{
                position: 'absolute',
                top: `${calloutPosition.arrowY - 7}px`,
                [calloutPosition.placeLeft ? 'right' : 'left']: '-8px',
                width: '14px',
                height: '14px',
                backgroundColor: '#FFFFFF',
                borderTop: calloutPosition.placeLeft ? '1.5px solid #0F172A' : 'none',
                borderRight: calloutPosition.placeLeft ? '1.5px solid #0F172A' : 'none',
                borderLeft: calloutPosition.placeLeft ? 'none' : '1.5px solid #0F172A',
                borderBottom: calloutPosition.placeLeft ? 'none' : '1.5px solid #0F172A',
                transform: 'rotate(45deg)'
              }}
            />

            {/* Header & Close (when pinned) */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px', marginBottom: '4px' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 700, color: '#475569', letterSpacing: '0.06em', lineHeight: 1.3 }}>
                {calloutData.kicker}
              </div>
              {isPinned && (
                <button
                  type="button"
                  onClick={() => setPinnedTarget(null)}
                  style={{
                    background: 'none',
                    border: '1px solid #CBD5E1',
                    color: '#0F172A',
                    fontSize: '11px',
                    fontWeight: 700,
                    lineHeight: 1,
                    padding: '2px 5px',
                    cursor: 'pointer'
                  }}
                  title="Close pinned card"
                >
                  ×
                </button>
              )}
            </div>

            <div style={{ fontFamily: 'var(--font-serif)', fontSize: '18px', fontWeight: 900, color: '#0F172A', lineHeight: 1.15, marginBottom: '3px' }}>
              {calloutData.title}
            </div>
            <div style={{ fontFamily: 'var(--font-editorial)', fontSize: '12px', color: '#475569', marginBottom: '9px' }}>
              {calloutData.subtitle}
            </div>

            {/* Politician / Officeholder & Party Strip */}
            <div style={{ backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', padding: '8px 10px', marginBottom: '9px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', fontWeight: 700, color: '#64748B', letterSpacing: '0.05em' }}>
                  {calloutData.personLabel}
                </div>
                <div style={{ fontFamily: 'var(--font-serif)', fontSize: '13.5px', fontWeight: 800, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {calloutData.personName}
                </div>
              </div>
              {calloutData.party && (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', flexShrink: 0, padding: '3px 7px', backgroundColor: '#FFFFFF', border: `1.5px solid ${calloutData.accent}`, fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 800, color: '#0F172A' }}>
                  {calloutData.flag ? (
                    <img src={calloutData.flag} alt="" style={{ width: '13px', height: '13px', objectFit: 'contain' }} />
                  ) : (
                    <span style={{ color: calloutData.accent }}>{getPartySymbol(calloutData.party)}</span>
                  )}
                  {calloutData.party}
                </div>
              )}
            </div>

            {/* Key Metrics Grid (Electors / Turnout / Margin / State) */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 10px', marginBottom: isPinned ? '10px' : '2px' }}>
              {calloutData.metrics.map(m => (
                <div key={m.label}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '8.5px', color: '#64748B', letterSpacing: '0.04em' }}>
                    {m.label}
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px', fontWeight: 700, color: '#0F172A' }}>
                    {m.value}
                  </div>
                </div>
              ))}
            </div>

            {isPinned ? (
              <button
                type="button"
                onClick={() => navigateClient(calloutData.ctaPath)}
                className="btn-primary"
                style={{ width: '100%', height: '32px', fontSize: '10.5px', marginTop: '4px' }}
              >
                {calloutData.ctaLabel}
              </button>
            ) : (
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#64748B', borderTop: '1px solid #E2E8F0', paddingTop: '5px', marginTop: '6px' }}>
                Click region to pin card &amp; open full record
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
