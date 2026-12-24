import express from 'express';
import fs from 'fs';
import path from 'path';
import { gunzipSync } from 'zlib';
import { fileURLToPath } from 'url';
import { db } from '../config/firebase.js';
import { collection, doc, getDoc, getDocs, setDoc, query, where } from 'firebase/firestore';
import { verifyAuthToken } from '../middleware/auth.js';
import { LEADERS_CACHE } from './leaders.js';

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
    constituencyNo: rec.cno || null,
    constituencyType: rec.ct || null,
    district: rec.dt || null,
    electors: rec.el || null,
    total_votes: rec.tv,
    margin: rec.m,
    turnout_percentage: rec.tp,
    nCand: rec.nc || cands.length || null,
    depositLost: rec.dl || null,
    notaVotes: rec.nota || 0,
    notaPct: rec.notaPct ?? null,
    uncontested: Boolean(rec.uncontested),
    winnerMeta: rec.wm || null,
    winner: cands[0]?.name || null,
    party: cands[0]?.party || null,
    votes: cands[0]?.votes || 0,
    candidates: cands,
    source: rec.el || rec.ct ? 'ECI_TCPD_ARCHIVE' : 'TCPD_ARCHIVE'
  };
}

const CONSTI_PULSE_MEM = new Map();
const CONSTI_VOTES_MEM = new Map();
const VALID_CONSTI_RATINGS = new Set(['satisfied', 'neutral', 'dissatisfied']);
const VALID_CONSTI_ISSUES = new Set(['roads', 'water', 'electricity', 'healthSchools', 'jobsSafety']);

function withTimeout(promise, ms = 1200) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), ms))
  ]);
}

function normalizeConstiPulse(raw) {
  const base = {
    satisfied: 0,
    neutral: 0,
    dissatisfied: 0,
    totalRatings: 0,
    approvalPct: 0,
    issues: { roads: 0, water: 0, electricity: 0, healthSchools: 0, jobsSafety: 0 }
  };
  if (!raw || typeof raw !== 'object') return base;
  const p = {
    satisfied: Number(raw.satisfied) || 0,
    neutral: Number(raw.neutral) || 0,
    dissatisfied: Number(raw.dissatisfied) || 0,
    issues: {
      roads: Number(raw.issues?.roads) || 0,
      water: Number(raw.issues?.water) || 0,
      electricity: Number(raw.issues?.electricity) || 0,
      healthSchools: Number(raw.issues?.healthSchools) || 0,
      jobsSafety: Number(raw.issues?.jobsSafety) || 0
    }
  };
  p.totalRatings = p.satisfied + p.neutral + p.dissatisfied;
  p.approvalPct = p.totalRatings > 0 ? Math.round((p.satisfied / p.totalRatings) * 100) : 0;
  return p;
}

function buildConstituencyContext(targetRec, archiveMap, stateCandidates, electionType) {
  const targetAlpha = normAlpha(targetRec.constituency || targetRec.c);
  const yearNum = Number(targetRec.year || targetRec.y);
  const allRecords = archiveMap ? Object.values(archiveMap) : [];

  // 1. Multi-year history for the same seat in this state
  const history = allRecords
    .filter(r => normAlpha(r.c) === targetAlpha && (!stateCandidates.length || stateCandidates.includes(r.ss) || normAlpha(r.s) === normAlpha(targetRec.state || targetRec.s)))
    .sort((a, b) => b.y - a.y)
    .map(r => {
      const top1 = r.cands?.[0];
      const top2 = r.cands?.[1];
      return {
        year: r.y,
        electionType,
        state: r.s,
        stateSlug: r.ss,
        constituencySlug: r.cs,
        winner: top1?.n || null,
        party: top1?.p || null,
        votes: top1?.v || 0,
        percentage: top1?.pct ?? null,
        runnerUp: top2?.n || null,
        runnerUpParty: top2?.p || null,
        margin: r.m || 0,
        turnout_percentage: r.tp ?? null,
        total_votes: r.tv || 0,
        cands: (r.cands || []).slice(0, 6).map(c => ({
          name: c.n,
          party: c.p,
          votes: c.v,
          pct: Number(c.pct) || 0
        }))
      };
    });

  // 2. State turnout benchmark & adjacent seats in the same state + year
  const sameStateYear = allRecords.filter(r =>
    r.y === yearNum &&
    (!stateCandidates.length || stateCandidates.includes(r.ss) || normAlpha(r.s) === normAlpha(targetRec.state || targetRec.s))
  );
  const validTurnouts = sameStateYear.map(r => Number(r.tp)).filter(v => Number.isFinite(v) && v > 0);
  const stateAvgTurnout = validTurnouts.length > 0
    ? parseFloat((validTurnouts.reduce((a, b) => a + b, 0) / validTurnouts.length).toFixed(2))
    : null;
  const seatTurnout = Number(targetRec.turnout_percentage);
  const turnoutVsState = (Number.isFinite(seatTurnout) && seatTurnout > 0 && stateAvgTurnout)
    ? parseFloat((seatTurnout - stateAvgTurnout).toFixed(2))
    : null;

  const adjacentSeats = sameStateYear
    .filter(r => normAlpha(r.c) !== targetAlpha)
    .sort((a, b) => (a.c || '').localeCompare(b.c || ''))
    .slice(0, 8)
    .map(r => ({
      constituency: r.c,
      constituencySlug: r.cs,
      stateSlug: r.ss,
      year: r.y,
      winner: r.cands?.[0]?.n || null,
      party: r.cands?.[0]?.p || null,
      margin: r.m || 0
    }));

  // 3. Cycle swing, flip status, NOTA anomaly & incumbency streak
  const currentIdx = history.findIndex(h => h.year === yearNum);
  const prevCycle = currentIdx !== -1 && history[currentIdx + 1] ? history[currentIdx + 1] : null;
  const currentParty = (targetRec.party || '').trim().toUpperCase();
  const prevParty = prevCycle?.party ? prevCycle.party.trim().toUpperCase() : null;
  const flipped = Boolean(prevParty && currentParty && prevParty !== currentParty);

  let incumbencyStreak = 0;
  if (currentIdx !== -1 && currentParty) {
    for (let i = currentIdx; i < history.length; i++) {
      if ((history[i].party || '').trim().toUpperCase() === currentParty) incumbencyStreak += 1;
      else break;
    }
  }

  const cands = Array.isArray(targetRec.candidates) ? targetRec.candidates : [];
  const winnerCand = cands[0];
  const runnerCand = cands[1];
  const notaCand = cands.find(c => String(c.party || c.name || '').toUpperCase() === 'NOTA');
  const notaVotes = notaCand?.votes || 0;
  const notaPct = notaCand?.percentage ?? null;
  const marginNum = Number(targetRec.margin) || 0;
  const totalVotesNum = Number(targetRec.total_votes) || 0;
  const notaExceededMargin = Boolean(notaVotes > 0 && marginNum > 0 && notaVotes > marginNum);
  const closeContest = Boolean(marginNum > 0 && ((totalVotesNum > 0 && (marginNum / totalVotesNum) < 0.02) || marginNum < 5000));

  const stateName = targetRec.state;
  const seatName = targetRec.constituency;
  const winnerLine = winnerCand
    ? `${winnerCand.name} (${winnerCand.party}) won the ${yearNum} ${electionType === 'ASSEMBLY' ? 'Assembly' : 'Lok Sabha'} election from ${seatName} (${stateName}) with ${Number(winnerCand.votes || 0).toLocaleString()} votes${winnerCand.percentage ? ` (${winnerCand.percentage}%)` : ''}${runnerCand ? `, defeating ${runnerCand.name} (${runnerCand.party}) by ${marginNum.toLocaleString()} votes` : ''}.`
    : `Official election return summary for ${seatName} (${stateName}) in ${yearNum}.`;

  const cycleLine = prevCycle
    ? (flipped
        ? ` The seat flipped from ${prevCycle.party} to ${winnerCand?.party || currentParty} compared to the ${prevCycle.year} cycle.`
        : ` ${winnerCand?.party || currentParty} retained the seat (${incumbencyStreak} consecutive cycle${incumbencyStreak > 1 ? 's' : ''}) after previously winning in ${prevCycle.year}.`)
    : '';

  const anomalyParts = [];
  if (turnoutVsState !== null) {
    anomalyParts.push(`Voter turnout stood at ${seatTurnout}% (${turnoutVsState >= 0 ? `+${turnoutVsState}%` : `${turnoutVsState}%`} vs the ${stateName} average of ${stateAvgTurnout}%).`);
  }
  if (notaExceededMargin) {
    anomalyParts.push(`Notably, NOTA polled ${notaVotes.toLocaleString()} votes — exceeding the victory margin of ${marginNum.toLocaleString()} votes.`);
  } else if (closeContest) {
    anomalyParts.push(`This was a tightly contested race decided by under ${marginNum < 5000 ? '5,000 votes' : '2% of valid votes polled'}.`);
  }

  // 4. Match sitting/cached Leader Profiles for direct internal links
  const stSlugNorm = normSlug(stateName);
  const winnerAlpha = normAlpha(winnerCand?.name || targetRec.winner);
  const matchedLeaders = (LEADERS_CACHE || [])
    .filter(l => {
      const lStateNorm = normSlug(l.state);
      const stateMatch = !stSlugNorm || lStateNorm === stSlugNorm || lStateNorm.includes(stSlugNorm);
      if (!stateMatch) return false;
      const constiMatch = normAlpha(l.constituency) === targetAlpha;
      const nameMatch = winnerAlpha && normAlpha(l.name) === winnerAlpha;
      return constiMatch || nameMatch;
    })
    .slice(0, 3)
    .map(l => ({
      id: l.id,
      name: l.name,
      party: l.party,
      type: l.type || l.repType,
      constituency: l.constituency,
      state: l.state,
      profilePhoto: l.profilePhoto || l.profilePhotoUrl || l.photoURL || null,
      approvalPct: l.pulse?.approvalPct || 0,
      totalRatings: l.pulse?.totalRatings || 0
    }));

  return {
    history,
    adjacentSeats,
    matchedLeaders,
    insights: {
      flipped,
      prevYear: prevCycle?.year || null,
      prevWinner: prevCycle?.winner || null,
      prevParty: prevCycle?.party || null,
      incumbencyStreak,
      closeContest,
      notaVotes,
      notaPct,
      notaExceededMargin,
      stateAvgTurnout,
      turnoutVsState,
      narrative: `${winnerLine}${cycleLine}${anomalyParts.length ? ' ' + anomalyParts.join(' ') : ''}`
    }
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
        if (!found) return null;
        const formatted = formatArchiveRecord(found, 'LOK_SABHA');
        const ctx = buildConstituencyContext(formatted, geMap, stateCandidates, 'LOK_SABHA');
        return { ...formatted, ...ctx };
      };
      const checkAE = () => {
        for (const sSlug of stateCandidates) {
          const aeMap = getAeStateArchive(sSlug);
          const found = findInArchiveMap(aeMap, stateCandidates, yearNum, constituency);
          if (found) {
            const formatted = formatArchiveRecord(found, 'ASSEMBLY');
            const ctx = buildConstituencyContext(formatted, aeMap, stateCandidates, 'ASSEMBLY');
            return { ...formatted, ...ctx };
          }
        }
        return null;
      };

      if (preferAssembly) {
        return checkAE() || checkGE();
      }
      return checkGE() || checkAE();
    };

    const seatKey = `${preferAssembly ? 'ae' : 'ls'}_${stateCandidates[0] || normSlug(state) || 'in'}_${normSlug(constituency)}`;

    const attachPulse = async (payload) => {
      let pulseData = normalizeConstiPulse(CONSTI_PULSE_MEM.get(seatKey));
      if (db && !CONSTI_PULSE_MEM.has(seatKey)) {
        try {
          const pSnap = await withTimeout(getDoc(doc(db, 'constituency_pulses', seatKey)), 1200);
          if (pSnap.exists()) {
            pulseData = normalizeConstiPulse(pSnap.data());
            CONSTI_PULSE_MEM.set(seatKey, pulseData);
          }
        } catch {}
      }
      return { ...payload, seatKey, pulse: pulseData };
    };

    const archiveResult = await lookupArchive();
    if (archiveResult) {
      return res.json(await attachPulse(archiveResult));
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
        try {
          const snap = await withTimeout(getDoc(doc(db, 'elections_constituencies', id)), 1200);
          if (snap.exists()) {
            const d = { id: snap.id, ...snap.data() };
            const ctxMap = d.electionType === 'ASSEMBLY' ? getAeStateArchive(sSlug) : getGeArchive();
            const ctx = buildConstituencyContext(d, ctxMap, stateCandidates, d.electionType || (preferAssembly ? 'ASSEMBLY' : 'LOK_SABHA'));
            return res.json(await attachPulse({ ...d, ...ctx }));
          }
        } catch {}
      }

      // Year query fallback in Firestore if ID naming differs
      try {
        const q = query(collection(db, 'elections_constituencies'), where('year', '==', yearNum));
        const snap = await withTimeout(getDocs(q), 1500);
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
          const ctxMap = matched.electionType === 'ASSEMBLY' ? getAeStateArchive(sSlug) : getGeArchive();
          const ctx = buildConstituencyContext(matched, ctxMap, stateCandidates, matched.electionType || (preferAssembly ? 'ASSEMBLY' : 'LOK_SABHA'));
          return res.json(await attachPulse({ ...matched, ...ctx }));
        }
      } catch {}
    }

    return res.status(404).json({ error: 'Constituency result not found' });
  } catch (err) {
    console.error('Constituency lookup error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/elections/constituency/pulse - Citizen mood & priority issue poll per constituency
router.post('/constituency/pulse', verifyAuthToken, async (req, res) => {
  try {
    const { seatKey, rating, issueKey, voterToken } = req.body || {};
    if (!seatKey || (!rating && !issueKey)) {
      return res.status(400).json({ error: 'seatKey and rating or issueKey are required.' });
    }
    if (rating && !VALID_CONSTI_RATINGS.has(rating)) {
      return res.status(400).json({ error: 'Invalid rating value.' });
    }
    if (issueKey && !VALID_CONSTI_ISSUES.has(issueKey)) {
      return res.status(400).json({ error: 'Invalid issueKey value.' });
    }

    const safeSeat = String(seatKey).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
    const rawVoter = req.user?.uid
      ? `u_${req.user.uid}`
      : (voterToken ? `g_${String(voterToken).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)}` : null);
    if (!rawVoter) {
      return res.status(400).json({ error: 'Missing voter session token.' });
    }

    let currentPulse = normalizeConstiPulse(CONSTI_PULSE_MEM.get(safeSeat));
    if (db && !CONSTI_PULSE_MEM.has(safeSeat)) {
      try {
        const snap = await withTimeout(getDoc(doc(db, 'constituency_pulses', safeSeat)), 1200);
        if (snap.exists()) currentPulse = normalizeConstiPulse(snap.data());
      } catch {}
    }

    const voteDocId = `${rawVoter}_${safeSeat}`;
    let prevVote = CONSTI_VOTES_MEM.get(voteDocId) || { rating: null, issues: [] };
    if (db && !CONSTI_VOTES_MEM.has(voteDocId)) {
      try {
        const vSnap = await withTimeout(getDoc(doc(db, 'constituency_pulse_votes', voteDocId)), 1200);
        if (vSnap.exists()) {
          const vd = vSnap.data();
          prevVote = { rating: vd.rating || null, issues: Array.isArray(vd.issues) ? vd.issues : [] };
        }
      } catch {}
    }

    const nextVote = {
      rating: prevVote.rating,
      issues: [...(prevVote.issues || [])],
      seatKey: safeSeat,
      verified: Boolean(req.user?.uid),
      updatedAt: Date.now()
    };

    if (rating && rating !== prevVote.rating) {
      if (prevVote.rating && VALID_CONSTI_RATINGS.has(prevVote.rating)) {
        currentPulse[prevVote.rating] = Math.max(0, currentPulse[prevVote.rating] - 1);
      }
      currentPulse[rating] += 1;
      nextVote.rating = rating;
    }

    if (issueKey) {
      if (nextVote.issues.includes(issueKey)) {
        nextVote.issues = nextVote.issues.filter(k => k !== issueKey);
        currentPulse.issues[issueKey] = Math.max(0, (currentPulse.issues[issueKey] || 0) - 1);
      } else {
        nextVote.issues.push(issueKey);
        currentPulse.issues[issueKey] = (currentPulse.issues[issueKey] || 0) + 1;
      }
    }

    const finalPulse = normalizeConstiPulse(currentPulse);
    CONSTI_PULSE_MEM.set(safeSeat, finalPulse);
    CONSTI_VOTES_MEM.set(voteDocId, nextVote);

    if (db) {
      try {
        await withTimeout(Promise.all([
          setDoc(doc(db, 'constituency_pulses', safeSeat), finalPulse, { merge: true }),
          setDoc(doc(db, 'constituency_pulse_votes', voteDocId), nextVote, { merge: true })
        ]), 1200);
      } catch {}
    }

    res.json({
      success: true,
      seatKey: safeSeat,
      pulse: finalPulse,
      userVote: { rating: nextVote.rating, issues: nextVote.issues }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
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

let atlasAeLatestCache = null;

// GET /api/elections/atlas-assembly-latest - Compact map lookup across all Assembly constituencies
router.get('/atlas-assembly-latest', (req, res) => {
  try {
    if (atlasAeLatestCache) {
      return res.json(atlasAeLatestCache);
    }

    const bySeat = {};
    const aeDir = path.join(ARCHIVE_DIR, 'ae_by_state');
    if (fs.existsSync(aeDir)) {
      const files = fs.readdirSync(aeDir).filter(f => f.endsWith('.json.gz'));
      for (const file of files) {
        try {
          const sSlug = file.replace(/\.json\.gz$/i, '');
          const aeMap = getAeStateArchive(sSlug);
          if (!aeMap) continue;
          for (const rec of Object.values(aeMap)) {
            const seatKey = `${normAlpha(rec.ss || rec.s)}::${normAlpha(rec.cs || rec.c)}`;
            const existing = bySeat[seatKey];
            const yearNum = Number(rec.y || 0);
            if (!existing || yearNum > existing.y) {
              const top = rec.cands?.[0];
              const tv = Number(rec.tv || 0);
              const tp = Number(rec.tp || 0);
              bySeat[seatKey] = {
                s: rec.s,
                ss: rec.ss,
                c: rec.c,
                cs: rec.cs,
                y: yearNum,
                w: top?.n || null,
                p: top?.p || null,
                m: Number(rec.m || 0),
                tv,
                tp: tp || null,
                el: tv > 0 && tp > 0 ? Math.round(tv / (tp / 100)) : null
              };
            }
          }
        } catch {}
      }
    }

    // Merge sitting MLAs from LEADERS_CACHE so latest officeholders/photos appear cleanly
    for (const l of LEADERS_CACHE || []) {
      const lType = String(l.type || l.repType || '').toUpperCase();
      if (lType !== 'MLA') continue;
      const stAlpha = normAlpha(l.state);
      const cAlpha = normAlpha(l.constituency);
      if (!stAlpha || !cAlpha) continue;
      const key = `${stAlpha}::${cAlpha}`;
      const existing = bySeat[key];
      const lYear = Number(l.electionYear || 0);
      if (!existing) {
        bySeat[key] = {
          s: l.state,
          ss: normSlug(l.state),
          c: l.constituency,
          cs: normSlug(l.constituency),
          y: lYear || null,
          w: l.name,
          p: l.party,
          d: l.district || null,
          ph: l.profilePhoto || null,
          lid: l.id || null
        };
      } else {
        existing.d = existing.d || l.district || null;
        existing.ph = existing.ph || l.profilePhoto || null;
        existing.lid = existing.lid || l.id || null;
        if (!existing.w || (lYear && lYear >= (existing.y || 0))) {
          existing.w = l.name;
          existing.p = l.party || existing.p;
          if (lYear) existing.y = lYear;
        }
      }
    }

    atlasAeLatestCache = bySeat;
    return res.json(bySeat);
  } catch (err) {
    console.error('Atlas Assembly lookup error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

export default router;
