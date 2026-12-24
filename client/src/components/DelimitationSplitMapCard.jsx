import React, { useEffect, useState, useRef } from 'react';

const norm = (s) => String(s || '').replace(/\s*\((sc|st|gen|bl)\)\s*/gi, '').replace(/[^a-z0-9]/gi, '').toLowerCase();

function buildSvgData(features, W, H, padRatio = 0.06) {
  let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
  const scan = (pts) => {
    for (const [lon, lat] of pts || []) {
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
  };
  features.forEach(f => {
    const g = f.geometry;
    if (g?.type === 'Polygon') g.coordinates.forEach(scan);
    if (g?.type === 'MultiPolygon') g.coordinates.forEach(poly => poly.forEach(scan));
  });
  const pLon = (maxLon - minLon) * padRatio || 0.2;
  const pLat = (maxLat - minLat) * padRatio || 0.2;
  minLon -= pLon; maxLon += pLon;
  minLat -= pLat; maxLat += pLat;
  const scale = Math.min(W / (maxLon - minLon), H / (maxLat - minLat));
  const offX = (W - (maxLon - minLon) * scale) / 2;
  const offY = (H - (maxLat - minLat) * scale) / 2;
  const proj = ([lon, lat]) => [
    Number((offX + (lon - minLon) * scale).toFixed(1)),
    Number((offY + (maxLat - lat) * scale).toFixed(1))
  ];
  const ringPath = (pts) => pts.map((p, i) => {
    const [x, y] = proj(p);
    return `${i === 0 ? 'M' : 'L'}${x},${y}`;
  }).join('') + 'Z';
  const geomPath = (g) => {
    if (g?.type === 'Polygon') return g.coordinates.map(ringPath).join(' ');
    if (g?.type === 'MultiPolygon') return g.coordinates.map(poly => poly.map(ringPath).join(' ')).join(' ');
    return '';
  };
  return features.map((f, idx) => ({
    id: idx,
    pc: f.properties?.pc || '',
    state: f.properties?.state || '',
    pcNorm: norm(f.properties?.pc),
    stNorm: norm(f.properties?.state),
    d: geomPath(f.geometry)
  }));
}

export default function DelimitationSplitMapCard({
  mode = 'post', // 'pre' | 'post'
  stateName = 'Maharashtra',
  seats = ['Thane', 'Kalyan', 'Bhiwandi']
}) {
  const [view, setView] = useState('state'); // 'state' | 'india'
  const [statePolys, setStatePolys] = useState([]);
  const [indiaStates, setIndiaStates] = useState([]);
  const [seatOnIndia, setSeatOnIndia] = useState([]);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const mapBoxRef = useRef(null);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [view]);

  useEffect(() => {
    const el = mapBoxRef.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const factor = e.deltaY < 0 ? 1.25 : 0.8;
      setZoom(z => Math.min(10, Math.max(1, Number((z * factor).toFixed(2)))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const targetSet = new Set(seats.map(norm));
  const stNorm = norm(stateName);
  const W = 276, H = 220;
  const vbW = W / zoom;
  const vbH = H / zoom;
  const vbX = Math.max(-40, Math.min(W - vbW + 40, (W - vbW) / 2 + pan.x));
  const vbY = Math.max(-40, Math.min(H - vbH + 40, (H - vbH) / 2 + pan.y));

  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    dragRef.current = { active: true, startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y };
  };
  const onPointerMove = (e) => {
    if (!dragRef.current.active) return;
    e.stopPropagation();
    const rect = mapBoxRef.current?.getBoundingClientRect();
    if (!rect || !rect.width) return;
    const scale = Math.max(vbW / rect.width, vbH / rect.height);
    setPan({
      x: dragRef.current.origX - (e.clientX - dragRef.current.startX) * scale,
      y: dragRef.current.origY - (e.clientY - dragRef.current.startY) * scale
    });
  };
  const onPointerUp = () => {
    dragRef.current.active = false;
  };

  useEffect(() => {
    let active = true;
    fetch('/maps/india_ls_pcs.geojson')
      .then(r => r.json())
      .then(geo => {
        if (!active) return;
        const all = geo.features || [];
        const mhFeatures = all.filter(f => norm(f.properties?.state) === stNorm);
        setStatePolys(buildSvgData(mhFeatures, W, H, 0.06));
        // Project target seats using full India bounds
        const indiaBoundsDummy = [
          { geometry: { type: 'Polygon', coordinates: [[[67.8, 6.5], [97.6, 37.2]]] } },
          ...all.filter(f => norm(f.properties?.state) === stNorm && targetSet.has(norm(f.properties?.pc)))
        ];
        const projected = buildSvgData(indiaBoundsDummy, W, H, 0.03).slice(1);
        setSeatOnIndia(projected);
      })
      .catch(() => {});

    fetch('/maps/india_states.geojson')
      .then(r => r.json())
      .then(geo => {
        if (!active) return;
        const all = geo.features || [];
        setIndiaStates(buildSvgData(all, W, H, 0.03));
      })
      .catch(() => {});

    return () => { active = false; };
  }, [stateName, seats.join(',')]);

  const isPre = mode === 'pre';
  const postColor = (pcNorm) => {
    if (pcNorm === 'kalyan') return '#0F766E';
    if (pcNorm === 'thane') return '#3B82F6';
    if (pcNorm === 'bhiwandi') return '#F97316';
    return '#E2E8F0';
  };

  return (
    <div
      style={{
        flex: '0 0 305px',
        scrollSnapAlign: 'start',
        border: isPre ? '1.5px solid #F59E0B' : '1.5px solid #0F766E',
        borderTop: isPre ? '3px dashed #D97706' : '3px solid #0F766E',
        backgroundColor: isPre ? '#FFFDF7' : '#FFFFFF',
        padding: '12px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: '8px'
      }}
    >
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '9px',
              fontWeight: 800,
              padding: '2px 6px',
              backgroundColor: isPre ? '#D97706' : '#0F766E',
              color: '#FFFFFF',
              letterSpacing: '0.06em'
            }}
          >
            {isPre ? 'PRE-2008 MAP' : 'POST-2008 MAP'}
          </span>

          {/* Toggle Maharashtra / India */}
          <div style={{ display: 'inline-flex', border: '1px solid #CBD5E1' }}>
            <button
              type="button"
              onClick={() => setView('state')}
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '8.5px',
                fontWeight: 800,
                padding: '2px 6px',
                border: 'none',
                cursor: 'pointer',
                backgroundColor: view === 'state' ? '#0F172A' : '#FFFFFF',
                color: view === 'state' ? '#FFFFFF' : '#475569'
              }}
            >
              {stateName.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={() => setView('india')}
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '8.5px',
                fontWeight: 800,
                padding: '2px 6px',
                border: 'none',
                cursor: 'pointer',
                backgroundColor: view === 'india' ? '#0F172A' : '#FFFFFF',
                color: view === 'india' ? '#FFFFFF' : '#475569'
              }}
            >
              INDIA
            </button>
          </div>
        </div>

        <div style={{ fontFamily: 'var(--font-serif)', fontSize: '14px', fontWeight: 900, color: '#0F172A', marginBottom: '6px' }}>
          {isPre ? 'Combined Thane PC Footprint' : 'Split: Kalyan, Thane & Bhiwandi'}
        </div>

        <div
          ref={mapBoxRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerUp}
          style={{ position: 'relative', backgroundColor: '#F1F5F9', border: '1px solid #CBD5E1', padding: '4px', overflow: 'hidden', cursor: 'grab', userSelect: 'none' }}
        >
          <svg viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
            {view === 'state' ? (
              statePolys.map(p => {
                const isTarget = targetSet.has(p.pcNorm);
                const fill = isTarget ? (isPre ? '#F59E0B' : postColor(p.pcNorm)) : '#CBD5E1';
                return (
                  <path
                    key={`st-${p.id}`}
                    d={p.d}
                    fill={fill}
                    stroke={isTarget ? (isPre ? '#F59E0B' : '#FFFFFF') : '#FFFFFF'}
                    strokeWidth={(isTarget ? (isPre ? 0.5 : 1.1) : 0.45) / zoom}
                  >
                    <title>{p.pc}</title>
                  </path>
                );
              })
            ) : (
              <>
                {indiaStates.map(st => {
                  const isMh = norm(st.state) === stNorm || norm(st.pc) === stNorm;
                  return (
                    <path
                      key={`in-${st.id}`}
                      d={st.d}
                      fill={isMh ? '#FED7AA' : '#CBD5E1'}
                      stroke="#FFFFFF"
                      strokeWidth={(isMh ? 0.8 : 0.4) / zoom}
                    />
                  );
                })}
                {seatOnIndia.map(p => (
                  <path
                    key={`ins-${p.id}`}
                    d={p.d}
                    fill={isPre ? '#D97706' : postColor(p.pcNorm)}
                    stroke={isPre ? '#D97706' : '#FFFFFF'}
                    strokeWidth={(isPre ? 0.4 : 0.7) / zoom}
                  />
                ))}
              </>
            )}
          </svg>

          {/* Compact Zoom Controls Inside Map Corner */}
          <div
            onPointerDown={(e) => e.stopPropagation()}
            style={{ position: 'absolute', right: '6px', bottom: '6px', display: 'flex', flexDirection: 'column', gap: '2px', backgroundColor: 'rgba(255,255,255,0.92)', border: '1px solid #CBD5E1', padding: '2px' }}
          >
            <button
              type="button"
              onClick={() => setZoom(z => Math.min(10, Number((z * 1.4).toFixed(2))))}
              style={{ width: '20px', height: '20px', border: 'none', backgroundColor: '#F8FAFC', fontWeight: 800, fontSize: '12px', cursor: 'pointer', color: '#0F172A', padding: 0, lineHeight: 1 }}
              title="Zoom In"
            >+</button>
            <button
              type="button"
              onClick={() => setZoom(z => Math.max(1, Number((z / 1.4).toFixed(2))))}
              style={{ width: '20px', height: '20px', border: 'none', backgroundColor: '#F8FAFC', fontWeight: 800, fontSize: '12px', cursor: 'pointer', color: '#0F172A', padding: 0, lineHeight: 1 }}
              title="Zoom Out"
            >−</button>
            {zoom > 1 && (
              <button
                type="button"
                onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}
                style={{ width: '20px', height: '18px', border: 'none', backgroundColor: '#0F172A', color: '#FFFFFF', fontFamily: 'var(--font-mono)', fontSize: '7.5px', fontWeight: 700, cursor: 'pointer', padding: 0, lineHeight: 1 }}
                title="Reset Zoom"
              >1×</button>
            )}
          </div>
        </div>

        {/* Legend */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '6px', fontFamily: 'var(--font-mono)', fontSize: '9px', fontWeight: 700, color: '#0F172A' }}>
          {isPre ? (
            <span><i style={{ display: 'inline-block', width: 8, height: 8, backgroundColor: '#F59E0B', marginRight: 4 }} />Thane PC (1 Combined Seat)</span>
          ) : (
            <>
              <span><i style={{ display: 'inline-block', width: 8, height: 8, backgroundColor: '#0F766E', marginRight: 3 }} />Kalyan</span>
              <span><i style={{ display: 'inline-block', width: 8, height: 8, backgroundColor: '#3B82F6', marginRight: 3 }} />Thane</span>
              <span><i style={{ display: 'inline-block', width: 8, height: 8, backgroundColor: '#F97316', marginRight: 3 }} />Bhiwandi</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
