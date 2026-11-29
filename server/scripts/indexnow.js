import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HOST = 'www.opinar.in';
const KEY = 'e7b8a1c94d2f4019a86b3e5d0f12c34a';
const KEY_LOCATION = `https://${HOST}/${KEY}.txt`;

async function run() {
  console.log('⚡ Initializing IndexNow Broadcast for Opinar...');
  console.log(`🔑 Host: ${HOST}`);
  console.log(`🔑 Key: ${KEY}`);
  console.log(`🔑 Key Location: ${KEY_LOCATION}`);

  // 1. Gather all URLs
  const urlList = [
    `https://${HOST}/`,
    `https://${HOST}/directory`,
    `https://${HOST}/elections`,
    `https://${HOST}/elections/state`,
    `https://${HOST}/elections/lok-sabha`,
    `https://${HOST}/elections/by-elections`,
    `https://${HOST}/elections/municipal`,
    `https://${HOST}/polls`,
    `https://${HOST}/insights`
  ];

  // Load leaders cache
  const cachePath = path.join(__dirname, '../data/leaders_cache.json');
  if (fs.existsSync(cachePath)) {
    try {
      const leaders = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
      console.log(`📁 Loaded ${leaders.length} leaders from cache.`);

      // Add state hubs
      const states = new Set();
      leaders.forEach(l => {
        if (l.state) states.add(l.state);
      });
      for (const st of states) {
        const slug = st.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        urlList.push(`https://${HOST}/elections/state/${slug}`);
      }
      console.log(`🏛️ Added ${states.size} State Assembly Hubs.`);

      // Add all leader profiles
      for (const l of leaders) {
        if (l && l.id) {
          urlList.push(`https://${HOST}/directory/${l.id}`);
        }
      }
    } catch (e) {
      console.warn('Could not read leaders cache:', e.message);
    }
  }

  console.log(`📋 Total URLs queued for IndexNow: ${urlList.length}`);

  // Batch URLs (IndexNow accepts up to 10,000 URLs per call)
  const BATCH_SIZE = 10000;
  for (let i = 0; i < urlList.length; i += BATCH_SIZE) {
    const chunk = urlList.slice(i, i + BATCH_SIZE);
    const payload = {
      host: HOST,
      key: KEY,
      keyLocation: KEY_LOCATION,
      urlList: chunk
    };

    console.log(`\n🚀 Submitting batch of ${chunk.length} URLs to api.indexnow.org...`);
    try {
      const res = await fetch('https://api.indexnow.org/indexnow', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8'
        },
        body: JSON.stringify(payload)
      });

      console.log(`HTTP Status: ${res.status} ${res.statusText}`);
      if (res.status === 200 || res.status === 202) {
        console.log(`✅ Success! IndexNow accepted ${chunk.length} URLs. Bing, Yahoo, DuckDuckGo & search partners notified.`);
      } else {
        const text = await res.text();
        console.warn(`⚠️ Response: ${text || 'No body returned'}`);
      }
    } catch (err) {
      console.error('❌ IndexNow submission error:', err.message);
    }

    // Also ping Bing endpoint directly as recommended
    console.log(`🚀 Submitting batch of ${chunk.length} URLs to www.bing.com/indexnow...`);
    try {
      const resBing = await fetch('https://www.bing.com/indexnow', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8'
        },
        body: JSON.stringify(payload)
      });

      console.log(`Bing HTTP Status: ${resBing.status} ${resBing.statusText}`);
      if (resBing.status === 200 || resBing.status === 202) {
        console.log(`✅ Bing confirmed receipt of ${chunk.length} URLs.`);
      } else {
        const text = await resBing.text();
        console.warn(`⚠️ Bing Response: ${text || 'No body returned'}`);
      }
    } catch (err) {
      console.error('❌ Bing IndexNow submission error:', err.message);
    }
  }

  console.log('\n🎉 IndexNow protocol execution finished.');
}

run();
