import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getDb } from '../config/firebase-admin.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SERVER_CACHE = path.join(__dirname, '../data/leaders_cache.json');
const CLIENT_CACHE = path.join(__dirname, '../../client/src/data/leaders_cache.json');
const STATE_FILE = path.join(__dirname, '../data/photo_enrich_state.json');
const UA = 'OpinarCivicPlatform/1.0 (https://www.opinar.in; contact@opinar.in)';

const args = process.argv.slice(2);
const limitArg = args.find(a => a.startsWith('--limit='));
const MAX_LIMIT = limitArg ? parseInt(limitArg.split('=')[1], 10) : Infinity;
const RESET_STATE = args.includes('--reset');
const DRY_RUN = args.includes('--dry-run');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const tokenizeName = (name) => {
  return String(name || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(dr|shri|smt|adv|prof|er|mr|mrs|ms|late|capt|col|gen|hon)\.?\b/gi, ' ')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 1);
};

const isBadTitleContext = (wikiTitle, leaderState) => {
  const lowerTitle = String(wikiTitle || '').toLowerCase();
  const bannedSubstrings = [
    'constituency', 'assembly', 'election', 'party', 'family',
    'list of', 'disambiguation', 'ministry', 'government', 'cabinet',
    'lok sabha', 'vidhan sabha', 'rajya sabha', 'district', 'municipality',
    'actor', 'actress', 'cricketer', 'singer', 'director', 'journalist',
    'singapore', 'pakistan', 'bangladesh', 'malaysia', 'sri lanka', 'nepal', 'british', 'american'
  ];
  if (bannedSubstrings.some(b => lowerTitle.includes(b))) return true;

  // Reject if Wikipedia disambiguator names a DIFFERENT Indian state than leader.state
  const parenMatch = lowerTitle.match(/\(([^)]+)\)/);
  if (parenMatch && leaderState) {
    const inside = parenMatch[1];
    const cleanLeadState = String(leaderState).replace(/&/g, 'and').toLowerCase().trim();
    const indianStates = [
      'andhra pradesh', 'arunachal pradesh', 'assam', 'bihar', 'chhattisgarh', 'goa',
      'gujarat', 'haryana', 'himachal pradesh', 'jharkhand', 'karnataka', 'kerala',
      'madhya pradesh', 'maharashtra', 'manipur', 'meghalaya', 'mizoram', 'nagaland',
      'odisha', 'orissa', 'punjab', 'rajasthan', 'sikkim', 'tamil nadu', 'telangana',
      'tripura', 'uttar pradesh', 'uttarakhand', 'west bengal', 'delhi', 'puducherry',
      'jammu and kashmir', 'ladakh'
    ];
    for (const st of indianStates) {
      if (inside.includes(st) && st !== cleanLeadState && !cleanLeadState.includes(st)) {
        return true;
      }
    }
  }
  return false;
};

// Matches person names strictly while tolerating dotted/spaced initials (e.g. "A C Moideen" <-> "A. C. Moideen")
const isStrictPersonMatch = (leaderName, wikiTitle, leaderState = '') => {
  if (!wikiTitle) return false;
  if (isBadTitleContext(wikiTitle, leaderState)) return false;

  const lTokens = tokenizeName(leaderName);
  const wTokens = tokenizeName(wikiTitle);
  if (lTokens.length < 2 || wTokens.length < 2) return false;

  const lFull = lTokens.filter(t => t.length >= 2);
  const wFull = wTokens.filter(t => t.length >= 2);
  if (lFull.length === 0 || wFull.length === 0) return false;

  const lSet = new Set(lTokens);
  const wSet = new Set(wTokens);

  const wInL = wTokens.every(t => lSet.has(t));
  const lInW = lTokens.every(t => wSet.has(t));

  // Initials check: handle "A C Moideen" matching "A. C. Moideen" or "C. P. Joshi" matching "C P Joshi"
  const lastMatch = lTokens[lTokens.length - 1] === wTokens[wTokens.length - 1];
  const firstMatch =
    lTokens[0] === wTokens[0] ||
    (lTokens[0].length === 1 && wTokens[0].startsWith(lTokens[0])) ||
    (wTokens[0].length === 1 && lTokens[0].startsWith(wTokens[0]));

  const sharedFullCount = lFull.filter(t => wSet.has(t)).length;
  const reversedEdge = lTokens.length === 2 && wTokens.length === 2 && lTokens[0] === wTokens[1] && lTokens[1] === wTokens[0];

  if (((wInL || lInW) && lastMatch && firstMatch) || reversedEdge) return true;

  // Allow middle name differences on Wikipedia when first + last match cleanly and >=2 full words overlap
  if (firstMatch && lastMatch && sharedFullCount >= Math.min(lFull.length, wFull.length)) return true;

  return false;
};

const isBadImageUrl = (url) => {
  if (!url || !url.startsWith('http')) return true;
  const lower = url.toLowerCase();
  return (
    lower.endsWith('.svg') ||
    lower.includes('dicebear.com') ||
    lower.includes('constituenc') ||
    lower.includes('flag_of') ||
    lower.includes('seal_of') ||
    lower.includes('emblem_of') ||
    lower.includes('symbol') ||
    lower.includes('locator') ||
    lower.includes('silhouette') ||
    lower.includes('placeholder') ||
    lower.includes('no_image')
  );
};

async function fetchWithRetry(url, options = {}, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(url, options);
    if (res.status === 429 || res.status === 503) {
      const waitMs = 2500 * (attempt + 1);
      await sleep(waitMs);
      continue;
    }
    return res;
  }
  return null;
}

async function verifyWikipediaSearch(leader) {
  const cleanName = String(leader.name || '').replace(/\s+/g, ' ').trim();
  if (!cleanName) return null;

  const stateHint = leader.state ? ` ${leader.state}` : '';
  const queries = [
    `${cleanName}${stateHint} politician`,
    `${cleanName} India politician`
  ];

  const triedTitles = new Set();

  for (const rawQ of queries) {
    try {
      const apiUrl =
        `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(rawQ)}` +
        `&gsrlimit=4&prop=pageimages|description|extracts&piprop=thumbnail&pithumbsize=500&exintro=1&explaintext=1&exsentences=3&format=json&origin=*`;

      const res = await fetchWithRetry(apiUrl, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
      if (!res || !res.ok) continue;
      const data = await res.json();
      const pagesObj = data?.query?.pages || {};
      const pages = Object.values(pagesObj).sort((a, b) => (a.index || 99) - (b.index || 99));

      for (const page of pages) {
        if (!page?.title || triedTitles.has(page.title)) continue;
        triedTitles.add(page.title);

        if (!isStrictPersonMatch(cleanName, page.title, leader.state)) continue;

        const imgUrl = page.thumbnail?.source?.split('?')[0];
        if (isBadImageUrl(imgUrl)) continue;

        const text = `${page.description || ''} ${page.extract || ''}`.toLowerCase();
        const isIndianPolitician =
          (text.includes('india') || text.includes(String(leader.state || '').toLowerCase()) || text.includes('lok sabha') || text.includes('vidhan sabha') || text.includes('rajya sabha') || text.includes('mla') || text.includes('mp')) &&
          (text.includes('politician') || text.includes('member of parliament') || text.includes('legislative assembly') || text.includes('legislative council') || text.includes('chief minister') || text.includes('minister') || text.includes('mla') || text.includes('lok sabha') || text.includes('rajya sabha'));

        if (!isIndianPolitician) continue;

        // Verify thumbnail responds HTTP 200
        try {
          const headRes = await fetchWithRetry(imgUrl, { method: 'HEAD', headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(6000) }, 1);
          if (!headRes || !headRes.ok) continue;
        } catch {
          continue;
        }

        return { wikiTitle: page.title, img: imgUrl };
      }
    } catch {
      continue;
    }
  }
  return null;
}

function saveCaches(leaders) {
  if (DRY_RUN) return;
  const serialized = JSON.stringify(leaders, null, 2);
  fs.writeFileSync(SERVER_CACHE, serialized, 'utf8');
  if (fs.existsSync(path.dirname(CLIENT_CACHE))) {
    fs.writeFileSync(CLIENT_CACHE, serialized, 'utf8');
  }
}

function loadState() {
  if (!RESET_STATE && fs.existsSync(STATE_FILE)) {
    try {
      const s = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      return {
        checkedIds: new Set(Array.isArray(s.checkedIds) ? s.checkedIds : []),
        foundCount: s.foundCount || 0
      };
    } catch {}
  }
  return { checkedIds: new Set(), foundCount: 0 };
}

function saveState(state) {
  if (DRY_RUN) return;
  fs.writeFileSync(
    STATE_FILE,
    JSON.stringify({ checkedIds: Array.from(state.checkedIds), foundCount: state.foundCount, updatedAt: new Date().toISOString() }, null, 2),
    'utf8'
  );
}

async function syncBatchToFirestore(updates) {
  if (DRY_RUN || updates.length === 0) return;
  try {
    const db = await getDb();
    const BATCH_SIZE = 350;
    for (let i = 0; i < updates.length; i += BATCH_SIZE) {
      const batch = db.batch();
      for (const u of updates.slice(i, i + BATCH_SIZE)) {
        batch.set(db.collection('leaders').doc(u.id), { profilePhoto: u.img }, { merge: true });
      }
      await Promise.race([
        batch.commit(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore batch timeout')), 12000))
      ]);
    }
    console.log(`🔥 Synced ${updates.length} portraits to Firestore.`);
  } catch (err) {
    console.warn(`⚠️ Firestore sync skipped/deferred (${err.message}). Local caches saved safely.`);
  }
}

async function run() {
  const leaders = JSON.parse(fs.readFileSync(SERVER_CACHE, 'utf8'));
  const state = loadState();

  const targets = leaders
    .filter(l => (!l.profilePhoto || l.profilePhoto.includes('dicebear.com')) && !state.checkedIds.has(l.id))
    .slice(0, MAX_LIMIT);

  console.log(`🚀 Starting portrait enrichment: ${targets.length} leaders queued (already checked: ${state.checkedIds.size}, total leaders: ${leaders.length})`);

  const CONCURRENCY = 2;
  let pendingUpdates = [];
  let sessionFound = 0;

  for (let i = 0; i < targets.length; i += CONCURRENCY) {
    const batch = targets.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      batch.map(async (leader) => {
        const match = await verifyWikipediaSearch(leader);
        state.checkedIds.add(leader.id);
        return match ? { leader, match } : null;
      })
    );

    for (const hit of results) {
      if (!hit) continue;
      hit.leader.profilePhoto = hit.match.img;
      pendingUpdates.push({ id: hit.leader.id, img: hit.match.img });
      sessionFound += 1;
      state.foundCount += 1;
      console.log(`✅ [${sessionFound}] ${hit.leader.name} (${hit.leader.state}) -> ${hit.match.wikiTitle}`);
    }

    if (pendingUpdates.length >= 25 || (i + CONCURRENCY) % 100 === 0) {
      if (pendingUpdates.length > 0) {
        saveCaches(leaders);
        await syncBatchToFirestore(pendingUpdates);
        pendingUpdates = [];
      }
      saveState(state);
      console.log(`📊 Progress: ${Math.min(i + CONCURRENCY, targets.length)}/${targets.length} processed | New portraits found: ${sessionFound}`);
    }

    await sleep(380);
  }

  if (pendingUpdates.length > 0) {
    saveCaches(leaders);
    await syncBatchToFirestore(pendingUpdates);
  }
  saveState(state);

  console.log(`\n🏁 Portrait enrichment complete! Session found: ${sessionFound}, Checked this run: ${targets.length}`);
  process.exit(0);
}

run().catch((err) => {
  console.error('❌ Enrichment failed:', err);
  process.exit(1);
});
