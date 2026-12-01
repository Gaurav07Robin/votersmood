import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getDb } from '../config/firebase-admin.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SERVER_CACHE = path.join(__dirname, '../data/leaders_cache.json');
const CLIENT_CACHE = path.join(__dirname, '../../client/src/data/leaders_cache.json');
const GEO_PATH = path.join(__dirname, '../data/geography.json');

async function run() {
  const geo = JSON.parse(fs.readFileSync(GEO_PATH, 'utf8'));
  const tsGeo = geo.find(x => x.name === 'Telangana');
  if (!tsGeo) throw new Error('Telangana not found in geography.json');

  // Build normalized constituency -> district map
  const constToDist = {};
  for (const [dist, arr] of Object.entries(tsGeo.districts)) {
    for (const item of arr) {
      const name = typeof item === 'string' ? item : (item.name || item.constituency || '');
      const norm = name.toLowerCase().replace(/\s*\([^)]*\)/g, '').replace(/[^a-z0-9]/g, '');
      constToDist[norm] = dist;
    }
  }

  const leaders = JSON.parse(fs.readFileSync(SERVER_CACHE, 'utf8'));
  const updatedRecords = [];

  for (const l of leaders) {
    const isMisassignedTs = l.state === 'Andhra Pradesh' && String(l.electionYear) === '2023';
    const isExistingTs = l.state === 'Telangana';

    if (isMisassignedTs || isExistingTs) {
      let changed = false;
      const patch = {};

      if (l.state !== 'Telangana') {
        l.state = 'Telangana';
        patch.state = 'Telangana';
        changed = true;
      }

      if (l.constituency === 'Secunderabad Cantt. (SC') {
        l.constituency = 'Secunderabad Cantt. (SC)';
        patch.constituency = 'Secunderabad Cantt. (SC)';
        changed = true;
      }

      const normConst = (l.constituency || '').toLowerCase().replace(/\s*\([^)]*\)/g, '').replace(/[^a-z0-9]/g, '');
      const realDist = constToDist[normConst];
      if (realDist && l.district !== realDist) {
        l.district = realDist;
        patch.district = realDist;
        changed = true;
      }

      if (changed) {
        updatedRecords.push({ id: l.id, patch });
      }
    }
  }

  console.log(`Updated ${updatedRecords.length} Telangana leader records in memory.`);

  // Write both cache files cleanly
  const serialized = JSON.stringify(leaders, null, 2);
  fs.writeFileSync(SERVER_CACHE, serialized, 'utf8');
  fs.writeFileSync(CLIENT_CACHE, serialized, 'utf8');
  console.log('Saved updated leaders_cache.json to server and client.');

  // Update Firestore via Admin SDK
  const db = await getDb();
  const batch = db.batch();
  for (const rec of updatedRecords) {
    if (!rec.id) continue;
    batch.set(db.collection('leaders').doc(rec.id), rec.patch, { merge: true });
  }
  await batch.commit();
  console.log(`Synced ${updatedRecords.length} updates to Cloud Firestore.`);
  process.exit(0);
}

run().catch(err => {
  console.error('Failed:', err);
  process.exit(1);
});
