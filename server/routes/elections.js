import express from 'express';
import fs from 'fs';
import path from 'path';
import { gunzipSync } from 'zlib';
import { fileURLToPath } from 'url';
import { db } from '../config/firebase.js';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// Helper to safely load JSON
function loadData(relativePath) {
  try {
    const fullPath = path.resolve(__dirname, relativePath);
    if (fs.existsSync(fullPath)) {
      return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    }
  } catch (err) {
    console.error(`Failed to load ${relativePath}:`, err.message);
  }
  return [];
}

const lokSabhaData = loadData('../../client/src/data/lok_sabha_metadata.json');
const stateElectionsData = loadData('../../client/src/data/state_elections_metadata.json');
const municipalData = loadData('../../client/src/data/municipal_elections_data.json');

// Cached in-memory constituency archives (zero Firestore reads for 64,800+ historical & recent seats)
const ARCHIVE_DIR = path.join(__dirname, '../data/constituencies_archive');
let geCache = null;
const aeStateCache = new Map();

const normSlug = (text) => String(text || '')
  .replace(/_/g, ' ')
  .replace(/&/g, 'and')
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '');

const normAlpha = (text) => String(text || '')
  .replace(/\s*\((sc|st|gen|bl)\)\s*/gi, '')
  .replace(/&/g, 'and')
  .toLowerCase()
  .replace(/[^a-z0-9]/g, '');

const STATE_ALIAS_CANDIDATES = {
  'tamil-nadu': ['tamil-nadu', 'madras'],
  'karnataka': ['karnataka', 'mysore'],
  'goa': ['goa', 'goa-daman-and-diu'],
  'odisha': ['odisha', 'orissa'],
  'puducherry': ['puducherry', 'pondicherry'],
  'uttarakhand': ['uttarakhand', 'uttaranchal'],
  'jammu-kashmir': ['jammu-and-kashmir'],
  'jammu-and-kashmir': ['jammu-and-kashmir'],
  'delhi': ['delhi', 'nct-of-delhi'],
  'nct-of-delhi': ['delhi', 'nct-of-delhi'],
  'andaman-nicobar-islands': ['andaman-and-nicobar-islands'],
  'dadra-nagar-haveli': ['dadra-and-nagar-haveli']
};

function getStateCandidates(stateParam) {
  const s = normSlug(stateParam);
  return STATE_ALIAS_CANDIDATES[s] || [s];
}

function getGeArchive() {
  if (geCache) return geCache;
  const gePath = path.join(ARCHIVE_DIR, 'ge_constituencies.json.gz');
  if (fs.existsSync(gePath)) {
    geCache = JSON.parse(gunzipSync(fs.readFileSync(gePath)).toString('utf8'));
    return geCache;
  }
  return {};
}

function getAeStateArchive(stateSlug) {
  if (aeStateCache.has(stateSlug)) return aeStateCache.get(stateSlug);
  const p = path.join(ARCHIVE_DIR, 'ae_by_state', `${stateSlug}.json.gz`);
  if (fs.existsSync(p)) {
    const parsed = JSON.parse(gunzipSync(fs.readFileSync(p)).toString('utf8'));
    aeStateCache.set(stateSlug, parsed);
    return parsed;
  }
  return null;
}

function formatArchiveRecord(rec, electionType) {
  const cands = (rec.cands || []).map((c, idx) => ({
    position: c.pos || idx + 1,
    name: c.n,
    party: c.p,
    votes: c.v,
    percentage: c.pct
  }));
  return {
    state: rec.s,
    stateSlug: rec.ss,
    year: rec.y,
    electionType,
    constituency: rec.c,
    constituencySlug: rec.cs,
    total_votes: rec.tv,
    margin: rec.m,
    turnout_percentage: rec.tp,
    winner: cands[0]?.name || null,
    party: cands[0]?.party || null,
    votes: cands[0]?.votes || 0,
    candidates: cands,
    source: 'TCPD_ARCHIVE'
  };
}

function findInArchiveMap(map, stateCandidates, yearNum, constParam) {
  if (!map) return null;
  const cSlug = normSlug(constParam);
  const cAlpha = normAlpha(constParam);

  for (const sSlug of stateCandidates) {
    const exact = map[`${sSlug}_${yearNum}_${cSlug}`];
    if (exact) return exact;
  }

  for (const rec of Object.values(map)) {
    if (rec.y !== yearNum) continue;
    if (stateCandidates.length > 0 && stateCandidates[0] && !stateCandidates.includes(rec.ss)) {
      if (normAlpha(rec.s) !== normAlpha(stateCandidates[0])) continue;
    }
    if (rec.cs === cSlug || normAlpha(rec.c) === cAlpha) {
      return rec;
    }
  }
  return null;
}

// GET /api/elections or /api/election
router.get(['/', '/summary'], (req, res) => {
  res.json({
    status: 'online',
    category: 'Indian Elections Intelligence',
    totalLokSabhaElections: lokSabhaData.length,
    totalStateAssembliesTracked: stateElectionsData.length,
    totalMunicipalBodies: municipalData.length,
    latestGeneralElectionYear: 2024,
    tiers: [
      { id: 'LOK_SABHA', name: 'Lok Sabha (General Elections 1952–2024)', count: lokSabhaData.length },
      { id: 'ASSEMBLY', name: 'State Assembly (Vidhan Sabha 1952–2026)', count: stateElectionsData.length },
      { id: 'BY_ELECTION', name: 'By-Election Radar (Bypolls)', active: true },
      { id: 'MUNICIPAL', name: 'Municipal Elections (Mahanagar Palika & Nagar Palika)', count: municipalData.length }
    ]
  });
});

// GET /api/elections/lok-sabha
router.get('/lok-sabha', (req, res) => {
  const { year } = req.query;
  if (year) {
    const target = lokSabhaData.find(d => String(d.year) === String(year));
    if (!target) return res.status(404).json({ error: `Lok Sabha election data for ${year} not found` });
    return res.json(target);
  }
  res.json(lokSabhaData);
});

// GET /api/elections/state
router.get('/state', (req, res) => {
  const { state, year } = req.query;
  let results = stateElectionsData;
  if (state) {
    results = results.filter(d => (d.state || '').toLowerCase() === state.toLowerCase());
  }
  if (year) {
    results = results.filter(d => String(d.year) === String(year));
  }
  res.json(results);
});

// GET /api/elections/municipal
router.get('/municipal', (req, res) => {
  const { tier, state, district, year } = req.query;
  let results = municipalData;
  if (tier && tier !== 'ALL') {
    results = results.filter(d => d.type === tier);
  }
  if (state && state !== 'ALL') {
    results = results.filter(d => (d.state || '').toLowerCase() === state.toLowerCase());
  }
  if (district && district !== 'ALL') {
    results = results.filter(d => (d.district || '').toLowerCase().includes(district.toLowerCase()));
  }
  if (year && year !== 'ALL') {
    results = results.filter(d => String(d.year) === String(year));
  }
  res.json(results);
});

// GET /api/elections/constituency?type=ASSEMBLY|LOK_SABHA&state=...&year=...&constituency=...
router.get('/constituency', async (req, res) => {
  try {
    const { type, state, year, constituency, docId } = req.query;
    const yearNum = parseInt(year, 10);
    if (!yearNum || !constituency) {
      return res.status(400).json({ error: 'year and constituency parameters are required' });
    }

    const stateCandidates = state ? getStateCandidates(state) : [];
    const preferAssembly = String(type || '').toUpperCase() === 'ASSEMBLY';

    // Search order: preferred archive first, then fallback to the other archive (handles misrouted URLs like /elections/lok-sabha/2017/uttar-pradesh/agra-north)
    const lookupArchive = async () => {
      const checkGE = () => {
        const geMap = getGeArchive();
        const found = findInArchiveMap(geMap, stateCandidates, yearNum, constituency);
        return found ? formatArchiveRecord(found, 'LOK_SABHA') : null;
      };
      const checkAE = () => {
        for (const sSlug of stateCandidates) {
          const aeMap = getAeStateArchive(sSlug);
          const found = findInArchiveMap(aeMap, stateCandidates, yearNum, constituency);
          if (found) return formatArchiveRecord(found, 'ASSEMBLY');
        }
        return null;
      };

      if (preferAssembly) {
        return checkAE() || checkGE();
      }
      return checkGE() || checkAE();
    };

    const archiveResult = await lookupArchive();
    if (archiveResult) {
      return res.json(archiveResult);
    }

    // Fallback to Cloud Firestore (e.g., 2024 Lok Sabha or 2024-2026 Assembly seats)
    if (db) {
      const cSlug = normSlug(constituency);
      const sSlug = stateCandidates[0] || normSlug(state);
      const candidateIds = [
        docId,
        `LS_${yearNum}_${sSlug}_${cSlug}`,
        `${sSlug}_${yearNum}_${cSlug}`,
        `ASSEMBLY_${sSlug}_${yearNum}_${cSlug}`,
        `${sSlug.replace(/-/g, '_')}_${yearNum}_${cSlug.replace(/-/g, '')}`
      ].filter(Boolean);

      for (const id of candidateIds) {
        const snap = await getDoc(doc(db, 'elections_constituencies', id));
        if (snap.exists()) {
          const d = snap.data();
          return res.json({ id: snap.id, ...d });
        }
      }

      // Year query fallback in Firestore if ID naming differs
      const q = query(collection(db, 'elections_constituencies'), where('year', '==', yearNum));
      const snap = await getDocs(q);
      const targetAlpha = normAlpha(constituency);
      const stateAlpha = state ? normAlpha(state) : '';
      let matched = null;
      snap.forEach(docSnap => {
        if (matched) return;
        const d = docSnap.data();
        const dConstAlpha = normAlpha(d.constituency);
        const dStateAlpha = normAlpha(d.state);
        if (dConstAlpha === targetAlpha && (!stateAlpha || dStateAlpha === stateAlpha)) {
          matched = { id: docSnap.id, ...d };
        }
      });
      if (matched) {
        return res.json(matched);
      }
    }

    return res.status(404).json({ error: 'Constituency result not found' });
  } catch (err) {
    console.error('Constituency lookup error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/elections/constituencies?type=ASSEMBLY|LOK_SABHA&year=...&state=...
router.get('/constituencies', async (req, res) => {
  try {
    const { type, year, state } = req.query;
    const yearNum = parseInt(year, 10);
    if (!yearNum) return res.status(400).json({ error: 'year is required' });

    const isAE = String(type || '').toUpperCase() === 'ASSEMBLY';
    const items = [];

    if (!isAE) {
      const geMap = getGeArchive();
      const stateCandidates = state ? getStateCandidates(state) : null;
      for (const rec of Object.values(geMap)) {
        if (rec.y !== yearNum) continue;
        if (stateCandidates && !stateCandidates.includes(rec.ss)) continue;
        items.push(formatArchiveRecord(rec, 'LOK_SABHA'));
      }
    } else if (state) {
      const stateCandidates = getStateCandidates(state);
      for (const sSlug of stateCandidates) {
        const aeMap = getAeStateArchive(sSlug);
        if (!aeMap) continue;
        for (const rec of Object.values(aeMap)) {
          if (rec.y !== yearNum) continue;
          items.push(formatArchiveRecord(rec, 'ASSEMBLY'));
        }
        if (items.length > 0) break;
      }
    }

    items.sort((a, b) => (a.constituency || '').localeCompare(b.constituency || ''));
    return res.json(items);
  } catch (err) {
    console.error('Constituencies list error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

export default router;
