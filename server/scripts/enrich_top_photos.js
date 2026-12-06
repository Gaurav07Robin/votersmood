import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getGscClient, DEFAULT_SITE_URL } from '../utils/gsc.js';
import { getDb } from '../config/firebase-admin.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SERVER_CACHE = path.join(__dirname, '../data/leaders_cache.json');
const CLIENT_CACHE = path.join(__dirname, '../../client/src/data/leaders_cache.json');
const UA = 'OpinarCivicPlatform/1.0 (https://www.opinar.in)';

const tokenizeAll = (name) => {
  return String(name || '')
    .replace(/\([^)]*\)/g, '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 1);
};

const isStrictPersonMatch = (leaderName, wikiTitle) => {
  if (!wikiTitle) return false;
  const lowerTitle = wikiTitle.toLowerCase();
  if (
    lowerTitle.includes('constituency') ||
    lowerTitle.includes('assembly') ||
    lowerTitle.includes('election') ||
    lowerTitle.includes('party') ||
    lowerTitle.includes('family') ||
    lowerTitle.includes('list of') ||
    lowerTitle.includes('disambiguation')
  ) {
    return false;
  }

  const lTokens = tokenizeAll(leaderName);
  const wTokens = tokenizeAll(wikiTitle);
  if (lTokens.length < 2 || wTokens.length < 2) return false;

  const lSet = new Set(lTokens);
  const wSet = new Set(wTokens);

  // Every word in wikiTitle must be in leaderName (or vice-versa for middle names), AND first+last token must match
  const wInL = wTokens.every(t => lSet.has(t));
  const lInW = lTokens.every(t => wSet.has(t));
  const exactEdge = lTokens[0] === wTokens[0] && lTokens[lTokens.length - 1] === wTokens[wTokens.length - 1];
  const reversedEdge = lTokens.length === 2 && wTokens.length === 2 && lTokens[0] === wTokens[1] && lTokens[1] === wTokens[0];

  return ((wInL || lInW) && exactEdge) || reversedEdge;
};

async function findVerifiedPortrait(leader) {
  const queries = [`${leader.name} politician`, leader.name];
  const triedTitles = new Set();

  for (const rawQ of queries) {
    try {
      const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(rawQ)}&format=json&origin=*&srlimit=3`;
      const r = await fetch(searchUrl, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(5000) });
      if (!r.ok) continue;
      const data = await r.json();
      const hits = data?.query?.search || [];

      for (const h of hits) {
        if (triedTitles.has(h.title)) continue;
        triedTitles.add(h.title);
        if (!isStrictPersonMatch(leader.name, h.title)) continue;

        const sumUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(h.title.replace(/ /g, '_'))}`;
        const sr = await fetch(sumUrl, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(5000) });
        if (!sr.ok) continue;
        const sum = await sr.json();
        if (sum.type !== 'standard') continue;

        const fullText = `${sum.description || ''} ${sum.extract || ''}`.toLowerCase();
        const isPolitician =
          fullText.includes('politician') ||
          fullText.includes('legislative assembly') ||
          fullText.includes('member of parliament') ||
          fullText.includes('chief minister') ||
          fullText.includes('minister') ||
          fullText.includes('mla') ||
          fullText.includes('lok sabha');

        if (!isPolitician || !sum.thumbnail?.source) continue;

        const cleanImg = sum.thumbnail.source.split('?')[0];
        const lowerImg = cleanImg.toLowerCase();
        if (lowerImg.endsWith('.svg') || lowerImg.includes('constituenc') || lowerImg.includes('flag') || lowerImg.includes('symbol')) {
          continue;
        }

        const imgCheck = await fetch(cleanImg, { method: 'HEAD', headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(5000) });
        if (!imgCheck.ok) continue;

        return { wikiTitle: sum.title, img: cleanImg };
      }
    } catch {
      continue;
    }
  }
  return null;
}

async function run() {
  console.log('⚡ Fetching top-impression leader URLs from GSC...');
  const sc = getGscClient();
  const endDate = new Date().toISOString().split('T')[0];
  const startDate = new Date(Date.now() - 21 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  const res = await sc.searchanalytics.query({
    siteUrl: DEFAULT_SITE_URL,
    requestBody: { startDate, endDate, dimensions: ['page'], rowLimit: 500, dataState: 'all' }
  });

  const gscSlugs = (res.data.rows || [])
    .filter(r => r.keys[0].includes('/directory/'))
    .sort((a, b) => (b.impressions || 0) - (a.impressions || 0))
    .slice(0, 120)
    .map(r => r.keys[0].split('/directory/')[1].replace(/\/$/, ''));

  const leaders = JSON.parse(fs.readFileSync(SERVER_CACHE, 'utf8'));
  const leaderMap = new Map(leaders.map(l => [l.id, l]));

  const targets = [];
  for (const slug of gscSlugs) {
    const l = leaderMap.get(slug);
    if (!l) continue;
    const isDiceBear = !l.profilePhoto || l.profilePhoto.includes('dicebear.com');
    if (isDiceBear) targets.push(l);
  }

  console.log(`🎯 Targeting ${targets.length} top-impression GSC leaders needing real portraits...`);

  const updated = [];
  const CONCURRENCY = 6;
  for (let i = 0; i < targets.length; i += CONCURRENCY) {
    const batch = targets.slice(i, i + CONCURRENCY);
    const results = await Promise.all(batch.map(async (l) => {
      const match = await findVerifiedPortrait(l);
      return match ? { leader: l, match } : null;
    }));
    for (const item of results) {
      if (!item) continue;
      item.leader.profilePhoto = item.match.img;
      updated.push({ id: item.leader.id, name: item.leader.name, wikiTitle: item.match.wikiTitle, img: item.match.img });
      console.log(`✅ [${updated.length}] ${item.leader.name} -> ${item.match.wikiTitle}`);
    }
  }

  console.log(`\n📸 Found ${updated.length} verified portraits out of ${targets.length} targeted leaders.`);

  if (updated.length > 0) {
    const serialized = JSON.stringify(leaders, null, 2);
    fs.writeFileSync(SERVER_CACHE, serialized, 'utf8');
    fs.writeFileSync(CLIENT_CACHE, serialized, 'utf8');
    console.log('💾 Saved updated leaders_cache.json to server and client.');

    const db = await getDb();
    const BATCH_SIZE = 400;
    for (let i = 0; i < updated.length; i += BATCH_SIZE) {
      const batch = db.batch();
      for (const u of updated.slice(i, i + BATCH_SIZE)) {
        batch.set(db.collection('leaders').doc(u.id), { profilePhoto: u.img }, { merge: true });
      }
      await batch.commit();
    }
    console.log(`🔥 Synced ${updated.length} portraits to Cloud Firestore.`);
  }

  process.exit(0);
}

run().catch(err => {
  console.error('Portrait enrichment failed:', err);
  process.exit(1);
});
