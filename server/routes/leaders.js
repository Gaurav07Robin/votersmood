import express from 'express';
import { db } from '../config/firebase.js';
import { collection, doc, setDoc, getDocs, getDoc, deleteDoc, updateDoc } from 'firebase/firestore';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { verifyAuthToken, requireAdmin } from '../middleware/auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// 100% DATABASE-DRIVEN: Empty initial cache, synced exclusively from Cloud Firestore DB
export let LEADERS_CACHE = [];

// Helper to atomically update open questions count on leader documents
export const incrementLeaderQuestionCounts = async (leaderId, delta = 1) => {
  if (!leaderId) return;

  const targetId = leaderId.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-');
  
  // Update in-memory cache
  const leader = LEADERS_CACHE.find(l => l.id === targetId || l.id === leaderId);
  if (leader) {
    leader.openQuestionsCount = Math.max(0, (leader.openQuestionsCount || 0) + delta);
    leader.pendingCount = Math.max(0, (leader.pendingCount || 0) + delta);
  }

  // Update Cloud Firestore DB
  if (db) {
    try {
      const leaderRef = doc(db, 'leaders', targetId);
      const snap = await getDoc(leaderRef);
      if (snap.exists()) {
        const curOpen = snap.data().openQuestionsCount || 0;
        const curPending = snap.data().pendingCount || 0;
        const updatedOpen = Math.max(0, curOpen + delta);
        const updatedPending = Math.max(0, curPending + delta);

        await setDoc(leaderRef, {
          openQuestionsCount: updatedOpen,
          pendingCount: updatedPending
        }, { merge: true });
        console.log(`🔥 Firestore DB: Updated openQuestionsCount for leader [${targetId}] to ${updatedOpen}`);
      }
    } catch (e) {
      console.warn('⚠️ Leader open questions count update warning:', e.message);
    }
  }
};

// Async Sync from Cloud Firestore DB
const syncLeadersFromDB = async () => {
  const cacheFilePath = path.join(__dirname, '../data/leaders_cache.json');
  
  // 1. Try loading from local JSON file
  if (fs.existsSync(cacheFilePath)) {
    try {
      const data = fs.readFileSync(cacheFilePath, 'utf-8');
      LEADERS_CACHE = JSON.parse(data);
      console.log(`📦 Local Cache: Loaded ${LEADERS_CACHE.length} leader profiles from leaders_cache.json (Saved Firestore Reads)`);
      return;
    } catch (e) {
      console.warn('⚠️ Local cache read error:', e.message);
    }
  }

  // 2. Fallback to Firestore if local cache doesn't exist
  if (db) {
    try {
      const snap = await getDocs(collection(db, 'leaders'));
      if (snap.docs.length > 0) {
        LEADERS_CACHE = snap.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() }));
        console.log(`🔥 Firestore DB: Synchronized ${LEADERS_CACHE.length} leader profiles from database`);
        
        // Save to local cache file for future restarts
        try {
          const dataDir = path.dirname(cacheFilePath);
          if (!fs.existsSync(dataDir)) {
            fs.mkdirSync(dataDir, { recursive: true });
          }
          fs.writeFileSync(cacheFilePath, JSON.stringify(LEADERS_CACHE, null, 2), 'utf-8');
          console.log(`📦 Local Cache: Saved leaders to leaders_cache.json`);
        } catch (fsErr) {
          console.warn('⚠️ Could not save leaders_cache.json:', fsErr.message);
        }
      }
    } catch (e) {
      console.warn('⚠️ Firestore leaders sync warning:', e.message);
    }
  }
};

// Initial sync from DB on server startup
syncLeadersFromDB();

// GET /api/leaders (Live Database Query, Ranking & Dynamic Filtering)
router.get('/', async (req, res) => {
  const { state, party, type, search, page, limit, sort } = req.query;
  
  if (db && LEADERS_CACHE.length === 0) {
    await syncLeadersFromDB();
  }

  let filtered = [...LEADERS_CACHE];

  if (state) {
    filtered = filtered.filter(l => l.state === state);
  }
  if (party) {
    filtered = filtered.filter(l => l.party === party);
  }
  if (type) {
    filtered = filtered.filter(l => l.type === type || l.repType === type);
  }
  if (search) {
    const q = search.toLowerCase().trim();
    filtered = filtered.filter(l => 
      (l.name && l.name.toLowerCase().includes(q)) || 
      (l.constituency && l.constituency.toLowerCase().includes(q)) || 
      (l.state && l.state.toLowerCase().includes(q)) ||
      (l.party && l.party.toLowerCase().includes(q)) ||
      (l.portfolio && l.portfolio.toLowerCase().includes(q)) ||
      (l.portfolios && Array.isArray(l.portfolios) && l.portfolios.some(p => p.toLowerCase().includes(q)))
    );
  }

  // Sort logic - Rank by openQuestionsCount descending
  if (sort === 'openQuestions' || !sort) {
    filtered.sort((a, b) => (b.openQuestionsCount || 0) - (a.openQuestionsCount || 0));
  } else if (sort === 'supported') {
    filtered.sort((a, b) => (b.agreeCount || 0) - (a.agreeCount || 0));
  } else if (sort === 'pulseVotes' || sort === 'approval') {
    filtered.sort((a, b) => {
      const aTotal = a.pulse?.totalRatings || 0;
      const bTotal = b.pulse?.totalRatings || 0;
      if (sort === 'approval' && (aTotal >= 1 || bTotal >= 1)) {
        return (b.pulse?.approvalPct || 0) - (a.pulse?.approvalPct || 0) || bTotal - aTotal;
      }
      return bTotal - aTotal || (b.openQuestionsCount || 0) - (a.openQuestionsCount || 0);
    });
  }

  const total = filtered.length;
  const pageNum = parseInt(page, 10) || 1;
  const limitNum = parseInt(limit, 10) || (sort === 'openQuestions' ? 5 : 6);

  const startIndex = (pageNum - 1) * limitNum;
  const endIndex = startIndex + limitNum;
  const paginatedLeaders = filtered.slice(startIndex, endIndex);
  const hasMore = endIndex < total;

      return res.json({
      leaders: paginatedLeaders,
      total,
      hasMore,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum)
    });
  });

const DEFAULT_PULSE = () => ({
  satisfied: 0,
  neutral: 0,
  dissatisfied: 0,
  backYes: 0,
  backNo: 0,
  backUndecided: 0,
  totalRatings: 0,
  totalBackingVotes: 0,
  approvalPct: 0,
  issues: {
    roads: 0,
    water: 0,
    electricity: 0,
    healthSchools: 0,
    jobsSafety: 0
  }
});

const VALID_RATINGS = new Set(['satisfied', 'neutral', 'dissatisfied']);
const VALID_BACK = new Set(['yes', 'no', 'undecided']);
const VALID_ISSUES = new Set(['roads', 'water', 'electricity', 'healthSchools', 'jobsSafety']);
const PULSE_VOTES_MEM = new Map();

function withTimeout(promise, ms = 1200) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), ms))
  ]);
}

function normalizePulse(raw) {
  const base = DEFAULT_PULSE();
  if (!raw || typeof raw !== 'object') return base;
  const p = {
    ...base,
    satisfied: Number(raw.satisfied) || 0,
    neutral: Number(raw.neutral) || 0,
    dissatisfied: Number(raw.dissatisfied) || 0,
    backYes: Number(raw.backYes) || 0,
    backNo: Number(raw.backNo) || 0,
    backUndecided: Number(raw.backUndecided) || 0,
    issues: {
      roads: Number(raw.issues?.roads) || 0,
      water: Number(raw.issues?.water) || 0,
      electricity: Number(raw.issues?.electricity) || 0,
      healthSchools: Number(raw.issues?.healthSchools) || 0,
      jobsSafety: Number(raw.issues?.jobsSafety) || 0
    }
  };
  p.totalRatings = p.satisfied + p.neutral + p.dissatisfied;
  p.totalBackingVotes = p.backYes + p.backNo + p.backUndecided;
  p.approvalPct = p.totalRatings > 0 ? Math.round((p.satisfied / p.totalRatings) * 100) : 0;
  return p;
}

// GET /api/leaders/pulse/leaderboard - Most rated & highest-approval leaders
router.get('/pulse/leaderboard', async (req, res) => {
  if (db && LEADERS_CACHE.length === 0) {
    await syncLeadersFromDB();
  }
  const limitNum = Math.min(20, Math.max(1, parseInt(req.query.limit, 10) || 6));
  const rated = LEADERS_CACHE
    .filter(l => (l.pulse?.totalRatings || 0) > 0 || (l.pulse?.totalBackingVotes || 0) > 0)
    .map(l => ({ ...l, pulse: normalizePulse(l.pulse) }))
    .sort((a, b) => (b.pulse.totalRatings - a.pulse.totalRatings) || (b.pulse.approvalPct - a.pulse.approvalPct));

  // If cold start with 0 pulse votes yet, blend top active/open-question leaders so showcase isn't empty
  const fallback = rated.length >= limitNum
    ? rated.slice(0, limitNum)
    : [
        ...rated,
        ...LEADERS_CACHE
          .filter(l => !rated.some(r => r.id === l.id))
          .sort((a, b) => (b.openQuestionsCount || 0) - (a.openQuestionsCount || 0) || (a.profilePhoto ? -1 : 1))
          .slice(0, limitNum - rated.length)
          .map(l => ({ ...l, pulse: normalizePulse(l.pulse) }))
      ];

  res.json({ leaders: fallback, totalRated: rated.length, totalTracked: LEADERS_CACHE.length });
});

// POST /api/leaders/:id/pulse - 1-Tap Citizen Satisfaction, Backing Poll & Issue Priority Feedback
router.post('/:id/pulse', verifyAuthToken, async (req, res) => {
  try {
    const param = req.params.id;
    const cleanSlug = param.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-');
    const { rating, backAgain, issueKey, voterToken } = req.body || {};

    if (!rating && !backAgain && !issueKey) {
      return res.status(400).json({ error: 'Provide rating, backAgain, or issueKey.' });
    }
    if (rating && !VALID_RATINGS.has(rating)) {
      return res.status(400).json({ error: 'Invalid rating value.' });
    }
    if (backAgain && !VALID_BACK.has(backAgain)) {
      return res.status(400).json({ error: 'Invalid backing vote value.' });
    }
    if (issueKey && !VALID_ISSUES.has(issueKey)) {
      return res.status(400).json({ error: 'Invalid civic issue key.' });
    }

    const rawVoter = req.user?.uid
      ? `u_${req.user.uid}`
      : (voterToken ? `g_${String(voterToken).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)}` : null);
    if (!rawVoter) {
      return res.status(400).json({ error: 'Missing voter session token.' });
    }

    const leaderIdx = LEADERS_CACHE.findIndex(l =>
      l.id === param || l.id === cleanSlug ||
      (l.name && l.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-') === cleanSlug)
    );
    const cachedLeader = leaderIdx !== -1 ? LEADERS_CACHE[leaderIdx] : null;
    const resolvedId = cachedLeader?.id || cleanSlug;

    let currentPulse = normalizePulse(cachedLeader?.pulse);
    if (db) {
      try {
        const snap = await withTimeout(getDoc(doc(db, 'leaders', resolvedId)), 1200);
        if (snap.exists() && snap.data()?.pulse) {
          currentPulse = normalizePulse(snap.data().pulse);
        }
      } catch (e) {}
    }

    const voteDocId = `${rawVoter}_${resolvedId}`;
    let prevVote = PULSE_VOTES_MEM.get(voteDocId) || { rating: null, backAgain: null, issues: [] };
    if (db) {
      try {
        const vSnap = await withTimeout(getDoc(doc(db, 'leader_pulse_votes', voteDocId)), 1200);
        if (vSnap.exists()) {
          const vd = vSnap.data();
          prevVote = {
            rating: vd.rating || null,
            backAgain: vd.backAgain || null,
            issues: Array.isArray(vd.issues) ? vd.issues : []
          };
        }
      } catch (e) {}
    }

    const nextVote = {
      rating: prevVote.rating,
      backAgain: prevVote.backAgain,
      issues: [...(prevVote.issues || [])],
      verified: Boolean(req.user?.uid),
      leaderId: resolvedId,
      updatedAt: Date.now()
    };

    if (rating && rating !== prevVote.rating) {
      if (prevVote.rating && VALID_RATINGS.has(prevVote.rating)) {
        currentPulse[prevVote.rating] = Math.max(0, currentPulse[prevVote.rating] - 1);
      }
      currentPulse[rating] += 1;
      nextVote.rating = rating;
    }

    if (backAgain && backAgain !== prevVote.backAgain) {
      const prevField = prevVote.backAgain === 'yes' ? 'backYes' : prevVote.backAgain === 'no' ? 'backNo' : prevVote.backAgain === 'undecided' ? 'backUndecided' : null;
      const nextField = backAgain === 'yes' ? 'backYes' : backAgain === 'no' ? 'backNo' : 'backUndecided';
      if (prevField) {
        currentPulse[prevField] = Math.max(0, currentPulse[prevField] - 1);
      }
      currentPulse[nextField] += 1;
      nextVote.backAgain = backAgain;
    }

    if (issueKey) {
      const exists = nextVote.issues.includes(issueKey);
      if (exists) {
        nextVote.issues = nextVote.issues.filter(k => k !== issueKey);
        currentPulse.issues[issueKey] = Math.max(0, (currentPulse.issues[issueKey] || 0) - 1);
      } else {
        nextVote.issues.push(issueKey);
        currentPulse.issues[issueKey] = (currentPulse.issues[issueKey] || 0) + 1;
      }
    }

    const finalPulse = normalizePulse(currentPulse);
    PULSE_VOTES_MEM.set(voteDocId, nextVote);

    if (leaderIdx !== -1) {
      LEADERS_CACHE[leaderIdx] = { ...LEADERS_CACHE[leaderIdx], pulse: finalPulse };
    }

    if (db) {
      try {
        await withTimeout(Promise.all([
          setDoc(doc(db, 'leaders', resolvedId), { pulse: finalPulse }, { merge: true }),
          setDoc(doc(db, 'leader_pulse_votes', voteDocId), nextVote, { merge: true })
        ]), 1200);
      } catch (e) {
        console.warn('⚠️ Leader pulse Firestore save warning:', e.message);
      }
    }

    res.json({
      success: true,
      leaderId: resolvedId,
      pulse: finalPulse,
      userVote: {
        rating: nextVote.rating,
        backAgain: nextVote.backAgain,
        issues: nextVote.issues
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/leaders/:id (Instant SEO Slug / ID Server Lookup from DB)
router.get('/:id', async (req, res) => {
  const param = req.params.id;
  const cleanSlug = param.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-');

  if (db) {
    try {
      const snap = await withTimeout(getDoc(doc(db, 'leaders', param)), 1200);
      if (snap.exists()) {
        const d = snap.data();
        return res.json({ ...(LEADERS_CACHE.find(l => l.id === snap.id) || {}), id: snap.id, ...d, pulse: normalizePulse(d.pulse || LEADERS_CACHE.find(l => l.id === snap.id)?.pulse) });
      }

      const snapSlug = await withTimeout(getDoc(doc(db, 'leaders', cleanSlug)), 1200);
      if (snapSlug.exists()) {
        const d = snapSlug.data();
        return res.json({ ...(LEADERS_CACHE.find(l => l.id === snapSlug.id) || {}), id: snapSlug.id, ...d, pulse: normalizePulse(d.pulse || LEADERS_CACHE.find(l => l.id === snapSlug.id)?.pulse) });
      }
    } catch (e) {}
  }

  // Lookup in synchronized memory cache by ID or normalized name slug
  const leader = LEADERS_CACHE.find(l => 
    l.id === param || 
    l.id === cleanSlug ||
    (l.name && l.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-') === cleanSlug) ||
    (l.name && l.name.toLowerCase().includes(param.toLowerCase()))
  );

  if (!leader) {
    return res.status(404).json({ error: 'Representative profile not found in database.' });
  }

  res.json({ ...leader, pulse: normalizePulse(leader.pulse) });
});

// POST /api/leaders - Dynamic Add Representative (Persisted & Merged in Firestore DB)
router.post('/', verifyAuthToken, requireAdmin, async (req, res) => {
  const data = req.body;
  if (!data.name || data.name.trim() === '') {
    return res.status(400).json({ error: 'Representative Name is required' });
  }

  const id = data.id || data.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-');
  
  const newLeader = {
    id,
    name: data.name.trim(),
    displayName: data.displayName || data.name,
    party: data.party || 'INDEPENDENT',
    state: data.state || 'MH',
    constituency: data.constituency || 'State Wide',
    type: data.type || 'MLA',
    chamber: data.chamber || (data.type === 'MP_LS' ? 'Lok Sabha' : data.type === 'MP_RS' ? 'Rajya Sabha' : data.type === 'MLC' ? 'Vidhan Parishad' : 'Vidhan Sabha'),
    
    gender: data.gender || 'Male',
    dob: data.dob || '',
    email: data.email || '',
    phone: data.phone || '',
    website: data.website || '',
    profilePhoto: data.profilePhoto || data.profilePhotoUrl || '',
    biography: data.biography || '',
    status: data.status || 'Active',
    verificationStatus: data.verificationStatus || 'Verified',

    seatType: data.seatType || 'General',
    electionMethod: data.electionMethod || 'Elected',
    nominatedBy: data.nominatedBy || '',
    mlcCategory: data.mlcCategory || '',
    termStart: data.termStart || '',
    termEnd: data.termEnd || '',
    electionYear: data.electionYear || '2024',

    governmentPositions: data.governmentPositions || [],
    portfolios: data.portfolios || (data.portfolio ? [data.portfolio] : ['Elected Representative']),
    committees: data.committees || [],
    portfolio: (data.portfolios && data.portfolios.length > 0) ? data.portfolios.join(', ') : (data.portfolio || 'Elected Representative'),

    agreeCount: data.agreeCount || 0,
    funnyCount: data.funnyCount || 0,
    openQuestionsCount: data.openQuestionsCount || 0,
    answeredCount: data.answeredCount || 0,
    pendingCount: data.pendingCount || 0,
    totalReactionsCount: data.totalReactionsCount || 0,
    totalCommentsCount: data.totalCommentsCount || 0,
    createdAt: Date.now(),
  };

  try {
    if (db) {
      await setDoc(doc(db, 'leaders', id), newLeader, { merge: true });
      console.log(`🔥 Firestore DB: Successfully persisted new representative [ID: ${id}]`);
    }
  } catch (e) {
    console.warn('⚠️ Firestore leaders write warning:', e.message);
  }

  // Update in-memory cache
  const idx = LEADERS_CACHE.findIndex(l => l.id === id);
  if (idx !== -1) {
    LEADERS_CACHE[idx] = newLeader;
  } else {
    LEADERS_CACHE.unshift(newLeader);
  }

  try {
    const cacheFilePath = path.join(__dirname, '../data/leaders_cache.json');
    if (fs.existsSync(cacheFilePath)) {
      fs.writeFileSync(cacheFilePath, JSON.stringify(LEADERS_CACHE, null, 2), 'utf-8');
    }
  } catch (e) {}

  res.status(201).json(newLeader);
});

// PUT /api/leaders/:id - Update Representative Profile (Persisted & Merged in Firestore DB)
router.put('/:id', verifyAuthToken, requireAdmin, async (req, res) => {
  const data = req.body;
  const id = req.params.id;

  const updatedLeader = {
    ...data,
    id,
    profilePhoto: data.profilePhoto || data.profilePhotoUrl || '',
    portfolio: (data.portfolios && data.portfolios.length > 0) ? data.portfolios.join(', ') : (data.portfolio || 'Elected Representative')
  };

  try {
    if (db) {
      await setDoc(doc(db, 'leaders', id), updatedLeader, { merge: true });
      console.log(`🔥 Firestore DB: Successfully updated representative profile [ID: ${id}]`);
    }
  } catch (e) {
    console.warn('⚠️ Firestore leaders update warning:', e.message);
  }

  const idx = LEADERS_CACHE.findIndex(l => l.id === id);
  if (idx !== -1) {
    LEADERS_CACHE[idx] = { ...LEADERS_CACHE[idx], ...updatedLeader };
  } else {
    LEADERS_CACHE.unshift(updatedLeader);
  }

  res.json({ success: true, id, leader: updatedLeader });
});

// DELETE /api/leaders/:id - Delete Representative Profile from Cloud Firestore DB
router.delete('/:id', verifyAuthToken, requireAdmin, async (req, res) => {
  const id = req.params.id;
  try {
    if (db) {
      await deleteDoc(doc(db, 'leaders', id));
      console.log(`🔥 Firestore DB: Successfully deleted leader profile [ID: ${id}]`);
    }
  } catch (e) {
    console.warn('⚠️ Firestore leaders delete warning:', e.message);
  }

  LEADERS_CACHE = LEADERS_CACHE.filter(l => l.id !== id);
  res.json({ success: true, id });
});

export default router;
