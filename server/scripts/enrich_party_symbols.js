import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SERVER_DATA = path.join(__dirname, '../data');
const CLIENT_DATA = path.join(__dirname, '../../client/src/data');
const SYMBOLS_DIR = path.join(__dirname, '../../client/public/party-symbols');
const MANIFEST_PATH = path.join(CLIENT_DATA, 'party_symbols_map.json');
const UA = 'OpinarCivicPlatform/1.0 (https://www.opinar.in; contact@opinar.in)';

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// Comprehensive mapping of ECI / TCPD party codes & names to English Wikipedia titles
const PARTY_WIKI_MAP = {
  'BJP': 'Bharatiya Janata Party',
  'BJS': 'Bharatiya Jana Sangh',
  'JS': 'Bharatiya Jana Sangh',
  'INC': 'Indian National Congress',
  'INC(I)': 'Indian National Congress',
  'INC(R)': 'Indian National Congress (Requisitionists)',
  'INC(U)': 'Indian National Congress (Urs)',
  'INC(O)': 'Indian National Congress (Organisation)',
  'NCO': 'Indian National Congress (Organisation)',
  'ICS': 'Indian Congress (Socialist)',
  'ICS(SCS)': 'Indian Congress (Socialist) – Sarat Chandra Sinha',
  'CPI': 'Communist Party of India',
  'CPM': 'Communist Party of India (Marxist)',
  'CPI(M)': 'Communist Party of India (Marxist)',
  'CPI(ML)(L)': 'Communist Party of India (Marxist–Leninist) Liberation',
  'SUC': 'Socialist Unity Centre of India (Communist)',
  'SUCI': 'Socialist Unity Centre of India (Communist)',
  'SUCI(C)': 'Socialist Unity Centre of India (Communist)',
  'SP': 'Samajwadi Party',
  'BSP': 'Bahujan Samaj Party',
  'TDP': 'Telugu Desam Party',
  'AAP': 'Aam Aadmi Party',
  'AAAP': 'Aam Aadmi Party',
  'AITC': 'All India Trinamool Congress',
  'TMC': 'All India Trinamool Congress',
  'TMC(M)': 'Tamil Maanila Congress (Moopanar)',
  'DMK': 'Dravida Munnetra Kazhagam',
  'AIADMK': 'All India Anna Dravida Munnetra Kazhagam',
  'ADMK': 'All India Anna Dravida Munnetra Kazhagam',
  'ADK': 'All India Anna Dravida Munnetra Kazhagam',
  'JD(U)': 'Janata Dal (United)',
  'JD(S)': 'Janata Dal (Secular)',
  'JD': 'Janata Dal',
  'JNP': 'Janata Party',
  'JP': 'Janata Party',
  'JNP(JP)': 'Janata Party (JP)',
  'JNP(SC)': 'Janata Party (Secular)',
  'NCP': 'Nationalist Congress Party',
  'NCP(SP)': 'Nationalist Congress Party – Sharadchandra Pawar',
  'SHS': 'Shiv Sena',
  'SS': 'Shiv Sena',
  'SS(UBT)': 'Shiv Sena (Uddhav Balasaheb Thackeray)',
  'BJD': 'Biju Janata Dal',
  'NPP': "National People's Party (India)",
  'NPEP': "National People's Party (India)",
  'JMM': 'Jharkhand Mukti Morcha',
  'RJD': 'Rashtriya Janata Dal',
  'RSP': 'Revolutionary Socialist Party (India)',
  'BRS': 'Bharat Rashtra Samithi',
  'TRS': 'Bharat Rashtra Samithi',
  'TVK': 'Tamilaga Vettri Kazhagam',
  'SWA': 'Swatantra Party',
  'PSP': 'Praja Socialist Party',
  'SSP': 'Samyukta Socialist Party',
  'SOC': 'Socialist Party (India)',
  'SOP': 'Socialist Party (India)',
  'SKM': 'Sikkim Krantikari Morcha',
  'SDF': 'Sikkim Democratic Front',
  'AIMIM': 'All India Majlis-e-Ittehadul Muslimeen',
  'SAD': 'Shiromani Akali Dal',
  'MUL': 'Indian Union Muslim League',
  'IUML': 'Indian Union Muslim League',
  'FBL': 'All India Forward Bloc',
  'AIFB': 'All India Forward Bloc',
  'NDPP': 'Nationalist Democratic Progressive Party',
  'ZPM': "Zoram People's Movement",
  'JSP': 'Jana Sena Party',
  'RLD': 'Rashtriya Lok Dal',
  'AGP': 'Asom Gana Parishad',
  'MNF': 'Mizo National Front',
  'NPF': 'Naga People\'s Front',
  'YSRCP': 'YSR Congress Party',
  'LJP': 'Lok Janshakti Party',
  'LJP(RV)': 'Lok Janshakti Party (Ram Vilas)',
  'PMK': 'Pattali Makkal Katchi',
  'JKN': 'Jammu & Kashmir National Conference',
  'JKNC': 'Jammu & Kashmir National Conference',
  'JKPDP': 'Jammu and Kashmir Peoples Democratic Party',
  'PDP': 'Jammu and Kashmir Peoples Democratic Party',
  'UDP': 'United Democratic Party (Meghalaya)',
  'MAG': 'Maharashtrawadi Gomantak Party',
  'MGP': 'Maharashtrawadi Gomantak Party',
  'AINRC': 'All India N.R. Congress',
  'KEC': 'Kerala Congress',
  'KEC(M)': 'Kerala Congress (M)',
  'KEC(J)': 'Kerala Congress (Jacob)',
  'KEC(B)': 'Kerala Congress (B)',
  'AD': 'Apna Dal',
  'AD(S)': 'Apna Dal (Sonelal)',
  'ADS': 'Apna Dal (Sonelal)',
  'RLM': 'Rashtriya Lok Morcha',
  'GNLF': 'Gorkha National Liberation Front',
  'ASP(KR)': 'Azad Samaj Party (Kanshi Ram)',
  'TJS': 'Telangana Jana Samithi',
  'LKD(B)': 'Lok Dal',
  'TMP': 'Tipra Motha Party',
  'INLD': 'Indian National Lok Dal',
  'PWP': 'Peasants and Workers Party of India',
  'PWPI': 'Peasants and Workers Party of India',
  'SAP': 'Samata Party',
  'BPF': "Bodoland People's Front",
  'PPA': "People's Party of Arunachal",
  'MNS': 'Maharashtra Navnirman Sena',
  'LKD': 'Lok Dal',
  'BLD': 'Bharatiya Lok Dal',
  'BKD': 'Bharatiya Kranti Dal',
  'SBSP': 'Suheldev Bharatiya Samaj Party',
  'BAP': 'Bharat Adivasi Party',
  'VCK': 'Viduthalai Chiruthaigal Katchi',
  'AIUDF': 'All India United Democratic Front',
  'HMS': 'Akhil Bharatiya Hindu Mahasabha',
  'UGDP': 'United Goans Democratic Party',
  'MPP': "Manipur People's Party",
  'NISHAD': 'NISHAD Party',
  'AHL': 'All Party Hill Leaders Conference',
  'HVP': 'Haryana Vikas Party',
  'MDMK': 'Marumalarchi Dravida Munnetra Kazhagam',
  'HAM(S)': 'Hindustani Awam Morcha',
  'RPI': 'Republican Party of India',
  'RPI(A)': 'Republican Party of India (Athawale)',
  'HSPDP': "Hill State People's Democratic Party",
  'GGP': 'Gondwana Ganatantra Party',
  'RRP': 'Akhil Bharatiya Ram Rajya Parishad',
  'VPP': 'Voice of the People Party (Meghalaya)',
  'RLP': 'Rashtriya Loktantrik Party',
  'JJP': 'Jannayak Janta Party',
  'AJSU': 'All Jharkhand Students Union',
  'DMDK': 'Desiya Murpokku Dravida Kazhagam',
  'NTK': 'Naam Tamilar Katchi',
  'AMMK': 'Amma Makkal Munnettra Kazagam',
  'SWP': 'Swabhimani Paksha',
  'BVA': 'Bahujan Vikas Aaghadi',
  'JSS': 'Janathipathiya Samrakshana Samithi',
  'MSCP': 'Manipur State Congress Party',
  'AIIC(T)': 'All India Indira Congress (Tiwari)',
  'SJP(R)': 'Samajwadi Janata Party (Rashtriya)',
  'BBM': 'Bharipa Bahujan Mahasangh'
};

const SKIP_LABELS = new Set(['', '—', '-', 'OTHERS', 'OTHER', 'TOTAL', 'IND', 'INDEPENDENT', 'NOTA', 'UNKNOWN', 'SURVEY OPTION']);

const slugify = (text) => String(text || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function fetchWithRetry(url, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(9000) });
      if (res.status === 429 || res.status === 503) {
        await sleep(2500 * (attempt + 1));
        continue;
      }
      return res;
    } catch {
      if (attempt === retries) return null;
      await sleep(1000);
    }
  }
  return null;
}

const isUselessCommonsFile = (filename) => {
  const f = String(filename || '').toLowerCase();
  return (
    f.includes('commons-logo') ||
    f.includes('wikidata') ||
    f.includes('ambox') ||
    f.includes('padlock') ||
    f.includes('question_book') ||
    f.includes('edit-clear') ||
    f.includes('flag_of_india') ||
    f.includes('emblem_of_india') ||
    f.includes('increase2') ||
    f.includes('decrease2') ||
    f.includes('steady2') ||
    f.includes('nuvola') ||
    f.includes('portal') ||
    f.includes('map') ||
    f.includes('locator') ||
    f.includes('district') ||
    f.includes('seats') ||
    f.includes('.ogg') ||
    f.includes('.webm') ||
    f.includes('.pdf')
  );
};

const scoreSymbolFile = (filename, wikiTitle) => {
  const f = filename.toLowerCase();
  let score = 0;
  if (f.includes('election_symbol') || f.includes('election symbol')) score += 50;
  if (f.includes('symbol')) score += 35;
  if (f.includes('flag_of_') || f.includes('flag')) score += 25;
  if (f.includes('logo') || f.includes('emblem')) score += 20;
  if (f.endsWith('.svg')) score += 10;
  if (f.endsWith('.png')) score += 8;
  const words = slugify(wikiTitle).split('-').filter(w => w.length >= 4);
  for (const w of words) {
    if (f.includes(w)) score += 6;
  }
  return score;
};

async function resolveWikiTitle(partyLabel) {
  const upper = partyLabel.trim().toUpperCase();
  if (PARTY_WIKI_MAP[upper]) return PARTY_WIKI_MAP[upper];
  for (const [k, v] of Object.entries(PARTY_WIKI_MAP)) {
    if (k.toUpperCase() === upper) return v;
  }

  // Fallback search on English Wikipedia only for Indian political parties matching acronym/name
  const q = `"${partyLabel}" "political party" India`;
  const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=4&prop=description|extracts&exintro=1&explaintext=1&exsentences=3&format=json&origin=*`;
  const res = await fetchWithRetry(url);
  if (!res || !res.ok) return null;
  const data = await res.json();
  const pages = Object.values(data?.query?.pages || {}).sort((a, b) => (a.index || 99) - (b.index || 99));

  const partyClean = upper.replace(/[^A-Z0-9]/g, '');
  const bannedCountries = ['united states', 'america', 'pakistan', 'baloch', 'singapore', 'bangladesh', 'nepal', 'united kingdom', 'british'];
  for (const p of pages) {
    const title = p.title || '';
    const titleLower = title.toLowerCase();
    if (titleLower.includes('constituency') || titleLower.includes('election') || titleLower.includes('disambiguation') || titleLower.startsWith('list of')) continue;
    const txt = `${p.description || ''} ${p.extract || ''}`.toLowerCase();
    if (bannedCountries.some(c => txt.includes(c) || titleLower.includes(c))) continue;
    if (!txt.includes('political party') && !txt.includes('political organisation')) continue;
    if (!txt.includes('india')) continue;

    // Require acronym/initials or phrase presence in title or intro extract
    const initials = title.replace(/[^A-Za-z\s]/g, ' ').split(/\s+/).filter(Boolean).map(w => w[0].toUpperCase()).join('');
    const titleAlpha = title.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const txtUpper = txt.toUpperCase();
    if (titleAlpha.includes(partyClean) || initials.includes(partyClean) || txtUpper.includes(`(${upper})`) || txtUpper.includes(upper)) {
      return title;
    }
  }
  return null;
}

async function fetchPartySymbolFromWiki(wikiTitle) {
  // 1. Parse Section 0 Infobox HTML first (contains exact Election Symbol & Party Flag)
  try {
    const parseUrl = `https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(wikiTitle)}&prop=text&section=0&redirects=1&format=json&origin=*`;
    const pRes = await fetchWithRetry(parseUrl);
    if (pRes && pRes.ok) {
      const pData = await pRes.json();
      const resolvedTitle = pData?.parse?.title || wikiTitle;
      const html = pData?.parse?.text?.['*'] || '';
      const infoboxMatch = html.match(/<table[^>]*class="[^"]*infobox[^"]*"[\s\S]*?<\/table>/i);
      const boxHtml = infoboxMatch ? infoboxMatch[0] : html;
      const srcMatches = [...boxHtml.matchAll(/<img[^>]+src="([^"]+)"/gi)].map(m => m[1]);

      const ranked = srcMatches
        .map(src => (src.startsWith('//') ? `https:${src}` : src))
        .filter(src => !isUselessCommonsFile(src) && !src.toLowerCase().includes('.jpg') && !src.toLowerCase().includes('.jpeg'))
        .map(src => ({ url: src, score: scoreSymbolFile(src, resolvedTitle) }))
        .sort((a, b) => b.score - a.score);

      if (ranked[0]?.url) {
        return { imgUrl: ranked[0].url, sourceFile: 'infobox', resolvedTitle };
      }
    }
  } catch {}

  // 2. Fallback to MediaWiki query (imlimit=100, non-JPG symbol/flag preference)
  const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(wikiTitle)}&prop=pageimages|images&pithumbsize=250&imlimit=100&redirects=1&format=json&origin=*`;
  const res = await fetchWithRetry(url);
  if (!res || !res.ok) return null;
  const data = await res.json();
  const pages = Object.values(data?.query?.pages || {});
  const page = pages[0];
  if (!page || page.missing) return null;

  const files = (page.images || [])
    .map(im => im.title)
    .filter(Boolean)
    .filter(t => !isUselessCommonsFile(t) && !t.toLowerCase().endsWith('.jpg') && !t.toLowerCase().endsWith('.jpeg'))
    .map(t => ({ title: t, score: scoreSymbolFile(t, wikiTitle) }))
    .filter(x => x.score > 10)
    .sort((a, b) => b.score - a.score);

  for (const cand of files.slice(0, 4)) {
    const infoUrl = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(cand.title)}&prop=imageinfo&iiprop=url|mime&iiurlwidth=250&format=json&origin=*`;
    const iRes = await fetchWithRetry(infoUrl);
    if (!iRes || !iRes.ok) continue;
    const iData = await iRes.json();
    const iPages = Object.values(iData?.query?.pages || {});
    const ii = iPages[0]?.imageinfo?.[0];
    const dlUrl = ii?.thumburl || ii?.url;
    if (dlUrl && dlUrl.startsWith('http') && !dlUrl.toLowerCase().endsWith('.jpg')) {
      return { imgUrl: dlUrl, sourceFile: cand.title, resolvedTitle: page.title };
    }
  }

  if (page.thumbnail?.source && !isUselessCommonsFile(page.thumbnail.source) && !page.thumbnail.source.toLowerCase().includes('.jpg')) {
    return { imgUrl: page.thumbnail.source, sourceFile: 'pageimage', resolvedTitle: page.title };
  }
  return null;
}

async function downloadSymbolImage(imgUrl, destBaseName) {
  const res = await fetchWithRetry(imgUrl, 1);
  if (!res || !res.ok) return null;
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('image')) return null;

  let ext = '.png';
  if (contentType.includes('svg')) ext = '.svg';
  else if (contentType.includes('jpeg') || contentType.includes('jpg')) ext = '.jpg';
  else if (contentType.includes('webp')) ext = '.webp';

  const fileName = `${destBaseName}${ext}`;
  const fullPath = path.join(SYMBOLS_DIR, fileName);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 150) return null;
  fs.writeFileSync(fullPath, buf);
  return `/party-symbols/${fileName}`;
}

function collectAllParties() {
  const counts = {};
  const add = (p) => {
    if (!p) return;
    const clean = String(p).trim();
    if (!clean || SKIP_LABELS.has(clean.toUpperCase())) return;
    counts[clean] = (counts[clean] || 0) + 1;
  };

  try {
    JSON.parse(fs.readFileSync(path.join(SERVER_DATA, 'leaders_cache.json'), 'utf8')).forEach(x => add(x.party));
  } catch {}
  try {
    JSON.parse(fs.readFileSync(path.join(CLIENT_DATA, 'municipal_elections_data.json'), 'utf8')).forEach(m => (m.partyStandings || []).forEach(ps => add(ps.party)));
  } catch {}
  try {
    JSON.parse(fs.readFileSync(path.join(CLIENT_DATA, 'lok_sabha_metadata.json'), 'utf8')).forEach(d => Object.keys(d.partyWins || d.party_wins || {}).forEach(add));
  } catch {}
  try {
    JSON.parse(fs.readFileSync(path.join(CLIENT_DATA, 'state_elections_metadata.json'), 'utf8')).forEach(d => Object.keys(d.partyWins || d.party_wins || {}).forEach(add));
  } catch {}
  try {
    const byTxt = fs.readFileSync(path.join(CLIENT_DATA, 'by_elections_data.js'), 'utf8');
    const matches = byTxt.matchAll(/party:\s*['"]([^'"]+)['"]/g);
    for (const m of matches) add(m[1]);
  } catch {}

  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([party, freq]) => ({ party, freq }));
}

async function run() {
  fs.mkdirSync(SYMBOLS_DIR, { recursive: true });
  const existingManifest = fs.existsSync(MANIFEST_PATH)
    ? JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'))
    : {};

  const allParties = collectAllParties();
  console.log(`🎯 Found ${allParties.length} unique party labels across website datasets.`);

  const downloadedByWiki = new Map();
  // Seed already downloaded wiki titles from existing manifest
  for (const val of Object.values(existingManifest)) {
    if (val?.wikiTitle && val?.symbolUrl) {
      const diskPath = path.join(__dirname, '../../client/public', val.symbolUrl.replace(/^\/+/, ''));
      if (fs.existsSync(diskPath)) downloadedByWiki.set(val.wikiTitle, val.symbolUrl);
    }
  }

  let matchedCount = 0;
  let skippedCount = 0;

  for (let i = 0; i < allParties.length; i++) {
    const { party, freq } = allParties[i];
    const upperKey = party.toUpperCase();

    // Skip ultra-obscure 1-occurrence 1950s codes unless explicitly mapped
    if (freq < 2 && !PARTY_WIKI_MAP[upperKey]) {
      continue;
    }

    if (existingManifest[upperKey]?.symbolUrl) {
      const diskFile = path.join(__dirname, '../../client/public', existingManifest[upperKey].symbolUrl.replace(/^\/+/, ''));
      if (fs.existsSync(diskFile)) {
        matchedCount++;
        continue;
      }
    }

    const wikiTitle = await resolveWikiTitle(party);
    if (!wikiTitle) {
      skippedCount++;
      if (freq >= 10) console.log(`⚪ No wiki article for frequent party [${party}] (${freq})`);
      await sleep(180);
      continue;
    }

    if (downloadedByWiki.has(wikiTitle)) {
      const symbolUrl = downloadedByWiki.get(wikiTitle);
      existingManifest[upperKey] = { symbolUrl, wikiTitle, label: party };
      matchedCount++;
      continue;
    }

    const fetched = await fetchPartySymbolFromWiki(wikiTitle);
    if (!fetched?.imgUrl) {
      skippedCount++;
      await sleep(220);
      continue;
    }

    const fileSlug = slugify(wikiTitle) || slugify(party);
    const localUrl = await downloadSymbolImage(fetched.imgUrl, fileSlug);
    if (localUrl) {
      downloadedByWiki.set(wikiTitle, localUrl);
      existingManifest[upperKey] = { symbolUrl: localUrl, wikiTitle, label: party };
      matchedCount++;
      console.log(`✅ [${matchedCount}] ${party} (${freq}) -> ${wikiTitle} (${localUrl})`);
    } else {
      skippedCount++;
    }

    if ((i + 1) % 20 === 0) {
      fs.writeFileSync(MANIFEST_PATH, JSON.stringify(existingManifest, null, 2), 'utf8');
    }
    await sleep(300);
  }

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(existingManifest, null, 2), 'utf8');
  console.log(`\n🏁 Party Symbol Enrichment Complete! Mapped: ${matchedCount}/${allParties.length} party codes (${downloadedByWiki.size} unique downloaded icons).`);
  process.exit(0);
}

run().catch((err) => {
  console.error('❌ Party symbol enrichment failed:', err);
  process.exit(1);
});
