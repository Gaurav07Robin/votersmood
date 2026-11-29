import { google } from 'googleapis';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const KEY_FILE = path.join(__dirname, '../config/gsc-service-account.json');
const PROJECT_ID = 'allsarkarijobs-515313';

// High-Priority Target URLs for Instant Google Bot Crawling & Indexing
const DEFAULT_URLS = [
  // 1. Core Platform Hubs
  'https://www.opinar.in/',
  'https://www.opinar.in/elections',
  'https://www.opinar.in/elections/state',
  'https://www.opinar.in/elections/lok-sabha',
  'https://www.opinar.in/directory',
  
  // 2. High-Traffic State Assembly Hubs
  'https://www.opinar.in/elections/state/maharashtra',
  'https://www.opinar.in/elections/state/telangana',
  'https://www.opinar.in/elections/state/uttar-pradesh',
  'https://www.opinar.in/elections/state/karnataka',
  'https://www.opinar.in/elections/state/tamil-nadu',
  'https://www.opinar.in/elections/state/delhi',
  'https://www.opinar.in/elections/state/bihar',
  'https://www.opinar.in/elections/state/west-bengal',
  'https://www.opinar.in/elections/state/rajasthan',
  'https://www.opinar.in/elections/state/gujarat',

  // 3. High-Impression Verified Representatives (GSC Top Queries)
  'https://www.opinar.in/directory/chinta-prabhakar', // #1 in GSC Impressions (Sangareddy MLA)
  'https://www.opinar.in/directory/savitri-jindal',   // #1 in GSC Clicks (Hisar MLA)
  'https://www.opinar.in/directory/narendra-modi',
  'https://www.opinar.in/directory/rahul-gandhi',
  'https://www.opinar.in/directory/eknath-shinde',
  'https://www.opinar.in/directory/devendra-fadnavis',
  'https://www.opinar.in/directory/a-revanth-reddy',
  'https://www.opinar.in/directory/yogi-adityanath',
  'https://www.opinar.in/directory/nitish-kumar',
  'https://www.opinar.in/directory/m-k-stalin',
  'https://www.opinar.in/directory/siddaramaiah',
  'https://www.opinar.in/directory/arvind-kejriwal'
];

async function run() {
  console.log('⚡ Initializing Google Indexing API (Web Search Push)...');

  // Check custom URL arguments
  const args = process.argv.slice(2);
  const targets = args.length > 0 ? args : DEFAULT_URLS;

  const auth = new google.auth.GoogleAuth({
    keyFile: KEY_FILE,
    scopes: ['https://www.googleapis.com/auth/indexing']
  });

  const indexing = google.indexing({ version: 'v3', auth });

  console.log(`📋 Queued ${targets.length} target URLs for instant indexing notification.`);

  let successCount = 0;
  let apiBlocked = false;

  for (let i = 0; i < targets.length; i++) {
    const url = targets[i];
    process.stdout.write(`[${i + 1}/${targets.length}] Notifying Google of ${url}... `);

    try {
      const res = await indexing.urlNotifications.publish({
        requestBody: {
          url: url,
          type: 'URL_UPDATED'
        }
      });

      console.log(`✅ Success (Notified: ${res.data.urlNotificationMetadata?.latestUpdate?.notifyTime || 'OK'})`);
      successCount++;
    } catch (err) {
      console.log(`❌ Failed`);

      if (err.message && err.message.includes('has not been used in project')) {
        apiBlocked = true;
        console.error(`\n🚨 GOOGLE INDEXING API IS NOT YET ENABLED IN GOOGLE CLOUD CONSOLE!`);
        console.error(`Project: ${PROJECT_ID}`);
        console.error(`👉 Enable it with 1 click here:`);
        console.error(`   https://console.cloud.google.com/apis/library/indexing.googleapis.com?project=${PROJECT_ID}\n`);
        break;
      } else if (err.code === 403) {
        console.error(`   Permission error: ${err.message}`);
        if (err.errors) console.error(JSON.stringify(err.errors, null, 2));
      } else {
        console.error(`   Error (${err.code}): ${err.message}`);
      }
    }
  }

  console.log(`\n======================================================`);
  if (apiBlocked) {
    console.log(`⚠️ Status: Action Required from User`);
    console.log(`Please open: https://console.cloud.google.com/apis/library/indexing.googleapis.com?project=${PROJECT_ID}`);
    console.log(`Click the blue "Enable" button, then re-run this script.`);
  } else {
    console.log(`🎉 Finished! Successfully pushed ${successCount} URLs to Google Web Search Indexing crawler.`);
  }
  console.log(`======================================================\n`);
}

run();
