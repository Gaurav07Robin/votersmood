import React, { useEffect, useState } from 'react';
import { getVibrantPartyColor } from '../utils/party_utils';

const norm = (s) => String(s || '').replace(/\s*\((sc|st|gen|bl)\)\s*/gi, '').replace(/[^a-z0-9]/gi, '').toLowerCase();

function makeProjector(features, W, H, padRatio = 0.06) {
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
  if (!Number.isFinite(minLon)) {
    minLon = 67.8; maxLon = 97.6; minLat = 6.5; maxLat = 37.2;
  }
  const pLon = (maxLon - minLon) * padRatio || 0.2;
  const pLat = (maxLat - minLat) * padRatio || 0.2;
  minLon -= pLon; maxLon += pLon;
  minLat -= pLat; maxLat += pLat;
  const scale = Math.min(W / (maxLon - minLon), H / (maxLat - minLat));
  const offX = (W - (maxLon - minLon) * scale) / 2;
  const offY = (H - (maxLat - minLat) * scale) / 2;
  return ([lon, lat]) => [
    Number((offX + (lon - minLon) * scale).toFixed(1)),
    Number((offY + (maxLat - lat) * scale).toFixed(1))
  ];
}

const geomToPath = (geom, proj) => {
  if (!geom) return '';
  const ring = (pts) => pts.map((p, i) => {
    const [x, y] = proj(p);
    return `${i === 0 ? 'M' : 'L'}${x},${y}`;
  }).join('') + 'Z';
  if (geom.type === 'Polygon') return (geom.coordinates || []).map(ring).join(' ');
  if (geom.type === 'MultiPolygon') return (geom.coordinates || []).map(poly => (poly || []).map(ring).join(' ')).join(' ');
  return '';
};

const getCentroid = (geom, proj) => {
  let sx = 0, sy = 0, n = 0;
  const scan = (pts) => {
    for (const p of pts || []) {
      const [x, y] = proj(p);
      sx += x; sy += y; n++;
    }
  };
  if (geom?.type === 'Polygon') scan(geom.coordinates?.[0]);
  if (geom?.type === 'MultiPolygon') {
    let best = [];
    for (const poly of geom.coordinates || []) {
      if ((poly?.[0]?.length || 0) > best.length) best = poly[0];
    }
    scan(best);
  }
  return n > 0 ? [sx / n, sy / n] : null;
};

let cachedStatesGeo = null;
let cachedLsGeo = null;
let cachedAcGeo = null;

function fetchGeo(url, cacheKey) {
  if (cacheKey === 'states' && cachedStatesGeo) return Promise.resolve(cachedStatesGeo);
  if (cacheKey === 'ls' && cachedLsGeo) return Promise.resolve(cachedLsGeo);
  if (cacheKey === 'ac' && cachedAcGeo) return Promise.resolve(cachedAcGeo);
  return fetch(url).then(r => r.json()).then(d => {
    if (cacheKey === 'states') cachedStatesGeo = d;
    if (cacheKey === 'ls') cachedLsGeo = d;
    if (cacheKey === 'ac') cachedAcGeo = d;
    return d;
  });
}

export default function MiniIndiaLocator({
  stateName = '',
  constituencyName = '',
  stateSlug = '',
  isAssembly = false,
  accentParty = '',
  onNavigate
}) {
  const [mapPaths, setMapPaths] = useState([]);
  const [seat, setSeat] = useState(null);
  const accentColor = accentParty ? getVibrantPartyColor(accentParty) : '#DC2626';

  useEffect(() => {
    let active = true;
    const W = 216, H = 224;
    const stTarget = norm(stateName);
    const seatTarget = norm(constituencyName);

    if (isAssembly && stTarget) {
      fetchGeo('/maps/india_assembly.geojson', 'ac')
        .then(d => {
          if (!active) return;
          const all = d.features || [];
          const stFeats = all.filter(f => norm(f.properties?.state || f.properties?.ST_NAME) === stTarget);
          const proj = makeProjector(stFeats.length > 0 ? stFeats : all, W, H, 0.08);
          setMapPaths(stFeats.map((f, i) => ({
            id: i,
            highlight: false,
            d: geomToPath(f.geometry, proj)
          })));
          const found = stFeats.find(f => norm(f.properties?.ac || f.properties?.AC_NAME || f.properties?.name) === seatTarget)
            || stFeats.find(f => norm(f.properties?.ac || f.properties?.AC_NAME || f.properties?.name).includes(seatTarget));
          if (found) {
            setSeat({
              d: geomToPath(found.geometry, proj),
              pt: getCentroid(found.geometry, proj)
            });
          } else {
            setSeat(null);
          }
        })
        .catch(() => {});
      return () => { active = false; };
    }

    const indiaBounds = [{ geometry: { type: 'Polygon', coordinates: [[[67.8, 6.5], [97.6, 37.2]]] } }];
    const proj = makeProjector(indiaBounds, W, H, 0.04);

    fetchGeo('/maps/india_states.geojson', 'states')
      .then(d => {
        if (!active) return;
        setMapPaths((d.features || []).map((f, i) => ({
          id: i,
          highlight: Boolean(stTarget && norm(f.properties?.name) === stTarget),
          d: geomToPath(f.geometry, proj)
        })));
      })
      .catch(() => {});

    if (constituencyName) {
      fetchGeo('/maps/india_ls_pcs.geojson', 'ls')
        .then(d => {
          if (!active) return;
          const found = (d.features || []).find(f => {
            const pc = norm(f.properties?.pc);
            const st = norm(f.properties?.state);
            return pc === seatTarget && (!stTarget || st === stTarget);
          }) || (d.features || []).find(f => norm(f.properties?.pc) === seatTarget);
          if (found) {
            setSeat({
              d: geomToPath(found.geometry, proj),
              pt: getCentroid(found.geometry, proj)
            });
          } else {
            setSeat(null);
          }
        })
        .catch(() => {});
    }

    return () => { active = false; };
  }, [constituencyName, stateName, isAssembly]);

  return (
    <div style={{ flex: '0 0 198px', border: '1px solid #CBD5E1', backgroundColor: '#F8FAFC', padding: '8px', textAlign: 'center' }}>
      <a
        href="/elections/map"
        onClick={(e) => { e.preventDefault(); onNavigate?.('/elections/map'); }}
        style={{ textDecoration: 'none', display: 'block' }}
        title={`View ${constituencyName} on Interactive India Map`}
      >
        <svg viewBox="0 0 216 224" style={{ width: '100%', height: 'auto', display: 'block', marginBottom: '6px' }} aria-label={`Map highlighting ${constituencyName}`}>
          {mapPaths.map(mp => (
            <path
              key={mp.id}
              d={mp.d}
              fill={mp.highlight ? '#FED7AA' : '#E2E8F0'}
              stroke={mp.highlight ? '#EA580C' : '#FFFFFF'}
              strokeWidth={isAssembly ? 0.35 : (mp.highlight ? 0.9 : 0.45)}
            />
          ))}
          {seat && (
            <>
              <path d={seat.d} fill={accentColor} stroke="#FFFFFF" strokeWidth="0.7" />
              {seat.pt && (
                <circle cx={seat.pt[0]} cy={seat.pt[1]} r="3.4" fill={accentColor} stroke="#FFFFFF" strokeWidth="1.2" />
              )}
            </>
          )}
        </svg>
      </a>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '8.5px', fontWeight: 700, color: accentColor, marginBottom: '5px' }}>
        ● {String(constituencyName || '').toUpperCase()} {isAssembly ? 'AC' : 'LS'}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px' }}>
        <a
          href={`/elections/state/${stateSlug}`}
          onClick={(e) => { e.preventDefault(); onNavigate?.(`/elections/state/${stateSlug}`); }}
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '8.5px',
            fontWeight: 800,
            color: '#0F172A',
            backgroundColor: '#FFFFFF',
            border: '1px solid #CBD5E1',
            padding: '4px 3px',
            textDecoration: 'none'
          }}
        >
          STATE →
        </a>
        <a
          href="/elections/map"
          onClick={(e) => { e.preventDefault(); onNavigate?.('/elections/map'); }}
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '8.5px',
            fontWeight: 800,
            color: '#FFFFFF',
            backgroundColor: '#0F766E',
            border: '1px solid #0F766E',
            padding: '4px 3px',
            textDecoration: 'none'
          }}
        >
          INDIA MAP →
        </a>
      </div>
    </div>
  );
}
