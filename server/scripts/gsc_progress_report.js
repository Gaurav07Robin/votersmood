import { getGscClient, DEFAULT_SITE_URL } from '../utils/gsc.js';

async function generateProgressReport() {
  const sc = getGscClient();
  const siteUrl = DEFAULT_SITE_URL;

  console.log('====================================================');
  console.log('   GOOGLE SEARCH CONSOLE PROGRESS REPORT (OPINAR.IN)');
  console.log('====================================================\n');

  // GSC data typically has a 2-3 day lag
  const today = new Date();
  const endDate = new Date(today.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]; // e.g. 2026-11-27
  const startDate30 = new Date(today.getTime() - 32 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  // 1. Daily Trend over the last 30 days
  console.log(`--- 1. DAILY SEARCH PERFORMANCE TREND (${startDate30} to ${endDate}) ---`);
  const dailyRes = await sc.searchanalytics.query({
    siteUrl,
    requestBody: {
      startDate: startDate30,
      endDate: endDate,
      dimensions: ['date']
    }
  });

  const dailyRows = dailyRes.data.rows || [];
  dailyRows.sort((a, b) => a.keys[0].localeCompare(b.keys[0]));
  console.table(dailyRows.map(r => ({
    date: r.keys[0],
    clicks: r.clicks,
    impressions: r.impressions,
    ctr: (r.ctr * 100).toFixed(2) + '%',
    position: r.position.toFixed(1)
  })));

  // Calculate Pre vs Post deployment performance (Nov 20 was deployment date)
  const preDeploy = dailyRows.filter(r => r.keys[0] < '2026-11-20');
  const postDeploy = dailyRows.filter(r => r.keys[0] >= '2026-11-20');

  const sumStats = (rows) => {
    const clicks = rows.reduce((acc, r) => acc + (r.clicks || 0), 0);
    const impressions = rows.reduce((acc, r) => acc + (r.impressions || 0), 0);
    const avgPos = rows.length ? (rows.reduce((acc, r) => acc + (r.position || 0), 0) / rows.length).toFixed(1) : 0;
    const avgCtr = impressions ? ((clicks / impressions) * 100).toFixed(2) + '%' : '0.00%';
    return { days: rows.length, clicks, impressions, avgCtr, avgPos };
  };

  console.log('\n--- 2. COMPARISON: BEFORE VS AFTER NOV 20 OPTIMIZATIONS ---');
  console.log('Before Nov 20:', sumStats(preDeploy));
  console.log('After Nov 20 (Recent Period):', sumStats(postDeploy));

  // 3. Top Ranking Queries in the Post-Deploy Period
  console.log('\n--- 3. TOP QUERIES (Post-Deployment: Nov 20 - Nov 27) ---');
  const queriesRes = await sc.searchanalytics.query({
    siteUrl,
    requestBody: {
      startDate: '2026-11-20',
      endDate: endDate,
      dimensions: ['query'],
      rowLimit: 25
    }
  });
  const qRows = queriesRes.data.rows || [];
  if (qRows.length === 0) {
    console.log('No individual query rows recorded yet in post-deploy window.');
  } else {
    console.table(qRows.map(r => ({
      query: r.keys[0],
      clicks: r.clicks,
      impressions: r.impressions,
      ctr: (r.ctr * 100).toFixed(2) + '%',
      position: r.position.toFixed(1)
    })));
  }

  // 4. Top Pages in the Post-Deploy Period
  console.log('\n--- 4. TOP PAGES (Post-Deployment: Nov 20 - Nov 27) ---');
  const pagesRes = await sc.searchanalytics.query({
    siteUrl,
    requestBody: {
      startDate: '2026-11-20',
      endDate: endDate,
      dimensions: ['page'],
      rowLimit: 25
    }
  });
  const pageRows = pagesRes.data.rows || [];
  if (pageRows.length === 0) {
    console.log('No individual page rows recorded yet in post-deploy window.');
  } else {
    console.table(pageRows.map(r => ({
      page: r.keys[0].replace('https://www.opinar.in', ''),
      clicks: r.clicks,
      impressions: r.impressions,
      ctr: (r.ctr * 100).toFixed(2) + '%',
      position: r.position.toFixed(1)
    })));
  }

  // 5. Sitemap Status
  console.log('\n--- 5. SITEMAP INDEXING & HEALTH STATUS ---');
  const sitemapsRes = await sc.sitemaps.list({ siteUrl });
  const sitemaps = sitemapsRes.data.sitemap || [];
  sitemaps.forEach(s => {
    console.log(`- Sitemap: ${s.path}`);
    console.log(`  Last Submitted: ${s.lastSubmitted}`);
    console.log(`  Last Downloaded: ${s.lastDownloaded}`);
    console.log(`  Status: ${s.hasErrors ? 'ERRORS' : (s.hasWarnings ? 'WARNINGS' : 'SUCCESSFUL (0 errors)')}`);
    if (s.contents) {
      s.contents.forEach(c => {
        console.log(`  Contents: type=${c.type}, submitted=${c.submitted}, indexed=${c.indexed || 0}`);
      });
    }
  });

  // 6. Live Index Inspection on Core Landing Pages
  console.log('\n--- 6. LIVE GOOGLE INDEX INSPECTION ON KEY URLS ---');
  const testUrls = [
    'https://www.opinar.in/',
    'https://www.opinar.in/elections',
    'https://www.opinar.in/directory',
    'https://www.opinar.in/directory/narendra-modi',
    'https://www.opinar.in/directory/priyanka-gandhi-vadra',
    'https://www.opinar.in/directory/shaila-rani-rawat'
  ];

  for (const u of testUrls) {
    try {
      const insp = await sc.urlInspection.index.inspect({
        requestBody: { inspectionUrl: u, siteUrl }
      });
      const idx = insp.data.inspectionResult?.indexStatusResult;
      console.log(`[${u.replace('https://www.opinar.in', '') || '/'}]`);
      console.log(`   Verdict: ${idx?.verdict || 'NEUTRAL'}`);
      console.log(`   Coverage: ${idx?.coverageState || 'UNKNOWN'}`);
      console.log(`   Last Crawled: ${idx?.lastCrawlTime || 'Not yet crawled'}`);
      console.log(`   Google Canonical: ${idx?.googleCanonical || 'None'}`);
    } catch (e) {
      console.log(`[${u}] inspection error: ${e.message}`);
    }
  }

  console.log('\n====================================================');
  console.log('   PROGRESS REPORT COMPLETE                          ');
  console.log('====================================================');
}

generateProgressReport().catch(err => {
  console.error('Progress report failed:', err);
  process.exit(1);
});
