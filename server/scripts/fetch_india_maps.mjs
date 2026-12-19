import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MAPS_DIR = path.join(__dirname, '../../client/public/maps');

const SOURCES = {
  states: 'https://raw.githubusercontent.com/geohacker/india/master/state/india_state.geojson',
  lsPcs: 'https://raw.githubusercontent.com/datameet/maps/master/parliamentary-constituencies/india_pc_2019_simplified.geojson',
  districts: 'https://raw.githubusercontent.com/geohacker/india/master/district/india_district.geojson'
};

// Perpendicular distance squared from point p to segment a-b
function sqSegDist(p, a, b) {
  let x = a[0], y = a[1];
  let dx = b[0] - x, dy = b[1] - y;
  if (dx !== 0 || dy !== 0) {
    const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) { x = b[0]; y = b[1]; }
    else if (t > 0) { x += dx * t; y += dy * t; }
  }
  dx = p[0] - x;
  dy = p[1] - y;
  return dx * dx + dy * dy;
}

function simplifyRing(pts, sqTol, decimals = 3) {
  if (!Array.isArray(pts) || pts.length <= 4) {
    return (pts || []).map(p => [Number(p[0].toFixed(decimals)), Number(p[1].toFixed(decimals))]);
  }
  const len = pts.length;
  const markers = new Uint8Array(len);
  markers[0] = 1;
  markers[len - 1] = 1;
  const stack = [[0, len - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop();
    let maxSqDist = 0;
    let index = -1;
    for (let i = first + 1; i < last; i++) {
      const sqDist = sqSegDist(pts[i], pts[first], pts[last]);
      if (sqDist > maxSqDist) {
        index = i;
        maxSqDist = sqDist;
      }
    }
    if (maxSqDist > sqTol && index !== -1) {
      markers[index] = 1;
      if (index - first > 1) stack.push([first, index]);
      if (last - index > 1) stack.push([index, last]);
    }
  }
  const out = [];
  const factor = 10 ** decimals;
  for (let i = 0; i < len; i++) {
    if (markers[i]) {
      const rx = Math.round(pts[i][0] * factor) / factor;
      const ry = Math.round(pts[i][1] * factor) / factor;
      const prev = out[out.length - 1];
      if (!prev || prev[0] !== rx || prev[1] !== ry) {
        out.push([rx, ry]);
      }
    }
  }
  if (out.length < 4) {
    // Keep minimal triangle closed if tiny island/enclave
    return pts.slice(0, 4).map(p => [Math.round(p[0] * factor) / factor, Math.round(p[1] * factor) / factor]);
  }
  return out;
}

function simplifyGeometry(geom, tol, decimals) {
  if (!geom) return geom;
  const sqTol = tol * tol;
  if (geom.type === 'Polygon') {
    return {
      type: 'Polygon',
      coordinates: geom.coordinates.map(ring => simplifyRing(ring, sqTol, decimals))
    };
  }
  if (geom.type === 'MultiPolygon') {
    return {
      type: 'MultiPolygon',
      coordinates: geom.coordinates
        .map(poly => poly.map(ring => simplifyRing(ring, sqTol, decimals)))
        .filter(poly => poly[0] && poly[0].length >= 4)
    };
  }
  return geom;
}

async function processLayer(name, url, outName, tol, decimals, pickProps) {
  console.log(`⬇️ Fetching ${name} from ${url}...`);
  const res = await fetch(url, { signal: AbortSignal.timeout(45000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const geo = await res.json();
  const features = (geo.features || []).map((f, idx) => ({
    type: 'Feature',
    id: idx,
    properties: pickProps(f.properties || {}),
    geometry: simplifyGeometry(f.geometry, tol, decimals)
  })).filter(f => f.geometry && (f.geometry.coordinates || []).length > 0);

  const outObj = { type: 'FeatureCollection', features };
  const outPath = path.join(MAPS_DIR, outName);
  fs.writeFileSync(outPath, JSON.stringify(outObj), 'utf8');
  const sizeKb = (fs.statSync(outPath).size / 1024).toFixed(1);
  console.log(`✅ Saved ${outName}: ${features.length} features (${sizeKb} KB). Sample props:`, JSON.stringify(features[0]?.properties));
}

async function run() {
  fs.mkdirSync(MAPS_DIR, { recursive: true });

  await processLayer(
    'India States',
    SOURCES.states,
    'india_states.geojson',
    0.025,
    3,
    (p) => ({
      name: p.NAME_1 || p.ST_NM || p.st_nm || p.state || p.name || '',
      code: p.HASC_1 || p.ID_1 || ''
    })
  );

  await processLayer(
    'Lok Sabha PCs',
    SOURCES.lsPcs,
    'india_ls_pcs.geojson',
    0.015,
    3,
    (p) => ({
      pc: p.pc_name || p.PC_NAME || p.pc || '',
      state: p.st_name || p.ST_NAME || p.state || '',
      pcNo: p.pc_no || p.PC_NO || ''
    })
  );

  await processLayer(
    'India Districts',
    SOURCES.districts,
    'india_districts.geojson',
    0.022,
    2,
    (p) => ({
      district: p.NAME_2 || p.DISTRICT || p.dtname || p.district || '',
      state: p.NAME_1 || p.ST_NM || p.stname || p.state || ''
    })
  );

  console.log('🗺️ All India geographic layers prepared successfully.');
}

run().catch((err) => {
  console.error('❌ Map fetch failed:', err);
  process.exit(1);
});
