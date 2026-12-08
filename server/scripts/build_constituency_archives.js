import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createGunzip, gzipSync } from 'zlib';
import { parse } from 'csv-parse';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GE_PATH = path.join(__dirname, '../data/historical_elections/TCPD_GE_All_States_2026-9-8.csv/All_States_GE.csv');
const AE_URL = 'https://raw.githubusercontent.com/tcpd/tcpd-ld-data-archive/main/downloads/All_States/All_States_AE.csv.gz';
const OUT_DIR = path.join(__dirname, '../data/constituencies_archive');

const normSlug = (text) => String(text || '')
  .replace(/_/g, ' ')
  .replace(/&/g, 'and')
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '');

async function processStream(stream, label) {
  const map = new Map();
  const years = new Set();

  const parser = stream.pipe(parse({ columns: true, skip_empty_lines: true, relax_quotes: true }));
  for await (const row of parser) {
    const rawState = (row.State_Name || row.state || '').replace(/_/g, ' ').trim();
    const year = parseInt(row.Year || row.year, 10);
    const rawConst = (row.Constituency_Name || row.constituency || '').trim();
    const candName = (row.Candidate || row.candidate || '').trim();
    if (!rawState || !year || !rawConst || !candName) continue;

    years.add(year);
    const sSlug = normSlug(rawState);
    const cSlug = normSlug(rawConst);
    const pollNo = parseInt(row.Poll_No || '0', 10) || 0;
    // Use stateSlug_year_constituencySlug (prefer Poll_No = 0 general election unless only bypoll exists)
    const key = `${sSlug}_${year}_${cSlug}`;

    let entry = map.get(key);
    if (!entry) {
      entry = {
        s: rawState,
        ss: sSlug,
        y: year,
        c: rawConst,
        cs: cSlug,
        pollNo,
        tv: parseInt(row.Valid_Votes, 10) || 0,
        m: parseInt(row.Margin, 10) || 0,
        tp: parseFloat(row.Turnout_Percentage) || null,
        cands: []
      };
      map.set(key, entry);
    }

    // If general election row arrives after a bypoll or vice versa, keep general election (pollNo === 0) or higher pollNo? Keep general (pollNo === 0) if same key, or store latest bypoll if general didn't exist; Wait: if Poll_No === 0 and entry.pollNo > 0, reset; if Poll_No > 0 and entry.pollNo === 0, skip (unless Panaji 2019 which is a bypoll pollNo=1!)
    if (entry.pollNo !== pollNo) {
      if (pollNo === 0 && entry.pollNo > 0) {
        // Prefer main election over earlier accidental pollNo
        entry.pollNo = 0;
        entry.tv = parseInt(row.Valid_Votes, 10) || 0;
        entry.m = parseInt(row.Margin, 10) || 0;
        entry.cands = [];
      } else if (pollNo > entry.pollNo && entry.pollNo > 0) {
        // Take latest bypoll if multiple bypolls
        entry.pollNo = pollNo;
        entry.tv = parseInt(row.Valid_Votes, 10) || 0;
        entry.m = parseInt(row.Margin, 10) || 0;
        entry.cands = [];
      } else {
        continue;
      }
    }

    const votes = parseInt(row.Votes, 10) || 0;
    const pos = parseInt(row.Position, 10) || 99;
    const pct = parseFloat(row.Vote_Share_Percentage) || 0;

    entry.cands.push({
      n: candName,
      p: (row.Party || 'IND').trim(),
      v: votes,
      pos,
      pct
    });
  }

  // Finalize: sort candidates, compute missing total_votes / pct / margin, keep Top 8
  const records = {};
  for (const [key, e] of map.entries()) {
    e.cands.sort((a, b) => a.pos - b.pos || b.v - a.v);
    if (!e.tv) {
      e.tv = e.cands.reduce((s, c) => s + c.v, 0);
    }
    if (!e.m && e.cands.length >= 2) {
      e.m = Math.max(0, e.cands[0].v - e.cands[1].v);
    }
    e.cands = e.cands.slice(0, 8).map((c, idx) => ({
      n: c.n,
      p: c.p,
      v: c.v,
      pos: c.pos < 99 ? c.pos : idx + 1,
      pct: c.pct || (e.tv > 0 ? parseFloat(((c.v / e.tv) * 100).toFixed(2)) : 0)
    }));
    delete e.pollNo;
    records[key] = e;
  }

  console.log(`[${label}] Years: ${Math.min(...years)}-${Math.max(...years)} (${years.size} yrs), Constituencies: ${Object.keys(records).length}`);
  return records;
}

async function mergeEarlyLsCsv(filePath, records) {
  if (!fs.existsSync(filePath)) return 0;
  const tempMap = new Map();
  const parser = fs.createReadStream(filePath).pipe(parse({ columns: true, skip_empty_lines: true, relax_quotes: true }));
  for await (const row of parser) {
    const rawState = (row.state || row.State_Name || '').replace(/_/g, ' ').trim();
    const year = parseInt(row.year || row.Year, 10);
    const rawConst = (row.constituency || row.Constituency_Name || '').trim();
    const candName = (row.candidate || row.Candidate || '').trim();
    if (!rawState || !year || !rawConst || !candName) continue;
    const sSlug = normSlug(rawState);
    const cSlug = normSlug(rawConst);
    const key = `${sSlug}_${year}_${cSlug}`;
    if (records[key]) continue;
    if (!tempMap.has(key)) {
      tempMap.set(key, { s: rawState, ss: sSlug, y: year, c: rawConst, cs: cSlug, tv: 0, m: 0, tp: null, cands: [] });
    }
    const entry = tempMap.get(key);
    const votes = Math.round(parseFloat(row.votes || row.Votes || '0')) || 0;
    entry.tv += votes;
    entry.cands.push({ n: candName, p: (row.party || row.Party || 'IND').trim(), v: votes });
  }
  let added = 0;
  for (const [key, e] of tempMap.entries()) {
    e.cands.sort((a, b) => b.v - a.v);
    e.m = e.cands.length >= 2 ? Math.max(0, e.cands[0].v - e.cands[1].v) : 0;
    e.cands = e.cands.slice(0, 8).map((c, idx) => ({
      n: c.n,
      p: c.p,
      v: c.v,
      pos: idx + 1,
      pct: e.tv > 0 ? parseFloat(((c.v / e.tv) * 100).toFixed(2)) : 0
    }));
    records[key] = e;
    added++;
  }
  return added;
}

async function run() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  console.log('Processing GE...');
  const geRecords = await processStream(fs.createReadStream(GE_PATH), 'GE');
  const added52 = await mergeEarlyLsCsv(path.join(__dirname, '../data/historical_elections/LS_1952.csv'), geRecords);
  const added57 = await mergeEarlyLsCsv(path.join(__dirname, '../data/historical_elections/LS_1957.csv'), geRecords);
  console.log(`Merged LS_1952 (+${added52}) & LS_1957 (+${added57}). Total GE constituencies: ${Object.keys(geRecords).length}`);
  const geGz = gzipSync(JSON.stringify(geRecords));
  fs.writeFileSync(path.join(OUT_DIR, 'ge_constituencies.json.gz'), geGz);
  console.log(`Saved ge_constituencies.json.gz (${(geGz.length / 1024 / 1024).toFixed(2)} MB)`);

  console.log('Downloading & processing AE...');
  const res = await fetch(AE_URL, { signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`Failed AE download: ${res.status}`);
  const { Readable } = await import('stream');
  const nodeStream = Readable.fromWeb(res.body).pipe(createGunzip());
  const aeRecords = await processStream(nodeStream, 'AE');

  // Split AE by stateSlug into tiny per-state .json.gz files! That way serverless functions only load the 1 state requested (< 100KB)!
  const byState = {};
  for (const [key, rec] of Object.entries(aeRecords)) {
    if (!byState[rec.ss]) byState[rec.ss] = {};
    byState[rec.ss][key] = rec;
  }
  const aeDir = path.join(OUT_DIR, 'ae_by_state');
  fs.mkdirSync(aeDir, { recursive: true });
  let totalAeBytes = 0;
  for (const [ss, obj] of Object.entries(byState)) {
    const gz = gzipSync(JSON.stringify(obj));
    totalAeBytes += gz.length;
    fs.writeFileSync(path.join(aeDir, `${ss}.json.gz`), gz);
  }
  console.log(`Saved ${Object.keys(byState).length} per-state AE archives in ae_by_state/ (Total: ${(totalAeBytes / 1024 / 1024).toFixed(2)} MB)`);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
