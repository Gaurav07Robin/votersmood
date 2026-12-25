const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const CLIENT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(CLIENT_DIR, 'dist');
const TEMPLATE_PATH = path.join(DIST_DIR, 'index.html');

if (!fs.existsSync(TEMPLATE_PATH)) {
  console.error(`❌ Template not found at ${TEMPLATE_PATH}. Run "vite build" first.`);
  process.exit(1);
}

const template = fs.readFileSync(TEMPLATE_PATH, 'utf8');

const escapeAttr = (str) => String(str || '')
  .replace(/&/g, '&amp;')
  .replace(/"/g, '&quot;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;');

// Helper to write static index.html into a directory
function writeRoute(routePath, { title, description, keywords, canonical, ogImage, schema, bodyHtml }) {
  const targetDir = path.join(DIST_DIR, routePath);
  fs.mkdirSync(targetDir, { recursive: true });

  let html = template;

  // Replace Title & <meta name="title">
  if (title) {
    const safeTitle = escapeAttr(title);
    html = html.replace(/<title>[^<]*<\/title>/i, `<title>${safeTitle}</title>`);
    html = html.replace(/<meta name="title"[^>]*>/i, `<meta name="title" content="${safeTitle}" />`);
  }

  // Replace Canonical
  const canonicalUrl = canonical || `https://www.opinar.in/${routePath.replace(/^\/+/, '')}`;
  const canonicalTag = `<link rel="canonical" href="${canonicalUrl}" />`;
  if (html.includes('<link rel="canonical"')) {
    html = html.replace(/<link rel="canonical"[^>]*>/i, canonicalTag);
  } else {
    html = html.replace('</head>', `  ${canonicalTag}\n  </head>`);
  }

  // Replace or inject Description
  if (description) {
    const safeDesc = escapeAttr(description);
    const descTag = `<meta name="description" content="${safeDesc}" />`;
    html = html.replace(/<meta name="description"[^>]*>/i, descTag);
    html = html.replace(/<meta property="og:description"[^>]*>/i, `<meta property="og:description" content="${safeDesc}" />`);
    html = html.replace(/<meta property="twitter:description"[^>]*>/i, `<meta property="twitter:description" content="${safeDesc}" />`);
  }

  // Replace or inject Keywords
  if (keywords) {
    const kwTag = `<meta name="keywords" content="${escapeAttr(keywords)}" />`;
    if (html.includes('<meta name="keywords"')) {
      html = html.replace(/<meta name="keywords"[^>]*>/i, kwTag);
    } else {
      html = html.replace('</head>', `  ${kwTag}\n  </head>`);
    }
  }

  // Replace OG & Twitter Title
  if (title) {
    const safeTitle = escapeAttr(title);
    html = html.replace(/<meta property="og:title"[^>]*>/i, `<meta property="og:title" content="${safeTitle}" />`);
    html = html.replace(/<meta property="twitter:title"[^>]*>/i, `<meta property="twitter:title" content="${safeTitle}" />`);
  }

  // Replace OG & Twitter Image
  if (ogImage) {
    html = html.replace(/<meta property="og:image"[^>]*>/i, `<meta property="og:image" content="${ogImage}" />`);
    html = html.replace(/<meta property="twitter:image"[^>]*>/i, `<meta property="twitter:image" content="${ogImage}" />`);
  }

  // Replace OG URL
  html = html.replace(/<meta property="og:url"[^>]*>/i, `<meta property="og:url" content="${canonicalUrl}" />`);
  html = html.replace(/<meta property="twitter:url"[^>]*>/i, `<meta property="twitter:url" content="${canonicalUrl}" />`);

  // Inject Schema.org JSON-LD
  if (schema) {
    const schemaTag = `\n  <script type="application/ld+json">\n${JSON.stringify(schema, null, 2)}\n  </script>`;
    html = html.replace('</head>', `${schemaTag}\n  </head>`);
  }

  // Inject pre-rendered initial body HTML into <div id="root">
  if (bodyHtml) {
    html = html.replace('<div id="root"></div>', `<div id="root">${bodyHtml}</div>`);
  }

  fs.writeFileSync(path.join(targetDir, 'index.html'), html, 'utf8');
}

console.log('⚡ Starting Opinar Static Pre-Rendering (SSG)...');
const startTime = Date.now();

// ========================================================
// 1. LOAD LEADERS DATA FIRST (FOR LINKING MESH)
// ========================================================
let leaders = [];
const cacheLocations = [
  path.join(CLIENT_DIR, 'src/data/leaders_cache.json'),
  path.join(CLIENT_DIR, '../server/data/leaders_cache.json')
];

for (const loc of cacheLocations) {
  if (fs.existsSync(loc)) {
    try {
      leaders = JSON.parse(fs.readFileSync(loc, 'utf8'));
      console.log(`📁 Loaded ${leaders.length} leaders from ${loc}`);
      break;
    } catch (e) {
      console.warn(`Could not read ${loc}:`, e.message);
    }
  }
}

// Index leaders by state & district for balanced internal PageRank linking mesh
const leadersByState = {};
const leadersByDistrict = {};
for (const leader of leaders) {
  if (!leader || !leader.state) continue;
  if (!leadersByState[leader.state]) leadersByState[leader.state] = [];
  leadersByState[leader.state].push(leader);
  if (leader.district) {
    const distKey = `${leader.state}::${leader.district}`;
    if (!leadersByDistrict[distKey]) leadersByDistrict[distKey] = [];
    leadersByDistrict[distKey].push(leader);
  }
}
const stateNames = Object.keys(leadersByState).sort();
console.log(`🗺️ Indexed leaders across ${stateNames.length} States & UTs for internal mesh linking.`);

const toStateSlug = (name) => {
  if (!name) return '';
  let s = String(name).replace(/_/g, ' ').trim();
  if (s.toLowerCase() === 'jammu & kashmir' || s.toLowerCase() === 'jammu and kashmir') return 'jammu-and-kashmir';
  return s.replace(/&/g, 'and').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
};

// Load Lok Sabha & State Assembly election metadata
let lokSabhaMeta = [];
let stateElectionMeta = [];
try {
  lokSabhaMeta = JSON.parse(fs.readFileSync(path.join(CLIENT_DIR, 'src/data/lok_sabha_metadata.json'), 'utf8'));
} catch (e) { console.warn('Could not load lok_sabha_metadata.json:', e.message); }
try {
  stateElectionMeta = JSON.parse(fs.readFileSync(path.join(CLIENT_DIR, 'src/data/state_elections_metadata.json'), 'utf8'));
} catch (e) { console.warn('Could not load state_elections_metadata.json:', e.message); }

// Group Lok Sabha elections by year descending
const lsByYear = {};
for (const d of lokSabhaMeta) {
  const y = d.year || d.Year;
  if (!y) continue;
  const total = d.totalSeats || d.total_seats || 543;
  if (!lsByYear[y] || (lsByYear[y].totalSeats || lsByYear[y].total_seats || 0) < total) {
    lsByYear[y] = d;
  }
}
const lsElections = Object.values(lsByYear).sort((a, b) => (b.year || b.Year) - (a.year || a.Year));

// Deduplicate State Assembly elections by (stateSlug, year)
const stateElecMap = {};
const stateElecYearsBySlug = {};
for (const d of stateElectionMeta) {
  const y = d.year || d.Year;
  const rawState = d.state || d.State;
  if (!y || !rawState) continue;
  const slug = toStateSlug(rawState);
  const key = `${slug}::${y}`;
  const total = d.totalSeats || d.total_seats || 0;
  if (!stateElecMap[key] || (stateElecMap[key].totalSeats || stateElecMap[key].total_seats || 0) < total) {
    stateElecMap[key] = { ...d, cleanState: rawState.replace(/_/g, ' ').trim(), cleanSlug: slug, year: y, total };
  }
}
const stateElections = Object.values(stateElecMap).sort((a, b) => b.year - a.year || a.cleanState.localeCompare(b.cleanState));
for (const se of stateElections) {
  if (!stateElecYearsBySlug[se.cleanSlug]) stateElecYearsBySlug[se.cleanSlug] = [];
  stateElecYearsBySlug[se.cleanSlug].push(se);
}

// ========================================================
// 2. CORE PLATFORM HUBS
// ========================================================

// Generate State Assembly Directory Links for /elections/state
const stateHubGridHtml = stateNames.map(st => {
  const stSlug = toStateSlug(st);
  const count = leadersByState[st].length;
  return `
    <a href="https://www.opinar.in/elections/state/${stSlug}" style="display: block; background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 14px 18px; text-decoration: none; color: #0a0a0a; transition: all 0.15s ease;">
      <div style="font-weight: 700; font-size: 15px; color: #0a0a0a; margin-bottom: 4px;">${st}</div>
      <div style="font-size: 13px; color: #73736e;">${count} Elected Representatives &rarr;</div>
    </a>`;
}).join('\n');

const lsYearsGridHtml = lsElections.map(d => {
  const y = d.year || d.Year;
  const total = d.totalSeats || d.total_seats || 543;
  const pw = d.partyWins || d.party_wins || {};
  const topP = Object.entries(pw).filter(([p]) => p !== 'Others').sort((a, b) => b[1] - a[1])[0];
  return `
    <a href="https://www.opinar.in/elections/lok-sabha/${y}" style="display: block; background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 14px 18px; text-decoration: none; color: #0a0a0a;">
      <div style="font-weight: 800; font-size: 18px; color: #0a0a0a;">Lok Sabha ${y}</div>
      <div style="font-size: 13px; color: #575753; margin-top: 4px;">${total} Seats${topP ? ` • Winner: ${escapeAttr(topP[0])} (${topP[1]})` : ''}</div>
    </a>`;
}).join('\n');

const coreRoutes = [
  {
    path: 'directory',
    title: 'Elected Representatives Directory: MPs, MLAs & Local Leaders | Opinar',
    description: 'Search and ask open questions to 4,100+ verified Indian Members of Parliament (MPs) and Legislative Assembly (MLAs). Track performance and election track records.',
    keywords: 'politician directory, Indian MPs, Indian MLAs, elected representatives, search MP by constituency, contact MLA online, ask politicians open questions, India leader tracker',
    canonical: 'https://www.opinar.in/directory',
    bodyHtml: `
      <div style="max-width: 1200px; margin: 0 auto; padding: 40px 24px; font-family: Georgia, serif;">
        <header style="background: #ffffff; border-top: 2px solid #0a0a0a; border-bottom: 4px double #0a0a0a; padding: 28px 0; margin-bottom: 24px;">
          <div style="font-family: monospace; font-size: 11px; font-weight: 700; color: #575753; text-transform: uppercase; letter-spacing: 0.14em; margin-bottom: 6px;">
            § Official Constituency Directory
          </div>
          <h1 style="font-size: 32px; font-weight: 800; color: #0a0a0a; margin: 0 0 10px 0;">
            Elected Representatives & Citizen Open Questions
          </h1>
          <p style="font-size: 15px; color: #3a3a38; margin: 0; line-height: 1.5;">
            Server-indexed performance metrics, verified citizen open questions, and constituency accountability statistics across 4,100+ Indian MPs and MLAs.
          </p>
        </header>
      </div>`
  },
  {
    path: 'elections',
    title: 'Indian Elections Intelligence (1952–2026): General, Assembly, Bypolls & Municipal | Opinar',
    description: 'Explore 70+ years of official Indian election returns across 543 Lok Sabha seats, 36 State Assemblies, high-stakes by-elections, and 62+ municipal corporations.',
    keywords: 'Indian election results, Lok Sabha elections 1952 to 2024, Vidhan Sabha state elections, by election tracker, municipal elections India, voter turnout, party seat tallies',
    canonical: 'https://www.opinar.in/elections',
    bodyHtml: `
      <div style="max-width: 1200px; margin: 0 auto; padding: 40px 24px; font-family: Georgia, serif;">
        <header style="background: #ffffff; color: #0a0a0a; border-top: 2px solid #0a0a0a; border-bottom: 4px double #0a0a0a; padding: 28px 0; margin-bottom: 24px;">
          <h1 style="font-size: 32px; font-weight: 800; margin: 0 0 10px 0;">Elections Intelligence Hub</h1>
          <p style="font-size: 15px; color: #3a3a38; margin: 0;">
            Track historical general elections, state assemblies, live by-elections, and municipal corporations across India from 1952 to 2026.
          </p>
        </header>
        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; margin-top: 24px;">
          <a href="https://www.opinar.in/elections/lok-sabha" style="background: #ffffff; border: 1px solid #c8c8c2; padding: 20px; text-decoration: none; color: #0a0a0a;">
            <h2 style="font-size: 18px; font-weight: 700; margin: 0 0 8px 0; color: #0a0a0a;">Lok Sabha General Elections</h2>
            <p style="font-size: 13px; color: #575753; margin: 0;">72 years of parliamentary results across all 543 constituencies from 1952 to 2024.</p>
          </a>
          <a href="https://www.opinar.in/elections/state" style="background: #ffffff; border: 1px solid #c8c8c2; padding: 20px; text-decoration: none; color: #0a0a0a;">
            <h2 style="font-size: 18px; font-weight: 700; margin: 0 0 8px 0; color: #0a0a0a;">State Vidhan Sabha Assemblies</h2>
            <p style="font-size: 13px; color: #575753; margin: 0;">Vidhan Sabha election trends and 4,100+ sitting MLAs across ${stateNames.length} States & UTs.</p>
          </a>
          <a href="https://www.opinar.in/elections/by-elections" style="background: #ffffff; border: 1px solid #c8c8c2; padding: 20px; text-decoration: none; color: #0a0a0a;">
            <h2 style="font-size: 18px; font-weight: 700; margin: 0 0 8px 0; color: #0a0a0a;">Live By-Election Radar</h2>
            <p style="font-size: 13px; color: #575753; margin: 0;">Live tracking of critical parliamentary and assembly by-polls across India.</p>
          </a>
        </div>
      </div>`
  },
  {
    path: 'elections/lok-sabha',
    title: 'Lok Sabha General Election Results (1952–2024): 543 Seats & Majorities | Opinar',
    description: 'Historical party tallies, winning candidate margins, vote shares, and prime ministerial government formations across all 18 Indian general elections since 1952.',
    keywords: 'Lok Sabha election results, Indian general elections 1952 to 2024, Lok Sabha party tally, parliamentary election winners, who won Lok Sabha majority, general election seat share India',
    canonical: 'https://www.opinar.in/elections/lok-sabha',
    bodyHtml: `
      <div style="max-width: 1200px; margin: 0 auto; padding: 40px 24px; font-family: Inter, sans-serif;">
        <nav aria-label="Breadcrumb" style="font-size: 13px; color: #73736e; margin-bottom: 20px;">
          <a href="https://www.opinar.in/" style="color: #0a0a0a; text-decoration: none;">Home</a> &gt; 
          <a href="https://www.opinar.in/elections" style="color: #0a0a0a; text-decoration: none;">Elections</a> &gt; 
          <span style="color: #0a0a0a; font-weight: 600;">Lok Sabha (1952–2024)</span>
        </nav>
        <header style="background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 28px; margin-bottom: 24px;">
          <h1 style="font-size: 30px; font-weight: 800; color: #0a0a0a; margin: 0 0 10px 0;">Lok Sabha General Elections (1952–2024)</h1>
          <p style="font-size: 15px; color: #575753; margin: 0; line-height: 1.6;">
            Explore comprehensive historical results across all 18 Indian General Elections. From the 1st Lok Sabha under Jawaharlal Nehru in 1952 to the 18th Lok Sabha under Narendra Modi in 2024.
          </p>
        </header>
        <h2 style="font-size: 20px; font-weight: 700; color: #0a0a0a; margin: 0 0 16px 0;">Browse All 18 General Elections by Year</h2>
        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px;">
          ${lsYearsGridHtml}
        </div>
      </div>`
  },
  {
    path: 'elections/state',
    title: 'State Assembly Election Results India (1952–2026): Vidhan Sabha Seat Breakdowns | Opinar',
    description: 'Historical and live Vidhan Sabha assembly election results across 36 Indian States and Union Territories. Interactive party seat share timelines since 1952.',
    keywords: 'State assembly election results, Vidhan Sabha election, state elections India, Vidhan Sabha party seats tally, state election winners, MLA list by state',
    canonical: 'https://www.opinar.in/elections/state',
    bodyHtml: `
      <div style="max-width: 1200px; margin: 0 auto; padding: 40px 24px; font-family: Inter, sans-serif;">
        <nav aria-label="Breadcrumb" style="font-size: 13px; color: #73736e; margin-bottom: 20px;">
          <a href="https://www.opinar.in/" style="color: #0a0a0a; text-decoration: none;">Home</a> &gt; 
          <a href="https://www.opinar.in/elections" style="color: #0a0a0a; text-decoration: none;">Elections</a> &gt; 
          <span style="color: #0a0a0a; font-weight: 600;">State Assemblies</span>
        </nav>
        <header style="background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 28px; margin-bottom: 24px;">
          <h1 style="font-size: 30px; font-weight: 800; color: #0a0a0a; margin: 0 0 10px 0;">State Legislative Assembly Elections (Vidhan Sabha)</h1>
          <p style="font-size: 15px; color: #575753; margin: 0; line-height: 1.6;">
            Interactive election archives and current elected MLAs across ${stateNames.length} Indian States & Union Territories. Select a state below to explore Vidhan Sabha historical margins and sitting representatives.
          </p>
        </header>
        <h2 style="font-size: 20px; font-weight: 700; color: #0a0a0a; margin: 0 0 16px 0;">Browse State Assemblies & Sitting MLAs</h2>
        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px;">
          ${stateHubGridHtml}
        </div>
      </div>`
  },
  {
    path: 'elections/by-elections',
    title: 'Live By-Election Radar India (2024–2026): Assembly & Lok Sabha Bypolls | Opinar',
    description: 'Live tracking of Indian by-elections, candidate nominations, voter turnouts, and margins across Wayanad, Karhal, Dausa, and key parliamentary and assembly seats.',
    keywords: 'by election results, bypoll results 2024, by elections India, assembly and parliamentary by-elections, live by-election tracker',
    canonical: 'https://www.opinar.in/elections/by-elections'
  },
  {
    path: 'elections/municipal',
    title: 'Municipal Election Results India (1952–2026): Mahanagar Palika, Wards & Mayors | Opinar',
    description: 'Explore municipal corporation and local body elections across Mumbai BMC, Delhi MCD, Kolkata KMC, and urban councils. Party majorities and ward standings.',
    keywords: 'municipal election results, mahanagar palika results, mcd delhi results 2022, bmc mumbai election 2017, kmc kolkata results, ghmc hyderabad',
    canonical: 'https://www.opinar.in/elections/municipal'
  },
  {
    path: 'elections/panchayats',
    title: 'Panchayati Raj & Zilla Parishad Elections India | Opinar',
    description: 'Explore India 3-tier Panchayati Raj system across Zilla Parishads, Panchayat Samitis, and Gram Panchayats by State & District on Opinar.',
    keywords: 'Panchayati Raj elections India, Zilla Parishad results, Gram Panchayat elections, Block Samiti rural governance India',
    canonical: 'https://www.opinar.in/elections/panchayats'
  },
  {
    path: 'elections/map',
    title: 'Interactive Electoral Map of India: 543 Lok Sabha PCs, States & Districts | Opinar',
    description: 'Click any Lok Sabha parliamentary seat, State Assembly, or District on Opinar interactive GeoJSON map to explore winners, vote margins, and historical results.',
    keywords: 'India election map interactive, Lok Sabha constituency map India, 543 seats map, India district electoral atlas',
    canonical: 'https://www.opinar.in/elections/map'
  },
  {
    path: 'parliament',
    title: 'Parliament & State Assembly Bills, Speeches & MLC Councils | Opinar',
    description: 'Track key Indian Parliament & State Assembly Bills, plain-language citizen impact summaries, notable MP speeches, and Vidhan Parishad MLC councils on Opinar.',
    keywords: 'Parliament bills India, Lok Sabha bills tracker, State Assembly bills, Vidhan Parishad MLC seats, Indian MP speeches',
    canonical: 'https://www.opinar.in/parliament'
  },
  {
    path: 'polls',
    title: 'Official Civic Polls & Citizen Opinion Surveys | Opinar',
    description: 'Participate in live voter sentiment polls, state election predictions, leadership approval ratings, and community civic surveys across India.',
    keywords: 'civic polls, opinion polls India, election survey, voter sentiment, live political polls India, leader approval rating',
    canonical: 'https://www.opinar.in/polls'
  },
  {
    path: 'insights',
    title: 'Political Insights, Video Reels & Ground Journalism | Opinar',
    description: 'Verified investigative reports, breaking campaign rallies, judicial observations, and state election progressions across India on Opinar.',
    keywords: 'political insights, Indian politics reels, election news, ground reports India, campaign rally coverage India',
    canonical: 'https://www.opinar.in/insights'
  },
  {
    path: 'privacy-policy',
    title: 'Privacy Policy & Terms of Service | Opinar',
    description: 'Learn how Opinar protects citizen privacy, secures public open questions, ensures anonymous civic voting, and transparently processes Indian election data.',
    keywords: 'Opinar privacy policy, civic platform terms, voter data privacy India',
    canonical: 'https://www.opinar.in/privacy-policy'
  }
];

// Write core routes and aliases
const electionAliases = coreRoutes
  .filter(r => r.path.startsWith('elections'))
  .map(r => ({
    ...r,
    path: r.path.replace(/^elections/, 'election')
  }));

const allCoreRoutes = [...coreRoutes, ...electionAliases];
for (const route of allCoreRoutes) {
  writeRoute(route.path, route);
}
console.log(`✅ Pre-rendered ${allCoreRoutes.length} core platform hubs (including /election aliases).`);

// ========================================================
// 3. DEDICATED STATE ASSEMBLY HUBS (PAGE RANK MESH)
// ========================================================
let stateHubCount = 0;
const stateUrlsForSitemap = [];

for (const stateName of stateNames) {
  const stateSlug = toStateSlug(stateName);
  const stateLeaders = leadersByState[stateName] || [];
  const stateCanonical = `https://www.opinar.in/elections/state/${stateSlug}`;
  stateUrlsForSitemap.push(stateCanonical);
  const stHistoryYears = stateElecYearsBySlug[stateSlug] || [];
  const stateYearsHtml = stHistoryYears.length > 0 ? `
      <h2 style="font-size: 20px; font-weight: 700; color: #0a0a0a; margin: 0 0 14px 0;">${escapeAttr(stateName)} Assembly Elections by Year</h2>
      <div style="display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 28px;">
        ${stHistoryYears.map(sy => `<a href="https://www.opinar.in/elections/state/${stateSlug}/${sy.year}" style="background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 8px 14px; font-size: 13px; font-weight: 700; color: #0a0a0a; text-decoration: none;">${sy.year} Results (${sy.total} seats)</a>`).join('')}
      </div>` : '';

  const stateMlaCardsHtml = stateLeaders.map(l => {
    const photo = l.profilePhoto || l.photoURL || 'https://www.opinar.in/og-image.jpg';
    const constLabel = l.constituency || 'Constituency';
    const party = l.party || 'Independent';
    return `
      <a href="https://www.opinar.in/directory/${l.id}" style="display: flex; gap: 12px; align-items: center; background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 12px 14px; text-decoration: none; color: inherit; transition: box-shadow 0.15s ease;">
        <img src="${photo}" alt="${l.name}" style="width: 44px; height: 44px; border-radius: 0px; object-fit: cover; border: 1px solid #c8c8c2; background: #f5f5f2;" onerror="this.src='https://www.opinar.in/og-image.jpg'" />
        <div style="min-width: 0; flex: 1;">
          <div style="font-weight: 700; font-size: 14px; color: #0a0a0a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${l.name}</div>
          <div style="font-size: 12px; color: #73736e; margin-top: 2px;">📍 ${constLabel}</div>
          <div style="display: inline-block; font-size: 10px; font-weight: 700; background: #0a0a0a; color: #ffffff; padding: 1px 6px; border-radius: 0px; margin-top: 4px;">${party}</div>
        </div>
      </a>`;
  }).join('\n');

  const stateHubBodyHtml = `
    <div style="max-width: 1200px; margin: 0 auto; padding: 40px 24px; font-family: Inter, -apple-system, sans-serif;">
      <nav aria-label="Breadcrumb" style="font-size: 13px; color: #73736e; margin-bottom: 20px;">
        <a href="https://www.opinar.in/" style="color: #0a0a0a; text-decoration: none;">Home</a> &gt; 
        <a href="https://www.opinar.in/elections" style="color: #0a0a0a; text-decoration: none;">Elections</a> &gt; 
        <a href="https://www.opinar.in/elections/state" style="color: #0a0a0a; text-decoration: none;">State Assembly</a> &gt; 
        <span style="color: #0a0a0a; font-weight: 600;">${stateName}</span>
      </nav>

      <header style="background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 28px; margin-bottom: 24px;">
        <div style="display: flex; gap: 8px; margin-bottom: 8px; flex-wrap: wrap;">
          <span style="background: #0a0a0a; color: #ffffff; padding: 2px 8px; border-radius: 0px; font-size: 11px; font-weight: 700;">Vidhan Sabha</span>
          <span style="background: #0a0a0a; color: #ffffff; padding: 2px 8px; border-radius: 0px; font-size: 11px; font-weight: 700;">${stateLeaders.length} Sitting MLAs</span>
        </div>
        <h1 style="font-size: 32px; font-weight: 800; color: #0a0a0a; margin: 0 0 10px 0;">${stateName} Vidhan Sabha Elections & Sitting MLAs</h1>
        <p style="font-size: 15px; color: #575753; margin: 0; line-height: 1.6;">
          Complete directory of ${stateLeaders.length} elected Members of Legislative Assembly (MLAs) representing ${stateName}. Explore constituency-level margins, legislative track records, and citizen debates.
        </p>
      </header>

      <h2 style="font-size: 20px; font-weight: 700; color: #0a0a0a; margin: 0 0 16px 0;">Sitting MLAs of ${stateName} (${stateLeaders.length})</h2>
      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 14px; margin-bottom: 32px;">
        ${stateMlaCardsHtml}
      </div>
      ${stateYearsHtml}

      <div style="background: #f5f5f2; border: 1px solid #c8c8c2; border-radius: 0px; padding: 24px; margin-top: 24px;">
        <h3 style="font-size: 17px; font-weight: 700; color: #0a0a0a; margin: 0 0 12px 0;">Frequently Asked Questions</h3>
        <div style="margin-bottom: 12px;">
          <strong style="font-size: 14px; color: #0a0a0a;">How many MLAs represent ${stateName}?</strong>
          <p style="font-size: 13.5px; color: #575753; margin: 4px 0 0 0;">There are ${stateLeaders.length} elected Legislative Assembly members representing constituencies across ${stateName}.</p>
        </div>
        <div>
          <strong style="font-size: 14px; color: #0a0a0a;">How can I view a representative's track record?</strong>
          <p style="font-size: 13.5px; color: #575753; margin: 4px 0 0 0;">Click on any representative card above to view verified election history, vote margins, assets, and citizen accountability questions on Opinar.</p>
        </div>
      </div>
    </div>`;

  const stateSchema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://www.opinar.in/" },
          { "@type": "ListItem", "position": 2, "name": "Elections", "item": "https://www.opinar.in/elections" },
          { "@type": "ListItem", "position": 3, "name": "State Assembly", "item": "https://www.opinar.in/elections/state" },
          { "@type": "ListItem", "position": 4, "name": stateName, "item": stateCanonical }
        ]
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          {
            "@type": "Question",
            "name": `How many MLAs represent ${stateName}?`,
            "acceptedAnswer": {
              "@type": "Answer",
              "text": `There are ${stateLeaders.length} elected Legislative Assembly members representing constituencies across ${stateName}.`
            }
          }
        ]
      }
    ]
  };

  writeRoute(`elections/state/${stateSlug}`, {
    title: `${stateName} Vidhan Sabha Elections & Sitting MLAs: Track Records & Results | Opinar`,
    description: `Explore ${stateName} Vidhan Sabha election results, historical party seat shares, and all ${stateLeaders.length} sitting MLAs representing ${stateName}. Ask verified citizen questions on Opinar.`,
    keywords: `${stateName} MLA list, ${stateName} Vidhan Sabha election, ${stateName} assembly results, sitting MLAs ${stateName}, who is MLA of ${stateName}, all MLAs ${stateName}`,
    canonical: stateCanonical,
    schema: stateSchema,
    bodyHtml: stateHubBodyHtml
  });

  // Write alias /election/state/[state]
  writeRoute(`election/state/${stateSlug}`, {
    title: `${stateName} Vidhan Sabha Elections & Sitting MLAs: Track Records & Results | Opinar`,
    description: `Explore ${stateName} Vidhan Sabha election results, historical party seat shares, and all ${stateLeaders.length} sitting MLAs representing ${stateName}. Ask verified citizen questions on Opinar.`,
    keywords: `${stateName} MLA list, ${stateName} Vidhan Sabha election, ${stateName} assembly results, sitting MLAs ${stateName}`,
    canonical: stateCanonical,
    schema: stateSchema,
    bodyHtml: stateHubBodyHtml
  });

  stateHubCount++;
}
console.log(`🏛️ Pre-rendered ${stateHubCount} dedicated State Assembly Hubs (with /election aliases).`);

// ========================================================
// 4. POLITICIAN PROFILES (4,110 REPRESENTATIVES)
// ========================================================
let leaderCount = 0;
for (const leader of leaders) {
  if (!leader || !leader.id || !leader.name) continue;

  const slug = leader.id;
  const name = leader.name;
  const party = leader.party || 'Independent';
  const constituency = leader.constituency || 'Constituency';
  const state = leader.state || 'India';
  const stateSlug = toStateSlug(state);
  const roleTag = leader.type === 'MP_LS' || leader.repType === 'MP' ? 'MP' : 'MLA';
  const portfolio = leader.portfolio || (roleTag === 'MP' ? 'Member of Parliament (Lok Sabha)' : 'Member of Legislative Assembly');
  const photo = leader.profilePhoto || leader.photoURL || 'https://www.opinar.in/og-image.jpg';

  // Non-truncated High-CTR Title (<= 60 chars, Front-Loaded Constituency)
  const shortParty = party.toUpperCase() === 'INDEPENDENT' ? 'IND' : party;
  const isGenericConst = !constituency || constituency === 'Constituency';
  const constClean = constituency.replace(/\s*\((SC|ST)\)\s*$/i, '').trim() || constituency;
  let title;
  if (isGenericConst) {
    const t = `${name} (${shortParty}) ${roleTag} | Opinar`;
    title = t.length <= 60 ? t : `${name} (${shortParty}) ${roleTag}`;
  } else {
    const t1 = `${constClean} ${roleTag}: ${name} (${shortParty}) | Opinar`;
    const t2 = `${constClean} ${roleTag}: ${name} (${shortParty})`;
    const t3 = `${constClean} ${roleTag}: ${name}`;
    title = t1.length <= 60 ? t1 : t2.length <= 60 ? t2 : t3.length <= 60 ? t3 : `${t3.slice(0, 57)}...`;
  }

  // Factual Direct-Answer Meta Description (<= 155 chars, zero awkward truncation)
  const statusLower = (leader.status || 'Active').toLowerCase();
  const standingLabel = statusLower === 'active' ? 'current' : statusLower === 'deceased' ? 'former' : statusLower;
  const ageSnippet = leader.age ? `, age ${leader.age}` : '';
  const yearSnippet = leader.electionYear ? ` (elected ${leader.electionYear})` : '';
  const eduSnippet = leader.education ? ` ${leader.education}.` : '';
  const fullWithEdu = isGenericConst
    ? `${name} (${shortParty}${ageSnippet}) represents ${state} as an elected ${roleTag}${yearSnippet}. View career & record on Opinar.`
    : `${name} (${shortParty}${ageSnippet}) is the ${standingLabel} ${roleTag} of ${constituency}, ${state}${yearSnippet}.${eduSnippet} View career & record on Opinar.`;
  const compactNoEdu = isGenericConst
    ? `${name} (${shortParty}${ageSnippet}) represents ${state} as an elected ${roleTag}${yearSnippet}. View profile on Opinar.`
    : `${name} (${shortParty}${ageSnippet}) is the ${standingLabel} ${roleTag} of ${constituency}, ${state}${yearSnippet}. View career & public record on Opinar.`;
  const description = fullWithEdu.length <= 155 ? fullWithEdu : compactNoEdu.length <= 155 ? compactNoEdu : `${compactNoEdu.slice(0, 152).replace(/\s+\S*$/, '')}.`;

  const keywords = `${constituency} ${roleTag}, ${roleTag} of ${constituency}, who is ${constituency} ${roleTag}, ${name}, ${name} ${party}, ${name} ${constituency}, ${name} MLA, ${name} MP, ${constituency} election result, ask question to ${name}, ${name} bio`;
  const canonical = `https://www.opinar.in/directory/${slug}`;

  // Balanced Internal PageRank Mesh: same-district peers + wrap-around state neighbors around this leader's index
  const statePool = leadersByState[state] || [];
  const selfIdx = statePool.findIndex(p => p.id === slug);
  const distKey = leader.district ? `${state}::${leader.district}` : null;
  const distPool = (distKey && leadersByDistrict[distKey]) ? leadersByDistrict[distKey].filter(p => p.id !== slug) : [];
  const peers = [];
  const seenPeerIds = new Set([slug]);

  for (const dp of distPool) {
    if (peers.length >= 3) break;
    if (!seenPeerIds.has(dp.id)) {
      peers.push(dp);
      seenPeerIds.add(dp.id);
    }
  }
  if (statePool.length > 1 && selfIdx !== -1) {
    for (let offset = 1; offset < statePool.length && peers.length < 7; offset++) {
      const candidate = statePool[(selfIdx + offset) % statePool.length];
      if (candidate && !seenPeerIds.has(candidate.id)) {
        peers.push(candidate);
        seenPeerIds.add(candidate.id);
      }
    }
  }

  const stateHubUrl = `https://www.opinar.in/elections/state/${stateSlug}`;
  const careerMilestones = Array.isArray(leader.careerTimeline) ? leader.careerTimeline : [];
  const latestMilestone = careerMilestones.length > 0 ? careerMilestones[careerMilestones.length - 1] : null;
  const bioFactsAnswer = [
    leader.age ? `Age: ${leader.age}` : null,
    leader.education ? `Education: ${leader.education}` : null,
    leader.district ? `District: ${leader.district}` : null,
    leader.electionYear ? `Elected: ${leader.electionYear}` : null
  ].filter(Boolean).join(' • ') || `${name} is an elected ${roleTag} from ${constituency}, ${state}.`;

  const faqEntries = [
    {
      q: `Who is the ${standingLabel} ${roleTag} of ${constituency}?`,
      a: `${name} (${party}) represents ${constituency} in ${state} as an elected ${roleTag}${leader.electionYear ? ` (elected in ${leader.electionYear})` : ''}.`
    },
    {
      q: `Which political party does ${name} belong to?`,
      a: latestMilestone?.description
        ? `${name} is affiliated with ${party} in ${state}. ${latestMilestone.description}`
        : `${name} is affiliated with ${party} in ${state}.`
    },
    {
      q: `What are ${name}'s key profile details?`,
      a: bioFactsAnswer
    },
    {
      q: `How can citizens ask an open question to ${name}?`,
      a: `You can submit a verified civic open question directly on ${name}'s profile page on Opinar to track responses and accountability.`
    }
  ];

  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Person",
        "name": name,
        "jobTitle": portfolio,
        "image": photo,
        "affiliation": {
          "@type": "Organization",
          "name": party
        },
        "address": {
          "@type": "PostalAddress",
          "addressLocality": leader.district || constituency,
          "addressRegion": state,
          "addressCountry": "IN"
        }
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          {
            "@type": "ListItem",
            "position": 1,
            "name": "Home",
            "item": "https://www.opinar.in/"
          },
          {
            "@type": "ListItem",
            "position": 2,
            "name": "Directory",
            "item": "https://www.opinar.in/directory"
          },
          {
            "@type": "ListItem",
            "position": 3,
            "name": state,
            "item": stateHubUrl
          },
          {
            "@type": "ListItem",
            "position": 4,
            "name": `${name} (${shortParty})`,
            "item": canonical
          }
        ]
      },
      {
        "@type": "FAQPage",
        "mainEntity": faqEntries.map(f => ({
          "@type": "Question",
          "name": f.q,
          "acceptedAnswer": {
            "@type": "Answer",
            "text": f.a
          }
        }))
      }
    ]
  };

  // Build balanced peer links HTML (district + neighboring state constituencies)
  const peerLinksHtml = peers.length > 0 ? `
    <section style="margin-top: 28px; padding-top: 20px; border-top: 1px solid #c8c8c2;">
      <h3 style="font-size: 16px; font-weight: 700; color: #0a0a0a; margin: 0 0 12px 0;">Nearby & Peer Representatives in ${escapeAttr(state)}</h3>
      <div style="display: flex; gap: 10px; flex-wrap: wrap;">
        ${peers.map(p => `<a href="https://www.opinar.in/directory/${p.id}" style="display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; background: #f5f5f2; border: 1px solid #c8c8c2; border-radius: 0px; text-decoration: none; color: #0a0a0a; font-size: 13px; font-weight: 600;">${escapeAttr(p.name)} (${escapeAttr(p.party || 'IND')}) - ${escapeAttr(p.constituency || 'Constituency')}</a>`).join('')}
      </div>
    </section>
  ` : '';

  // Key Profile Facts Grid
  const factItems = [
    { label: 'Constituency', value: constituency },
    leader.district ? { label: 'District', value: leader.district } : null,
    { label: 'State', value: state },
    { label: 'Party', value: party },
    { label: 'Role', value: `${roleTag} (${leader.chamber || 'Vidhan Sabha'})` },
    leader.electionYear ? { label: 'Election Year', value: leader.electionYear } : null,
    leader.termStart ? { label: 'Term Start', value: leader.termStart } : null,
    leader.age ? { label: 'Age', value: `${leader.age} yrs` } : null,
    leader.education ? { label: 'Education', value: leader.education } : null,
    leader.seatType ? { label: 'Seat Category', value: leader.seatType } : null
  ].filter(Boolean);

  const keyFactsHtml = `
    <section style="margin-top: 24px; background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 24px;">
      <h2 style="font-size: 18px; font-weight: 700; color: #0a0a0a; margin: 0 0 14px 0;">Verified Constituency & Profile Facts</h2>
      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 12px;">
        ${factItems.map(item => `
          <div style="background: #f5f5f2; border: 1px solid #c8c8c2; border-radius: 0px; padding: 10px 12px;">
            <div style="font-size: 11px; font-weight: 700; color: #73736e; text-transform: uppercase; letter-spacing: 0.04em;">${escapeAttr(item.label)}</div>
            <div style="font-size: 14px; font-weight: 700; color: #0a0a0a; margin-top: 2px;">${escapeAttr(item.value)}</div>
          </div>
        `).join('')}
      </div>
    </section>
  `;

  // Career Timeline HTML snippet (3,477+ leaders)
  const careerHtml = careerMilestones.length > 0 ? `
    <section style="margin-top: 24px; background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 24px;">
      <h2 style="font-size: 18px; font-weight: 700; color: #0a0a0a; margin: 0 0 16px 0;">Political Career & Election Timeline</h2>
      <div style="display: flex; flex-direction: column; gap: 14px;">
        ${careerMilestones.map(m => `
          <div style="border-left: 3px solid #0a0a0a; padding-left: 14px;">
            <div style="font-size: 12px; font-weight: 700; color: #0a0a0a;">${escapeAttr(m.year || '')}${m.place ? ` • ${escapeAttr(m.place)}` : ''}</div>
            <div style="font-size: 15px; font-weight: 700; color: #0a0a0a; margin-top: 2px;">${escapeAttr(m.title || '')}</div>
            ${m.description ? `<p style="font-size: 13.5px; color: #575753; margin: 4px 0 0 0; line-height: 1.5;">${escapeAttr(m.description)}</p>` : ''}
          </div>
        `).join('')}
      </div>
    </section>
  ` : '';

  // Election history table if available
  const timelineHtml = (leader.electionHistory && leader.electionHistory.length > 0) ? `
    <section style="margin-top: 24px; background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 24px;">
      <h2 style="font-size: 18px; font-weight: 700; color: #0a0a0a; margin: 0 0 16px 0;">Official Election Performance History</h2>
      <table style="width: 100%; border-collapse: collapse; font-size: 14px; text-align: left;">
        <thead>
          <tr style="border-bottom: 2px solid #c8c8c2; color: #73736e; font-size: 12px; text-transform: uppercase;">
            <th style="padding: 8px 12px;">Year</th>
            <th style="padding: 8px 12px;">Constituency</th>
            <th style="padding: 8px 12px;">Party</th>
            <th style="padding: 8px 12px;">Outcome</th>
            <th style="padding: 8px 12px;">Margin</th>
          </tr>
        </thead>
        <tbody>
          ${leader.electionHistory.map(eh => `
            <tr style="border-bottom: 1px solid #ecece8;">
              <td style="padding: 10px 12px; font-weight: 700; color: #0a0a0a;">${escapeAttr(eh.year || '—')}</td>
              <td style="padding: 10px 12px; color: #3a3a38;">${escapeAttr(eh.constituency || constituency)}</td>
              <td style="padding: 10px 12px; color: #3a3a38;">${escapeAttr(eh.party || party)}</td>
              <td style="padding: 10px 12px;"><span style="background: ${eh.outcome === 'Won' ? '#0a0a0a' : '#ecece8'}; color: ${eh.outcome === 'Won' ? '#ffffff' : '#3a3a38'}; border: 1px solid #0a0a0a; padding: 2px 8px; border-radius: 0px; font-size: 12px; font-weight: 700;">${escapeAttr(eh.outcome || 'Elected')}</span></td>
              <td style="padding: 10px 12px; color: #73736e;">${eh.margin ? `+${Number(eh.margin).toLocaleString('en-IN')} votes` : '—'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </section>
  ` : '';

  // FAQ HTML snippet for Rich Results
  const faqHtml = `
    <section style="margin-top: 24px; background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 24px;">
      <h2 style="font-size: 18px; font-weight: 700; color: #0a0a0a; margin: 0 0 16px 0;">Frequently Asked Questions about ${escapeAttr(name)}</h2>
      ${faqEntries.map((f, idx) => `
        <div style="${idx < faqEntries.length - 1 ? 'margin-bottom: 16px;' : ''}">
          <h3 style="font-size: 15px; font-weight: 600; color: #0a0a0a; margin: 0 0 4px 0;">${escapeAttr(f.q)}</h3>
          <p style="font-size: 14px; color: #575753; margin: 0; line-height: 1.5;">${escapeAttr(f.a)}</p>
        </div>
      `).join('')}
    </section>
  `;

  const bodyHtml = `
    <div style="max-width: 1000px; margin: 0 auto; padding: 32px 24px; font-family: Inter, -apple-system, sans-serif;">
      <nav aria-label="Breadcrumb" style="font-size: 13px; color: #73736e; margin-bottom: 20px;">
        <a href="https://www.opinar.in/" style="color: #0a0a0a; text-decoration: none;">Home</a> &gt; 
        <a href="https://www.opinar.in/directory" style="color: #0a0a0a; text-decoration: none;">Directory</a> &gt; 
        <a href="${stateHubUrl}" style="color: #0a0a0a; text-decoration: none;">${escapeAttr(state)}</a> &gt; 
        <span style="color: #0a0a0a; font-weight: 600;">${escapeAttr(name)}</span>
      </nav>

      <header style="background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 24px; margin-bottom: 24px; display: flex; gap: 20px; align-items: center; box-shadow: 0 2px 8px rgba(0,0,0,0.04);">
        <img src="${escapeAttr(photo)}" alt="${escapeAttr(name)}" style="width: 76px; height: 76px; border-radius: 0px; object-fit: cover; border: 1px solid #c8c8c2; background: #f5f5f2;" onerror="this.style.display='none'" />
        <div>
          <div style="display: flex; gap: 8px; margin-bottom: 6px; flex-wrap: wrap;">
            <span style="background: #0a0a0a; color: #ffffff; padding: 2px 8px; border-radius: 0px; font-size: 11px; font-weight: 700;">${escapeAttr(party)}</span>
            <span style="background: #0a0a0a; color: #ffffff; padding: 2px 8px; border-radius: 0px; font-size: 11px; font-weight: 700;">${roleTag}</span>
            <span style="background: #ecece8; color: #3a3a38; padding: 2px 8px; border-radius: 0px; font-size: 11px; font-weight: 600;">${escapeAttr(leader.chamber || 'Legislative Assembly')}</span>
            ${leader.status && leader.status !== 'Active' ? `<span style="background: #ecece8; color: #0a0a0a; border: 1px solid #0a0a0a; padding: 2px 8px; border-radius: 0px; font-size: 11px; font-weight: 700;">${escapeAttr(leader.status)}</span>` : ''}
          </div>
          ${leader.statusNote ? `<div style="background: #f5f5f2; border: 1px solid #c8c8c2; border-radius: 0px; padding: 8px 12px; margin-bottom: 8px; font-size: 13px; color: #3a3a38;"><strong>Status Note:</strong> ${escapeAttr(leader.statusNote)}</div>` : ''}
          <h1 style="font-size: 28px; font-weight: 800; color: #0a0a0a; margin: 0 0 4px 0;">${escapeAttr(name)}</h1>
          <p style="font-size: 14px; color: #73736e; margin: 0;">${escapeAttr(constituency)}, ${escapeAttr(state)} • ${escapeAttr(portfolio)}</p>
        </div>
      </header>

      <section style="background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 24px;">
        <h2 style="font-size: 18px; font-weight: 700; color: #0a0a0a; margin: 0 0 12px 0;">Political Track Record & Citizen Accountability</h2>
        <p style="font-size: 14.5px; color: #3a3a38; line-height: 1.6; margin: 0;">
          Verified profile of <strong>${escapeAttr(name)}</strong> (${escapeAttr(party)}), ${standingLabel} <strong>${roleTag}</strong> representing <strong>${escapeAttr(constituency)}</strong>${leader.district ? ` (${escapeAttr(leader.district)} district)` : ''}, <strong>${escapeAttr(state)}</strong>${leader.electionYear ? `, elected in ${escapeAttr(leader.electionYear)}` : ''}. Citizens and voters can inspect milestones, public records, and submit verified open questions on Opinar.
        </p>
      </section>

      ${keyFactsHtml}
      ${careerHtml}
      ${timelineHtml}
      ${faqHtml}
      ${peerLinksHtml}
    </div>`;

  writeRoute(`directory/${slug}`, {
    title,
    description,
    keywords,
    canonical,
    ogImage: photo,
    schema,
    bodyHtml
  });

  leaderCount++;
}

// ========================================================
// 5. YEAR-BY-YEAR ELECTION RESULT PAGES (LOK SABHA & STATES)
// ========================================================
const electionUrlsForSitemap = [];
let electionYearPageCount = 0;

function renderPartyTallyTable(partyWins, totalSeats) {
  const entries = Object.entries(partyWins || {})
    .filter(([, seats]) => seats > 0)
    .sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) return '';
  return `
    <section style="margin-top: 24px; background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 24px;">
      <h2 style="font-size: 18px; font-weight: 700; color: #0a0a0a; margin: 0 0 16px 0;">Party-Wise Seat Breakdown (${totalSeats} Total Seats)</h2>
      <table style="width: 100%; border-collapse: collapse; font-size: 14px; text-align: left;">
        <thead>
          <tr style="border-bottom: 2px solid #c8c8c2; color: #73736e; font-size: 12px; text-transform: uppercase;">
            <th style="padding: 8px 12px;">Rank</th>
            <th style="padding: 8px 12px;">Political Party</th>
            <th style="padding: 8px 12px;">Seats Won</th>
            <th style="padding: 8px 12px;">Seat Share</th>
          </tr>
        </thead>
        <tbody>
          ${entries.map(([p, s], idx) => `
            <tr style="border-bottom: 1px solid #ecece8;">
              <td style="padding: 10px 12px; color: #73736e; font-weight: 600;">#${idx + 1}</td>
              <td style="padding: 10px 12px; font-weight: 700; color: #0a0a0a;">${escapeAttr(p)}</td>
              <td style="padding: 10px 12px; font-weight: 700; color: #0a0a0a;">${s}</td>
              <td style="padding: 10px 12px; color: #575753;">${((s / Math.max(1, totalSeats)) * 100).toFixed(1)}%</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </section>`;
}

// 5A. Lok Sabha Year Pages (18 General Elections: 1952 - 2024)
for (const d of lsElections) {
  const y = d.year || d.Year;
  const total = d.totalSeats || d.total_seats || 543;
  const pw = d.partyWins || d.party_wins || {};
  const sortedParties = Object.entries(pw).filter(([p, s]) => s > 0 && p !== 'Others').sort((a, b) => b[1] - a[1]);
  const top3Str = sortedParties.slice(0, 3).map(([p, s]) => `${p} ${s}`).join(', ');
  const winnerParty = sortedParties[0]?.[0] || 'Leading Party';
  const winnerSeats = sortedParties[0]?.[1] || 0;

  const canonical = `https://www.opinar.in/elections/lok-sabha/${y}`;
  electionUrlsForSitemap.push({ url: canonical, priority: y >= 2014 ? '0.9' : '0.8' });

  const title = `Lok Sabha Results ${y}: Seats & Party Tally | Opinar`;
  const rawDesc = `${y} Lok Sabha election results (${total} seats): ${top3Str}. View full party seat breakdown, vote shares & constituency winners on Opinar.`;
  const description = rawDesc.length <= 155 ? rawDesc : `${rawDesc.slice(0, 152).replace(/\s+\S*$/, '')}.`;
  const keywords = `Lok Sabha election results ${y}, ${y} general election India, ${y} Lok Sabha party tally, ${y} election winner, ${y} parliament seats breakdown`;

  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://www.opinar.in/" },
          { "@type": "ListItem", "position": 2, "name": "Elections", "item": "https://www.opinar.in/elections" },
          { "@type": "ListItem", "position": 3, "name": "Lok Sabha", "item": "https://www.opinar.in/elections/lok-sabha" },
          { "@type": "ListItem", "position": 4, "name": `${y} Results`, "item": canonical }
        ]
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          {
            "@type": "Question",
            "name": `Which party won the most seats in the ${y} Lok Sabha election?`,
            "acceptedAnswer": { "@type": "Answer", "text": `${winnerParty} won the highest number of seats (${winnerSeats} out of ${total}) in the ${y} Indian General Election.` }
          },
          {
            "@type": "Question",
            "name": `What was the total seat count in Lok Sabha ${y}?`,
            "acceptedAnswer": { "@type": "Answer", "text": `A total of ${total} parliamentary constituencies were contested in the ${y} Lok Sabha General Election.` }
          }
        ]
      }
    ]
  };

  const otherLsYears = lsElections.filter(x => (x.year || x.Year) !== y).slice(0, 8);
  const bodyHtml = `
    <div style="max-width: 1000px; margin: 0 auto; padding: 32px 24px; font-family: Inter, -apple-system, sans-serif;">
      <nav aria-label="Breadcrumb" style="font-size: 13px; color: #73736e; margin-bottom: 20px;">
        <a href="https://www.opinar.in/" style="color: #0a0a0a; text-decoration: none;">Home</a> &gt; 
        <a href="https://www.opinar.in/elections" style="color: #0a0a0a; text-decoration: none;">Elections</a> &gt; 
        <a href="https://www.opinar.in/elections/lok-sabha" style="color: #0a0a0a; text-decoration: none;">Lok Sabha</a> &gt; 
        <span style="color: #0a0a0a; font-weight: 600;">${y} Results</span>
      </nav>
      <header style="background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 28px; margin-bottom: 24px;">
        <div style="font-size: 11px; font-weight: 800; color: #0a0a0a; text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 6px;">Indian General Election Archive</div>
        <h1 style="font-size: 30px; font-weight: 800; color: #0a0a0a; margin: 0 0 10px 0;">Lok Sabha General Election Results ${y}</h1>
        <p style="font-size: 15px; color: #575753; margin: 0; line-height: 1.6;">
          Verified national results for the <strong>${y} Lok Sabha General Election</strong> across <strong>${total}</strong> parliamentary seats${top3Str ? `: ${escapeAttr(top3Str)}` : ''}.
        </p>
      </header>
      ${renderPartyTallyTable(pw, total)}
      <section style="margin-top: 24px; background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 24px;">
        <h3 style="font-size: 16px; font-weight: 700; color: #0a0a0a; margin: 0 0 12px 0;">Other Lok Sabha General Elections</h3>
        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
          ${otherLsYears.map(o => `<a href="https://www.opinar.in/elections/lok-sabha/${o.year || o.Year}" style="padding: 6px 12px; background: #f5f5f2; border: 1px solid #c8c8c2; border-radius: 0px; text-decoration: none; color: #0a0a0a; font-weight: 700; font-size: 13px;">Lok Sabha ${o.year || o.Year}</a>`).join('')}
        </div>
      </section>
    </div>`;

  writeRoute(`elections/lok-sabha/${y}`, { title, description, keywords, canonical, schema, bodyHtml });
  writeRoute(`election/lok-sabha/${y}`, { title, description, keywords, canonical, schema, bodyHtml });
  electionYearPageCount += 2;
}

// 5B. State Assembly Year Pages (393 historical & current Vidhan Sabha elections)
for (const se of stateElections) {
  const { cleanState, cleanSlug, year: y, total } = se;
  const pw = se.partyWins || se.party_wins || {};
  const sortedParties = Object.entries(pw).filter(([p, s]) => s > 0 && p !== 'Others').sort((a, b) => b[1] - a[1]);
  const top3Str = sortedParties.slice(0, 3).map(([p, s]) => `${p} ${s}`).join(', ');
  const winnerParty = sortedParties[0]?.[0] || 'Leading Party';
  const winnerSeats = sortedParties[0]?.[1] || 0;

  const stateCanonical = `https://www.opinar.in/elections/state/${cleanSlug}`;
  const canonical = `${stateCanonical}/${y}`;
  electionUrlsForSitemap.push({ url: canonical, priority: y >= 2021 ? '0.9' : '0.7' });

  const t1 = `${cleanState} Election Results ${y}: Seats | Opinar`;
  const t2 = `${cleanState} Results ${y}: Seat Tally | Opinar`;
  const title = t1.length <= 60 ? t1 : t2.length <= 60 ? t2 : `${cleanState} Vidhan Sabha ${y}`;
  const rawDesc = `${y} ${cleanState} Vidhan Sabha election results (${total} seats): ${top3Str || 'complete seat breakdown'}. View party tally & sitting MLAs on Opinar.`;
  const description = rawDesc.length <= 155 ? rawDesc : `${rawDesc.slice(0, 152).replace(/\s+\S*$/, '')}.`;
  const keywords = `${cleanState} election results ${y}, ${cleanState} Vidhan Sabha ${y}, ${cleanState} assembly seats ${y}, who won ${cleanState} ${y} election, ${cleanState} MLA list ${y}`;

  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://www.opinar.in/" },
          { "@type": "ListItem", "position": 2, "name": "Elections", "item": "https://www.opinar.in/elections" },
          { "@type": "ListItem", "position": 3, "name": cleanState, "item": stateCanonical },
          { "@type": "ListItem", "position": 4, "name": `${y} Results`, "item": canonical }
        ]
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          {
            "@type": "Question",
            "name": `Which party won the ${y} ${cleanState} Assembly election?`,
            "acceptedAnswer": { "@type": "Answer", "text": `${winnerParty} won ${winnerSeats} out of ${total} seats in the ${y} ${cleanState} Vidhan Sabha election.` }
          },
          {
            "@type": "Question",
            "name": `How many Vidhan Sabha seats were in ${cleanState} in ${y}?`,
            "acceptedAnswer": { "@type": "Answer", "text": `The ${y} ${cleanState} Legislative Assembly election covered ${total} constituencies.` }
          }
        ]
      }
    ]
  };

  const siblingYears = (stateElecYearsBySlug[cleanSlug] || []).filter(o => o.year !== y).slice(0, 10);
  const stLeaders = (leadersByState[cleanState] || leadersByState[cleanState === 'Jammu & Kashmir' ? 'Jammu and Kashmir' : cleanState] || []).slice(0, 8);
  const bodyHtml = `
    <div style="max-width: 1000px; margin: 0 auto; padding: 32px 24px; font-family: Inter, -apple-system, sans-serif;">
      <nav aria-label="Breadcrumb" style="font-size: 13px; color: #73736e; margin-bottom: 20px;">
        <a href="https://www.opinar.in/" style="color: #0a0a0a; text-decoration: none;">Home</a> &gt; 
        <a href="https://www.opinar.in/elections" style="color: #0a0a0a; text-decoration: none;">Elections</a> &gt; 
        <a href="https://www.opinar.in/elections/state" style="color: #0a0a0a; text-decoration: none;">State Assembly</a> &gt; 
        <a href="${stateCanonical}" style="color: #0a0a0a; text-decoration: none;">${escapeAttr(cleanState)}</a> &gt; 
        <span style="color: #0a0a0a; font-weight: 600;">${y}</span>
      </nav>
      <header style="background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 28px; margin-bottom: 24px;">
        <div style="font-size: 11px; font-weight: 800; color: #0a0a0a; text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 6px;">State Legislative Assembly Archive</div>
        <h1 style="font-size: 30px; font-weight: 800; color: #0a0a0a; margin: 0 0 10px 0;">${escapeAttr(cleanState)} Assembly Election Results ${y}</h1>
        <p style="font-size: 15px; color: #575753; margin: 0; line-height: 1.6;">
          Official party-wise seat tally for the <strong>${y} ${escapeAttr(cleanState)} Vidhan Sabha election</strong> (${total} seats)${top3Str ? `: ${escapeAttr(top3Str)}` : ''}.
        </p>
      </header>
      ${renderPartyTallyTable(pw, total)}
      ${siblingYears.length > 0 ? `
        <section style="margin-top: 24px; background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 24px;">
          <h3 style="font-size: 16px; font-weight: 700; color: #0a0a0a; margin: 0 0 12px 0;">Other ${escapeAttr(cleanState)} Elections</h3>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            ${siblingYears.map(o => `<a href="https://www.opinar.in/elections/state/${cleanSlug}/${o.year}" style="padding: 6px 12px; background: #f5f5f2; border: 1px solid #c8c8c2; border-radius: 0px; text-decoration: none; color: #0a0a0a; font-weight: 700; font-size: 13px;">${escapeAttr(cleanState)} ${o.year}</a>`).join('')}
          </div>
        </section>` : ''}
      ${stLeaders.length > 0 ? `
        <section style="margin-top: 24px; background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 24px;">
          <h3 style="font-size: 16px; font-weight: 700; color: #0a0a0a; margin: 0 0 12px 0;">Current Sitting MLAs of ${escapeAttr(cleanState)}</h3>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            ${stLeaders.map(l => `<a href="https://www.opinar.in/directory/${l.id}" style="padding: 6px 12px; background: #f5f5f2; border: 1px solid #c8c8c2; border-radius: 0px; text-decoration: none; color: #0a0a0a; font-weight: 600; font-size: 13px;">${escapeAttr(l.name)} (${escapeAttr(l.party || 'IND')}) - ${escapeAttr(l.constituency || '')}</a>`).join('')}
          </div>
        </section>` : ''}
    </div>`;

  writeRoute(`elections/state/${cleanSlug}/${y}`, { title, description, keywords, canonical, schema, bodyHtml });
  writeRoute(`election/state/${cleanSlug}/${y}`, { title, description, keywords, canonical, schema, bodyHtml });
  electionYearPageCount += 2;
}
console.log(`🗳️ Pre-rendered ${electionYearPageCount} year-by-year Lok Sabha & State Assembly pages.`);

// ========================================================
// 6. WAVE 1 LOK SABHA CONSTITUENCY HUBS (ENRICHED SSG, ~544 SEATS)
// ========================================================
let wave1ConstituencyCount = 0;
const wave1UrlsForSitemap = [];
const geArchivePath = path.join(CLIENT_DIR, '../server/data/constituencies_archive/ge_constituencies.json.gz');

if (fs.existsSync(geArchivePath)) {
  try {
    const geMap = JSON.parse(zlib.gunzipSync(fs.readFileSync(geArchivePath)).toString('utf8'));
    const allGeRecs = Object.values(geMap);
    const normAlphaLocal = (txt) => String(txt || '').replace(/\s*\((sc|st|gen|bl)\)\s*/gi, '').replace(/&/g, 'and').toLowerCase().replace(/[^a-z0-9]/g, '');

    // Index all historical cycles per (stateSlug + normSeat)
    const historyBySeatKey = new Map();
    const stateTurnoutsByStateYear = new Map();
    const seatsByState2019 = new Map();

    for (const r of allGeRecs) {
      const seatAlpha = normAlphaLocal(r.c);
      const seatKey = `${r.ss}::${seatAlpha}`;
      if (!historyBySeatKey.has(seatKey)) historyBySeatKey.set(seatKey, []);
      historyBySeatKey.get(seatKey).push(r);

      const syKey = `${r.ss}::${r.y}`;
      if (!stateTurnoutsByStateYear.has(syKey)) stateTurnoutsByStateYear.set(syKey, []);
      if (Number(r.tp) > 0) stateTurnoutsByStateYear.get(syKey).push(Number(r.tp));

      if (r.y === 2019) {
        if (!seatsByState2019.has(r.ss)) seatsByState2019.set(r.ss, []);
        seatsByState2019.get(r.ss).push(r);
      }
    }

    // Index leaders by normalized constituency & name for internal links
    const leaderBySeatState = new Map();
    const leaderByNameAlpha = new Map();
    for (const l of leaders) {
      if (!l || !l.id) continue;
      if (l.constituency && l.state) {
        leaderBySeatState.set(`${toStateSlug(l.state)}::${normAlphaLocal(l.constituency)}`, l);
      }
      if (l.name) leaderByNameAlpha.set(normAlphaLocal(l.name), l);
    }

    const wave1Recs = allGeRecs.filter(r => r.y === 2019);
    for (const rec of wave1Recs) {
      const stateSlug = rec.ss;
      const seatSlug = rec.cs;
      const canonical = `https://www.opinar.in/elections/lok-sabha/2019/${stateSlug}/${seatSlug}`;
      wave1UrlsForSitemap.push(canonical);

      const cands = rec.cands || [];
      const winner = cands[0];
      const runnerUp = cands[1];
      const seatAlpha = normAlphaLocal(rec.c);
      const seatHistory = [...(historyBySeatKey.get(`${stateSlug}::${seatAlpha}`) || [])].sort((a, b) => b.y - a.y);
      const prevRec = seatHistory.find(h => h.y < 2019) || null;
      const prevParty = prevRec?.cands?.[0]?.p || null;
      const flipped = Boolean(prevParty && winner?.p && prevParty.toUpperCase() !== winner.p.toUpperCase());

      let streak = 0;
      if (winner?.p) {
        for (const h of seatHistory) {
          if ((h.cands?.[0]?.p || '').toUpperCase() === winner.p.toUpperCase()) streak += 1;
          else break;
        }
      }

      const syTurnouts = stateTurnoutsByStateYear.get(`${stateSlug}::2019`) || [];
      const stateAvg = syTurnouts.length ? (syTurnouts.reduce((a, b) => a + b, 0) / syTurnouts.length).toFixed(2) : null;
      const turnoutDelta = stateAvg && Number(rec.tp) > 0 ? (Number(rec.tp) - Number(stateAvg)).toFixed(2) : null;

      const notaCand = cands.find(c => String(c.p || c.n || '').toUpperCase() === 'NOTA');
      const notaMarginNote = notaCand && notaCand.v > 0 && rec.m > 0 && notaCand.v > rec.m
        ? ` Notably, NOTA (${Number(notaCand.v).toLocaleString()} votes) exceeded the winning margin of ${Number(rec.m).toLocaleString()}.`
        : '';

      const narrative = winner
        ? `${winner.n} (${winner.p}) won the 2019 Lok Sabha election from ${rec.c} (${rec.s}) with ${Number(winner.v || 0).toLocaleString()} votes (${winner.pct || '—'}%)${runnerUp ? `, defeating ${runnerUp.n} (${runnerUp.p}) by ${Number(rec.m || 0).toLocaleString()} votes` : ''}.${prevRec ? (flipped ? ` The constituency flipped from ${prevParty} (${prevRec.y}) to ${winner.p}.` : ` ${winner.p} held the seat (${streak} consecutive cycle${streak > 1 ? 's' : ''}).`) : ''}${turnoutDelta !== null ? ` Turnout was ${rec.tp}% (${Number(turnoutDelta) >= 0 ? `+${turnoutDelta}%` : `${turnoutDelta}%`} vs ${rec.s} average of ${stateAvg}%).` : ''}${notaMarginNote}`
        : `Official 2019 Lok Sabha election returns for ${rec.c} (${rec.s}).`;

      const matchedLeader =
        leaderBySeatState.get(`${stateSlug}::${seatAlpha}`) ||
        (winner?.n ? leaderByNameAlpha.get(normAlphaLocal(winner.n)) : null);

      const adjSeats = (seatsByState2019.get(stateSlug) || [])
        .filter(x => x.cs !== seatSlug)
        .slice(0, 6);

      const isKalyan2019 = stateSlug === 'maharashtra' && seatSlug === 'kalyan';
      const rawTitle = isKalyan2019
        ? 'Kalyan Election Result 2026 (KDMC) & 2019 LS | Opinar'
        : `${rec.c} Lok Sabha Result 2019: ${winner ? `${winner.n} (${winner.p})` : 'Winner'} | Opinar`;
      const title = rawTitle.length <= 64 ? rawTitle : `${rec.c} Election Result 2019 | Opinar`;
      const rawDesc = isKalyan2019
        ? `KDMC 2026 final result (SHS 53, BJP 50, SS-UBT 11) and Kalyan Lok Sabha 2019 winner ${winner ? `${winner.n} (${winner.p}, +${Number(rec.m || 0).toLocaleString()} margin)` : 'return'}. History & turnout.`
        : `${winner ? `${winner.n} (${winner.p})` : 'Candidate'} won ${rec.c}, ${rec.s} in 2019 by ${Number(rec.m || 0).toLocaleString()} votes. Full candidates table, past winners (1952–2019) & constituency pulse on Opinar.`;
      const description = rawDesc.length <= 155 ? rawDesc : `${rawDesc.slice(0, 152).replace(/\s+\S*$/, '')}.`;
      const keywords = isKalyan2019
        ? 'kalyan result today election, kdmc election result 2026, kalyan lok sabha result 2019, shrikant shinde kalyan 2019'
        : `${rec.c} election result 2019, ${rec.c} Lok Sabha result, who won ${rec.c}, ${winner?.n || ''} ${rec.c}, ${rec.s} Lok Sabha seats`;

      const faqItems = [
        ...(isKalyan2019 ? [{
          "@type": "Question",
          "name": "Who won the KDMC 2026 municipal election in Kalyan-Dombivli?",
          "acceptedAnswer": { "@type": "Answer", "text": "In the 2026 Kalyan-Dombivli Municipal Corporation (KDMC) election across 122 seats, SHS won 53 seats, BJP won 50, SS(UBT) 11, MNS 5, INC 2, and NCP(SP) 1. Harshali Chaudhari-Thavil (SHS) became Mayor." }
        }] : []),
        {
          "@type": "Question",
          "name": `Who won the ${rec.c} Lok Sabha election in 2019?`,
          "acceptedAnswer": { "@type": "Answer", "text": `${winner ? winner.n : 'The winner'} (${winner ? winner.p : 'Party'}) won ${rec.c} (${rec.s}) in 2019 with ${Number(winner?.v || 0).toLocaleString()} votes (${winner?.pct || '—'}%).` }
        },
        {
          "@type": "Question",
          "name": `What was the victory margin in ${rec.c} in 2019?`,
          "acceptedAnswer": { "@type": "Answer", "text": `The margin in ${rec.c} was ${Number(rec.m || 0).toLocaleString()} votes${runnerUp ? ` against ${runnerUp.n} (${runnerUp.p})` : ''}.` }
        },
        {
          "@type": "Question",
          "name": `How many votes were cast in ${rec.c} (2019)?`,
          "acceptedAnswer": { "@type": "Answer", "text": `${Number(rec.tv || 0).toLocaleString()} total votes were polled in ${rec.c}${rec.tp ? ` (${rec.tp}% voter turnout)` : ''}.` }
        }
      ];

      const schema = {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://www.opinar.in/" },
              { "@type": "ListItem", "position": 2, "name": "Lok Sabha 2019", "item": "https://www.opinar.in/elections/lok-sabha/2019" },
              { "@type": "ListItem", "position": 3, "name": rec.s, "item": `https://www.opinar.in/elections/state/${stateSlug}` },
              { "@type": "ListItem", "position": 4, "name": rec.c, "item": canonical }
            ]
          },
          { "@type": "FAQPage", "mainEntity": faqItems }
        ]
      };

      const bodyHtml = `
        <div style="max-width: 1020px; margin: 0 auto; padding: 32px 24px; font-family: Inter, -apple-system, sans-serif;">
          <nav aria-label="Breadcrumb" style="font-size: 13px; color: #73736e; margin-bottom: 16px;">
            <a href="https://www.opinar.in/" style="color: #0a0a0a; text-decoration: none;">Home</a> &gt;
            <a href="https://www.opinar.in/elections/lok-sabha/2019" style="color: #0a0a0a; text-decoration: none;">Lok Sabha 2019</a> &gt;
            <a href="https://www.opinar.in/elections/state/${stateSlug}" style="color: #0a0a0a; text-decoration: none;">${escapeAttr(rec.s)}</a> &gt;
            <span style="color: #0a0a0a; font-weight: 600;">${escapeAttr(rec.c)}</span>
          </nav>
          <header style="background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 24px; margin-bottom: 20px;">
            <div style="font-size: 11px; font-weight: 800; color: #0a0a0a; text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 6px;">Lok Sabha 2019 • ${escapeAttr(rec.s)}</div>
            <h1 style="font-size: 30px; font-weight: 800; color: #0a0a0a; margin: 0 0 12px 0;">${escapeAttr(rec.c)} Election Result (2019)</h1>
            <p style="font-size: 14.5px; color: #3a3a38; margin: 0; line-height: 1.6;">${escapeAttr(narrative)}</p>
          </header>
          ${matchedLeader ? `
          <section style="background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 16px 20px; margin-bottom: 20px;">
            <strong>Tracked Representative:</strong>
            <a href="https://www.opinar.in/directory/${escapeAttr(matchedLeader.id)}" style="color: #0a0a0a; font-weight: 700; text-decoration: none; margin-left: 8px;">${escapeAttr(matchedLeader.name)} (${escapeAttr(matchedLeader.party || 'IND')}) → View Scorecard &amp; Ask Question</a>
          </section>` : ''}
          <section style="background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 20px; margin-bottom: 20px;">
            <h2 style="font-size: 18px; font-weight: 700; color: #0a0a0a; margin: 0 0 12px 0;">Candidate-Wise Votes (2019)</h2>
            <table style="width: 100%; border-collapse: collapse; font-size: 14px; text-align: left;">
              <thead><tr style="border-bottom: 2px solid #c8c8c2; color: #73736e;"><th style="padding: 8px 10px;">Pos</th><th style="padding: 8px 10px;">Candidate</th><th style="padding: 8px 10px;">Party</th><th style="padding: 8px 10px; text-align: right;">Votes</th><th style="padding: 8px 10px; text-align: right;">Share</th></tr></thead>
              <tbody>
                ${cands.map((c, idx) => `<tr style="border-bottom: 1px solid #ecece8;"><td style="padding: 8px 10px;">#${c.pos || idx + 1}</td><td style="padding: 8px 10px; font-weight: ${idx === 0 ? '700' : '400'};">${escapeAttr(c.n)}</td><td style="padding: 8px 10px;">${escapeAttr(c.p)}</td><td style="padding: 8px 10px; text-align: right;">${Number(c.v || 0).toLocaleString()}</td><td style="padding: 8px 10px; text-align: right;">${c.pct !== undefined && c.pct !== null ? `${c.pct}%` : '—'}</td></tr>`).join('')}
              </tbody>
            </table>
          </section>
          ${seatHistory.length > 1 ? `
          <section style="background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 20px; margin-bottom: 20px;">
            <h2 style="font-size: 18px; font-weight: 700; color: #0a0a0a; margin: 0 0 12px 0;">Past Winners Timeline (${escapeAttr(rec.c)})</h2>
            <table style="width: 100%; border-collapse: collapse; font-size: 13.5px; text-align: left;">
              <thead><tr style="border-bottom: 2px solid #c8c8c2; color: #73736e;"><th style="padding: 8px 10px;">Year</th><th style="padding: 8px 10px;">Winner</th><th style="padding: 8px 10px;">Party</th><th style="padding: 8px 10px; text-align: right;">Margin</th></tr></thead>
              <tbody>
                ${seatHistory.map(h => `<tr style="border-bottom: 1px solid #ecece8;"><td style="padding: 8px 10px;"><a href="https://www.opinar.in/elections/lok-sabha/${h.y}/${h.ss}/${h.cs}" style="color: #0a0a0a; font-weight: 700; text-decoration: none;">${h.y}</a></td><td style="padding: 8px 10px;">${escapeAttr(h.cands?.[0]?.n || '—')}</td><td style="padding: 8px 10px;">${escapeAttr(h.cands?.[0]?.p || '—')}</td><td style="padding: 8px 10px; text-align: right;">${Number(h.m || 0).toLocaleString()}</td></tr>`).join('')}
              </tbody>
            </table>
          </section>` : ''}
          <section style="background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 20px; margin-bottom: 20px;">
            <h2 style="font-size: 18px; font-weight: 700; color: #0a0a0a; margin: 0 0 12px 0;">Frequently Asked Questions</h2>
            ${faqItems.map(q => `<div style="margin-bottom: 10px;"><h3 style="font-size: 14.5px; margin: 0 0 4px 0;">${escapeAttr(q.name)}</h3><p style="font-size: 13.5px; color: #575753; margin: 0;">${escapeAttr(q.acceptedAnswer.text)}</p></div>`).join('')}
          </section>
          ${adjSeats.length > 0 ? `
          <section style="background: #ffffff; border: 1px solid #c8c8c2; border-radius: 0px; padding: 20px;">
            <h3 style="font-size: 16px; font-weight: 700; color: #0a0a0a; margin: 0 0 10px 0;">More ${escapeAttr(rec.s)} Lok Sabha Seats (2019)</h3>
            <div style="display: flex; flex-wrap: wrap; gap: 8px;">
              ${adjSeats.map(a => `<a href="https://www.opinar.in/elections/lok-sabha/2019/${a.ss}/${a.cs}" style="padding: 6px 12px; background: #f5f5f2; border: 1px solid #c8c8c2; border-radius: 0px; text-decoration: none; color: #0a0a0a; font-size: 13px;">${escapeAttr(a.c)} (${escapeAttr(a.cands?.[0]?.p || '')})</a>`).join('')}
            </div>
          </section>` : ''}
        </div>`;

      writeRoute(`elections/lok-sabha/2019/${stateSlug}/${seatSlug}`, { title, description, keywords, canonical, schema, bodyHtml });
      wave1ConstituencyCount++;
    }
    console.log(`🏛️ Pre-rendered ${wave1ConstituencyCount} Wave 1 enriched Lok Sabha constituency pages (2019).`);
  } catch (err) {
    console.warn('⚠️ Wave 1 constituency SSG warning:', err.message);
  }
}

// Generate sitemap-states.xml, sitemap-elections.xml & sitemap-constituencies-wave1.xml
const todayIso = new Date().toISOString().split('T')[0];
const sitemapStatesXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${stateUrlsForSitemap.map(u => `  <url>
    <loc>${u}</loc>
    <lastmod>${todayIso}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>`).join('\n')}
</urlset>`;

const sitemapElectionsXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${electionUrlsForSitemap.map(item => `  <url>
    <loc>${item.url}</loc>
    <lastmod>${todayIso}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>${item.priority}</priority>
  </url>`).join('\n')}
</urlset>`;

const publicStatesSitemap = path.join(CLIENT_DIR, 'public/sitemap-states.xml');
const distStatesSitemap = path.join(DIST_DIR, 'sitemap-states.xml');
fs.writeFileSync(publicStatesSitemap, sitemapStatesXml, 'utf8');
if (fs.existsSync(DIST_DIR)) {
  fs.writeFileSync(distStatesSitemap, sitemapStatesXml, 'utf8');
}

const publicElectionsSitemap = path.join(CLIENT_DIR, 'public/sitemap-elections.xml');
const distElectionsSitemap = path.join(DIST_DIR, 'sitemap-elections.xml');
fs.writeFileSync(publicElectionsSitemap, sitemapElectionsXml, 'utf8');
if (fs.existsSync(DIST_DIR)) {
  fs.writeFileSync(distElectionsSitemap, sitemapElectionsXml, 'utf8');
}

const sitemapWave1Xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${wave1UrlsForSitemap.map(u => `  <url>
    <loc>${u}</loc>
    <lastmod>${todayIso}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>`).join('\n')}
</urlset>`;

const publicWave1Sitemap = path.join(CLIENT_DIR, 'public/sitemap-constituencies-wave1.xml');
const distWave1Sitemap = path.join(DIST_DIR, 'sitemap-constituencies-wave1.xml');
fs.writeFileSync(publicWave1Sitemap, sitemapWave1Xml, 'utf8');
if (fs.existsSync(DIST_DIR)) {
  fs.writeFileSync(distWave1Sitemap, sitemapWave1Xml, 'utf8');
}
console.log(`🗺️ Generated sitemap-states.xml (${stateUrlsForSitemap.length}), sitemap-elections.xml (${electionUrlsForSitemap.length}) & sitemap-constituencies-wave1.xml (${wave1UrlsForSitemap.length}).`);

// ========================================================
// 6. WAVE 2: ALL 543 LOK SABHA 2024 PAGES + LATEST STATE SITEMAP
// ========================================================
const ls2024Urls = [];
let ls2024Count = 0;
try {
  const geArchivePath2 = path.resolve(CLIENT_DIR, '../server/data/constituencies_archive/ge_constituencies.json.gz');
  if (fs.existsSync(geArchivePath2)) {
    const geMap2 = JSON.parse(zlib.gunzipSync(fs.readFileSync(geArchivePath2)).toString('utf8'));
    const allRecs2 = Object.values(geMap2);
    const seats2024 = allRecs2.filter(r => r.y === 2024);
    for (const rec of seats2024) {
      const stateSlug = rec.ss || toStateSlug(rec.s);
      const seatSlug = rec.cs || toStateSlug(rec.c);
      const canonical = `https://www.opinar.in/elections/lok-sabha/2024/${stateSlug}/${seatSlug}`;
      ls2024Urls.push(canonical);
      const cands = rec.cands || [];
      const w = cands[0];
      const ru = cands[1];
      const isKalyan2024 = stateSlug === 'maharashtra' && seatSlug === 'kalyan';
      const rawTitle = isKalyan2024
        ? 'Kalyan Election Result 2026 (KDMC) & 2024 LS | Opinar'
        : `${rec.c} Lok Sabha Result 2024: ${w ? `${w.n} (${w.p})` : 'Winner'} | Opinar`;
      const title = rawTitle.length <= 64 ? rawTitle : `${rec.c} Election Result 2024 | Opinar`;
      const description = isKalyan2024
        ? `KDMC 2026 final result (SHS 53, BJP 50, SS-UBT 11) and Kalyan Lok Sabha 2024 winner ${w?.n || 'Dr. Shrikant Eknath Shinde'} (${w?.p || 'SHS'}, +${Number(rec.m || 0).toLocaleString()} margin).`
        : (rec.uncontested
            ? `${w?.n || 'Candidate'} (${w?.p || 'BJP'}) won ${rec.c} (${rec.s}) uncontested in Lok Sabha 2024.`
            : `${w ? `${w.n} (${w.p})` : 'Winner'} won ${rec.c} (${rec.s}) in 2024 by ${Number(rec.m || 0).toLocaleString()} votes${rec.tp ? ` (${rec.tp}% turnout)` : ''}. Electors, candidates & history on Opinar.`);
      const schema = {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://www.opinar.in/" },
              { "@type": "ListItem", "position": 2, "name": "Lok Sabha 2024", "item": "https://www.opinar.in/elections/lok-sabha/2024" },
              { "@type": "ListItem", "position": 3, "name": rec.s, "item": `https://www.opinar.in/elections/state/${stateSlug}` },
              { "@type": "ListItem", "position": 4, "name": rec.c, "item": canonical }
            ]
          },
          {
            "@type": "FAQPage",
            "mainEntity": [
              {
                "@type": "Question",
                "name": `Who won the ${rec.c} Lok Sabha election in 2024?`,
                "acceptedAnswer": { "@type": "Answer", "text": `${w?.n || 'Winner'} (${w?.p || 'Party'}) won ${rec.c} (${rec.s}) in 2024 with ${Number(w?.v || 0).toLocaleString()} votes${w?.pct ? ` (${w.pct}%)` : ''}.` }
              },
              {
                "@type": "Question",
                "name": `What was the victory margin in ${rec.c} in 2024?`,
                "acceptedAnswer": { "@type": "Answer", "text": rec.uncontested ? `${rec.c} was won uncontested.` : `The victory margin was ${Number(rec.m || 0).toLocaleString()} votes${ru ? ` against ${ru.n} (${ru.p})` : ''}.` }
              }
            ]
          }
        ]
      };
      const bodyHtml = `
        <div style="max-width: 1020px; margin: 0 auto; padding: 28px 24px; font-family: Inter, -apple-system, sans-serif;">
          <h1>${escapeAttr(rec.c)} Lok Sabha Result (2024) — ${escapeAttr(rec.s)}</h1>
          <p>${escapeAttr(description)}</p>
          ${rec.el ? `<p>Registered Electors: ${Number(rec.el).toLocaleString()} | Valid Votes: ${Number(rec.tv || 0).toLocaleString()}${rec.tp ? ` | Turnout: ${rec.tp}%` : ''}</p>` : ''}
        </div>`;
      writeRoute(`elections/lok-sabha/2024/${stateSlug}/${seatSlug}`, {
        title,
        description: description.slice(0, 155),
        keywords: `${rec.c} election result 2024, ${rec.c} Lok Sabha 2024, ${w?.n || ''} ${rec.c}, ${rec.s} MP list`,
        canonical,
        schema,
        bodyHtml
      });
      ls2024Count++;
    }
    console.log(`🗳️ Pre-rendered ${ls2024Count} Lok Sabha 2024 constituency pages.`);
  }
} catch (err) {
  console.warn('⚠️ Lok Sabha 2024 SSG warning:', err.message);
}

const sitemapLs2024Xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${ls2024Urls.map(u => `  <url>
    <loc>${u}</loc>
    <lastmod>${todayIso}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.85</priority>
  </url>`).join('\n')}
</urlset>`;
fs.writeFileSync(path.join(CLIENT_DIR, 'public/sitemap-ls-2024.xml'), sitemapLs2024Xml, 'utf8');
if (fs.existsSync(DIST_DIR)) fs.writeFileSync(path.join(DIST_DIR, 'sitemap-ls-2024.xml'), sitemapLs2024Xml, 'utf8');

// Latest 2023-2026 State Assembly seats sitemap
const aeLatestUrls = [];
try {
  const aeDir2 = path.resolve(CLIENT_DIR, '../server/data/constituencies_archive/ae_by_state');
  if (fs.existsSync(aeDir2)) {
    for (const f of fs.readdirSync(aeDir2)) {
      if (!f.endsWith('.json.gz')) continue;
      const stMap = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(aeDir2, f))).toString('utf8'));
      const recs = Object.values(stMap);
      const countsByYear = {};
      for (const r of recs) countsByYear[r.y] = (countsByYear[r.y] || 0) + 1;
      const fullYears = Object.entries(countsByYear).filter(([, c]) => c >= 15).map(([y]) => Number(y)).sort((a, b) => b - a);
      const latestYr = fullYears[0];
      if (!latestYr || latestYr < 2020) continue;
      for (const r of recs) {
        if (r.y === latestYr) {
          aeLatestUrls.push(`https://www.opinar.in/elections/state/${r.ss}/${r.y}/${r.cs}`);
        }
      }
    }
  }
} catch (err) {
  console.warn('⚠️ Assembly latest sitemap warning:', err.message);
}

const sitemapAeLatestXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${aeLatestUrls.map(u => `  <url>
    <loc>${u}</loc>
    <lastmod>${todayIso}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.75</priority>
  </url>`).join('\n')}
</urlset>`;
fs.writeFileSync(path.join(CLIENT_DIR, 'public/sitemap-assembly-latest.xml'), sitemapAeLatestXml, 'utf8');
if (fs.existsSync(DIST_DIR)) fs.writeFileSync(path.join(DIST_DIR, 'sitemap-assembly-latest.xml'), sitemapAeLatestXml, 'utf8');

// Update sitemap_index.xml with all segmented sitemaps + today's lastmod
const sitemapIndexEntries = [
  'sitemap-core.xml',
  'sitemap-states.xml',
  'sitemap-elections.xml',
  'sitemap-ls-2024.xml',
  'sitemap-assembly-latest.xml',
  'sitemap-constituencies-wave1.xml',
  'sitemap-leaders-top.xml',
  'sitemap-leaders-all.xml'
];
const sitemapIndexXml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapIndexEntries.map(name => `  <sitemap>
    <loc>https://www.opinar.in/${name}</loc>
    <lastmod>${todayIso}</lastmod>
  </sitemap>`).join('\n')}
</sitemapindex>`;
fs.writeFileSync(path.join(CLIENT_DIR, 'public/sitemap_index.xml'), sitemapIndexXml, 'utf8');
if (fs.existsSync(DIST_DIR)) fs.writeFileSync(path.join(DIST_DIR, 'sitemap_index.xml'), sitemapIndexXml, 'utf8');
console.log(`🗺️ Generated sitemap-ls-2024.xml (${ls2024Urls.length}), sitemap-assembly-latest.xml (${aeLatestUrls.length}) & updated sitemap_index.xml.`);

const duration = ((Date.now() - startTime) / 1000).toFixed(2);
console.log(`🎉 SSG Pre-Rendering Complete! Generated ${allCoreRoutes.length + (stateHubCount * 2) + leaderCount + electionYearPageCount + wave1ConstituencyCount + ls2024Count} static HTML files in ${duration}s.`);
