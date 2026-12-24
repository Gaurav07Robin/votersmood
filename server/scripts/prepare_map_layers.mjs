import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MAPS_DIR = path.resolve(__dirname, '../../client/public/maps');
const MUN_PATH = path.resolve(__dirname, '../../client/src/data/municipal_elections_data.json');

// Fast iterative Douglas-Peucker simplification for [lon, lat] rings
function sqDist(p1, p2) {
  const dx = p1[0] - p2[0];
  const dy = p1[1] - p2[1];
  return dx * dx + dy * dy;
}

function sqSegDist(p, p1, p2) {
  let x = p1[0], y = p1[1];
  let dx = p2[0] - x, dy = p2[1] - y;
  if (dx !== 0 || dy !== 0) {
    const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) { x = p2[0]; y = p2[1]; }
    else if (t > 0) { x += dx * t; y += dy * t; }
  }
  dx = p[0] - x;
  dy = p[1] - y;
  return dx * dx + dy * dy;
}

function simplifyDP(points, sqTolerance) {
  const len = points.length;
  if (len <= 4) return points;
  const markers = new Uint8Array(len);
  markers[0] = 1;
  markers[len - 1] = 1;
  const stack = [0, len - 1];

  while (stack.length > 0) {
    const last = stack.pop();
    const first = stack.pop();
    let maxSqDist = 0;
    let index = -1;
    for (let i = first + 1; i < last; i++) {
      const sqd = sqSegDist(points[i], points[first], points[last]);
      if (sqd > maxSqDist) {
        index = i;
        maxSqDist = sqd;
      }
    }
    if (maxSqDist > sqTolerance && index !== -1) {
      markers[index] = 1;
      stack.push(first, index, index, last);
    }
  }

  const out = [];
  for (let i = 0; i < len; i++) {
    if (markers[i]) out.push([Number(points[i][0].toFixed(3)), Number(points[i][1].toFixed(3))]);
  }
  return out;
}

function simplifyRing(ring, tol) {
  if (!Array.isArray(ring) || ring.length < 4) return null;
  const sqTol = tol * tol;
  let simplified = simplifyDP(ring, sqTol);
  if (simplified.length < 4) {
    // fallback: keep 4 evenly spaced points so tiny islands/enclaves aren't lost
    const step = Math.max(1, Math.floor(ring.length / 4));
    simplified = [ring[0], ring[step], ring[Math.min(ring.length - 2, step * 2)], ring[0]]
      .map(p => [Number(p[0].toFixed(3)), Number(p[1].toFixed(3))]);
  }
  // Ensure closed ring
  const first = simplified[0];
  const last = simplified[simplified.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    simplified.push([...first]);
  }
  return simplified;
}

function simplifyGeometry(geom, tol) {
  if (!geom) return null;
  if (geom.type === 'Polygon') {
    const rings = geom.coordinates.map(r => simplifyRing(r, tol)).filter(Boolean);
    return rings.length ? { type: 'Polygon', coordinates: rings } : null;
  }
  if (geom.type === 'MultiPolygon') {
    const polys = geom.coordinates
      .map(poly => poly.map(r => simplifyRing(r, tol)).filter(Boolean))
      .filter(p => p.length > 0);
    return polys.length ? { type: 'MultiPolygon', coordinates: polys } : null;
  }
  return null;
}

function getCentroid(geom) {
  if (!geom) return null;
  let sumX = 0, sumY = 0, count = 0;
  const scanRing = (ring) => {
    for (const pt of ring) {
      if (Array.isArray(pt) && pt.length >= 2) {
        sumX += pt[0]; sumY += pt[1]; count++;
      }
    }
  };
  if (geom.type === 'Polygon') {
    scanRing(geom.coordinates[0] || []);
  } else if (geom.type === 'MultiPolygon') {
    // Pick largest polygon by point count
    let bestRing = [];
    for (const poly of geom.coordinates) {
      if (poly[0] && poly[0].length > bestRing.length) bestRing = poly[0];
    }
    scanRing(bestRing);
  }
  return count > 0 ? [Number((sumX / count).toFixed(3)), Number((sumY / count).toFixed(3))] : null;
}

function toTitleCase(s) {
  return String(s || '').toLowerCase().replace(/\b([a-z])/g, m => m.toUpperCase()).trim();
}

// 1. Simplify Vidhan Sabha (Assembly Constituencies)
console.log('Processing Assembly Constituencies...');
const acRaw = JSON.parse(fs.readFileSync(path.join(__dirname, 'tmp_ac.geojson'), 'utf8'));
const acFeatures = [];
for (const f of acRaw.features || []) {
  const geom = simplifyGeometry(f.geometry, 0.008);
  if (!geom) continue;
  const p = f.properties || {};
  acFeatures.push({
    type: 'Feature',
    properties: {
      ac: String(p.AC_NAME || '').trim(),
      acNo: p.AC_NO || null,
      dist: toTitleCase(p.DIST_NAME || ''),
      pc: toTitleCase(p.PC_NAME || ''),
      state: toTitleCase(p.ST_NAME || '')
    },
    geometry: geom
  });
}
const acOut = path.join(MAPS_DIR, 'india_assembly.geojson');
fs.writeFileSync(acOut, JSON.stringify({ type: 'FeatureCollection', features: acFeatures }));
console.log(`Saved india_assembly.geojson: ${acFeatures.length} features, ${(fs.statSync(acOut).size / 1024).toFixed(1)} KB`);

// 2. Simplify Sub-Districts (Sub-Divisions / Tehsils / Blocks)
console.log('Processing Sub-Districts...');
const subRaw = JSON.parse(fs.readFileSync(path.join(__dirname, 'tmp_subdist.geojson'), 'utf8'));
const subFeatures = [];
const subCentroidIndex = new Map();
for (const f of subRaw.features || []) {
  const geom = simplifyGeometry(f.geometry, 0.009);
  if (!geom) continue;
  const p = f.properties || {};
  const subName = String(p.sdtname || '').trim();
  const distName = String(p.dtname || '').trim();
  const stateName = toTitleCase(p.stname || '');
  const cen = getCentroid(geom);
  if (cen) {
    subCentroidIndex.set(`${subName.toLowerCase()}::${stateName.toLowerCase()}`, cen);
    if (!subCentroidIndex.has(`sub::${subName.toLowerCase()}`)) {
      subCentroidIndex.set(`sub::${subName.toLowerCase()}`, cen);
    }
    if (!subCentroidIndex.has(`dist::${distName.toLowerCase()}`)) {
      subCentroidIndex.set(`dist::${distName.toLowerCase()}`, cen);
    }
  }
  subFeatures.push({
    type: 'Feature',
    properties: {
      subdist: subName,
      dist: distName,
      state: stateName,
      code: p.sdtcode11 || p.Subdt_LGD || null
    },
    geometry: geom
  });
}
const subOut = path.join(MAPS_DIR, 'india_subdivisions.geojson');
fs.writeFileSync(subOut, JSON.stringify({ type: 'FeatureCollection', features: subFeatures }));
console.log(`Saved india_subdivisions.geojson: ${subFeatures.length} features, ${(fs.statSync(subOut).size / 1024).toFixed(1)} KB`);

// 3. Build district centroid index from existing india_districts.geojson + subdistricts for Municipal Points
const distRaw = JSON.parse(fs.readFileSync(path.join(MAPS_DIR, 'india_districts.geojson'), 'utf8'));
const distCentroidIndex = new Map();
for (const f of distRaw.features || []) {
  const cen = getCentroid(f.geometry);
  if (!cen) continue;
  const d = String(f.properties?.district || '').toLowerCase().trim();
  const s = String(f.properties?.state || '').toLowerCase().trim();
  distCentroidIndex.set(`${d}::${s}`, cen);
  distCentroidIndex.set(`d::${d}`, cen);
}

const EXACT_CITY_COORDS = {
  'delhi': [77.209, 28.614],
  'mcd': [77.209, 28.614],
  'ahmedabad': [72.571, 23.023],
  'amc': [72.571, 23.023],
  'mumbai': [72.878, 19.076],
  'bmc': [72.878, 19.076],
  'bengaluru': [77.595, 12.972],
  'bbmp': [77.595, 12.972],
  'sambhal': [78.571, 28.585],
  'kedarnath': [79.067, 30.735],
  'goshainganj': [82.384, 26.578],
  'bettiah': [84.502, 26.803],
  'darjeeling': [88.263, 27.041],
  'alibaug': [72.872, 18.641],
  'morbi': [70.837, 22.817],
  'beawar': [74.321, 26.101],
  'kolkata': [88.364, 22.573],
  'kmc': [88.364, 22.573],
  'guwahati': [91.736, 26.144]
};

const munRaw = JSON.parse(fs.readFileSync(MUN_PATH, 'utf8'));
const latestMun = new Map();
for (const m of munRaw) {
  const k = m.name.toLowerCase();
  if (!latestMun.has(k) || Number(m.year) > Number(latestMun.get(k).year)) {
    latestMun.set(k, m);
  }
}

const munPoints = [];
for (const m of latestMun.values()) {
  const cleanCity = m.name
    .replace(/\s*\(.*?\)/g, '')
    .replace(/municipal corporation|mahanagar palika|mahanagara palike|nagar palika|nagar parishad|nagar panchayat|greater|municipality|municipal council|parishad|\//gi, '')
    .trim()
    .toLowerCase();
  const stLower = String(m.state || '').toLowerCase().trim();
  const distLower = String(m.district || '').split('&')[0].trim().toLowerCase();

  let coords = null;
  for (const [k, v] of Object.entries(EXACT_CITY_COORDS)) {
    if (cleanCity.includes(k) || m.name.toLowerCase().includes(k)) {
      coords = v;
      break;
    }
  }
  if (!coords) {
    coords = subCentroidIndex.get(`${cleanCity}::${stLower}`)
      || subCentroidIndex.get(`sub::${cleanCity}`)
      || distCentroidIndex.get(`${distLower}::${stLower}`)
      || distCentroidIndex.get(`d::${distLower}`)
      || subCentroidIndex.get(`dist::${distLower}`);
  }
  if (!coords) {
    for (const [k, v] of distCentroidIndex.entries()) {
      if (k.startsWith('d::') && (k.includes(distLower) || k.includes(cleanCity))) {
        coords = v;
        break;
      }
    }
  }
  munPoints.push({
    ...m,
    coords: coords || null
  });
}

const matchedCount = munPoints.filter(p => p.coords).length;
console.log(`Matched municipal coordinates: ${matchedCount}/${munPoints.length}`);
munPoints.filter(p => !p.coords).forEach(p => console.log('  Unmatched ULB:', p.name, p.district, p.state));
fs.writeFileSync(path.join(MAPS_DIR, 'india_municipal_points.json'), JSON.stringify(munPoints));
