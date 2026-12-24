import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { gunzipSync, gzipSync } from 'zlib';
import { parse } from 'csv-parse/sync';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HIST_DIR = path.join(__dirname, '../data/historical_elections');
const ARCHIVE_DIR = path.join(__dirname, '../data/constituencies_archive');
const AE_DIR = path.join(ARCHIVE_DIR, 'ae_by_state');
const CLIENT_DATA = path.join(__dirname, '../../client/src/data');

const PARTY_CANON = {
  'AAAP': 'AAP',
  'SHSUBT': 'SS(UBT)',
  'NCPSP': 'NCP(SP)',
  'ADMK': 'AIADMK',
  'JKNC': 'JKN',
  'AITC': 'AITC',
  'TMC': 'AITC',
  'CPI(ML)(L)': 'CPI(ML)L',
  'BHRTADVSIP': 'BAP',
  'BOPF': 'BPF',
  'AJSUP': 'AJSU',
  'JnP': 'JSP',
  'JNP': 'JNP',
  'ADAL': 'AD(S)',
  'RSHTLKM': 'RLP',
  'JKPDP': 'PDP'
};

const canonParty = (raw) => {
  const p = String(raw || 'IND').trim();
  return PARTY_CANON[p] || p;
};

const normSlug = (text) => String(text || '')
  .replace(/_/g, ' ')
  .replace(/&/g, 'and')
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '');

const cleanStateDisplay = (raw) => String(raw || '')
  .replace(/_/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const STATE_SLUG_FILE_MAP = {
  'jammu-and-kashmir': 'jammu-and-kashmir',
  'dadra-and-nagar-haveli-and-daman-and-diu': 'dadra-and-nagar-haveli-and-daman-and-diu',
  'andaman-and-nicobar-islands': 'andaman-and-nicobar-islands',
  'nct-of-delhi': 'delhi'
};

function groupRows(rows, label) {
  const byKey = new Map();
  for (const r of rows) {
    const rawState = cleanStateDisplay(r.State_Name || r.state);
    const year = parseInt(r.Year || r.year, 10);
    const rawConst = String(r.Constituency_Name || r.constituency || '').trim();
    const candName = String(r.Candidate || r.candidate || '').trim();
    if (!rawState || !year || !rawConst || !candName) continue;
    const pollNo = parseInt(r.Poll_No || '0', 10) || 0;
    if (pollNo > 0) continue; // main general election rows only

    const sSlugRaw = normSlug(rawState);
    const sSlug = STATE_SLUG_FILE_MAP[sSlugRaw] || sSlugRaw;
    const cSlug = normSlug(rawConst);
    const key = `${sSlug}_${year}_${cSlug}`;

    let entry = byKey.get(key);
    if (!entry) {
      entry = {
        s: rawState,
        ss: sSlug,
        y: year,
        c: rawConst,
        cs: cSlug,
        tv: Math.round(parseFloat(r.Valid_Votes) || 0),
        m: Math.round(parseFloat(r.Margin) || 0),
        tp: parseFloat(r.Turnout_Percentage) || null,
        el: Math.round(parseFloat(r.Electors) || 0) || null,
        ct: String(r.Constituency_Type || 'GEN').trim().toUpperCase(),
        nc: parseInt(r.N_Cand, 10) || 0,
        dl: 0,
        nota: 0,
        notaPct: null,
        dt: String(r.District_Name || '').trim() || null,
        cno: parseInt(r.Constituency_No, 10) || null,
        cands: []
      };
      byKey.set(key, entry);
    }

    const partyRaw = String(r.Party || 'IND').trim();
    const votes = Math.round(parseFloat(r.Votes) || 0);
    const pct = parseFloat(r.Vote_Share_Percentage) || 0;
    const pos = parseInt(r.Position, 10) || 99;
    const isNota = partyRaw.toUpperCase() === 'NOTA' || candName.toUpperCase() === 'NOTA';
    const depLost = String(r.Deposit_Lost || '').trim().toLowerCase() === 'yes';

    if (isNota) {
      entry.nota = votes;
      entry.notaPct = pct || (entry.tv > 0 ? parseFloat(((votes / entry.tv) * 100).toFixed(2)) : null);
      continue;
    }

    if (depLost) entry.dl += 1;
    entry.cands.push({
      n: candName,
      p: canonParty(partyRaw),
      v: votes,
      pos,
      pct,
      sex: String(r.Sex || '').trim() || null,
      age: parseInt(r.Age, 10) || null,
      edu: String(r.MyNeta_education || '').trim() || null,
      inc: String(r.Incumbent || '').trim().toLowerCase() === 'true',
      terms: parseInt(r.No_Terms, 10) || null
    });
  }

  const out = {};
  for (const [key, e] of byKey.entries()) {
    e.cands.sort((a, b) => a.pos - b.pos || b.v - a.v);
    if (!e.tv) e.tv = e.cands.reduce((s, c) => s + c.v, 0) + (e.nota || 0);
    if (e.cands.length >= 2) {
      e.m = Math.max(0, e.cands[0].v - e.cands[1].v);
    }
    if (!e.nc) e.nc = e.cands.length;

    const w = e.cands[0];
    if (w) {
      e.wm = {
        sex: w.sex || null,
        age: w.age || null,
        edu: w.edu || null,
        inc: Boolean(w.inc),
        terms: w.terms || null
      };
    }

    e.cands = e.cands.slice(0, 8).map((c, idx) => ({
      n: c.n,
      p: c.p,
      v: c.v,
      pos: c.pos < 99 ? c.pos : idx + 1,
      pct: c.pct || (e.tv > 0 ? parseFloat(((c.v / e.tv) * 100).toFixed(2)) : 0)
    }));

    // Clean null optional fields to keep gzip lean
    if (!e.dt) delete e.dt;
    if (!e.el) delete e.el;
    if (!e.nota) { delete e.nota; delete e.notaPct; }
    if (!e.dl) delete e.dl;
    if (!e.cno) delete e.cno;
    out[key] = e;
  }

  console.log(`[${label}] Built ${Object.keys(out).length} constituency records.`);
  return out;
}

function summarizeMeta(recordsMap, electionType) {
  const bySY = new Map();
  for (const rec of Object.values(recordsMap)) {
    const k = electionType === 'LOK_SABHA' ? String(rec.y) : `${rec.ss}__${rec.y}`;
    let m = bySY.get(k);
    if (!m) {
      m = {
        state: rec.s,
        stateSlug: rec.ss,
        year: rec.y,
        electionType,
        isGeneralElection: true,
        totalSeats: 0,
        partyWins: {}
      };
      bySY.set(k, m);
    }
    m.totalSeats += 1;
    const wp = rec.cands?.[0]?.p || 'IND';
    m.partyWins[wp] = (m.partyWins[wp] || 0) + 1;
  }
  return Array.from(bySY.values()).map(m => ({
    ...(electionType === 'ASSEMBLY' ? { state: m.state, stateSlug: m.stateSlug, isGeneralElection: true } : {}),
    year: m.year,
    electionType: m.electionType,
    totalSeats: m.totalSeats,
    total_seats: m.totalSeats,
    partyWins: Object.fromEntries(Object.entries(m.partyWins).sort((a, b) => b[1] - a[1])),
    party_wins: Object.fromEntries(Object.entries(m.partyWins).sort((a, b) => b[1] - a[1]))
  }));
}

function run() {
  // 1. GE 2024
  const gePath = path.join(ARCHIVE_DIR, 'ge_constituencies.json.gz');
  const geExisting = JSON.parse(gunzipSync(fs.readFileSync(gePath)).toString('utf8'));
  const ge24Csv = gunzipSync(fs.readFileSync(path.join(HIST_DIR, 'GE_2024.csv.gz'))).toString('utf8');
  const ge24Rows = parse(ge24Csv, { columns: true, skip_empty_lines: true, relax_quotes: true });
  const ge24Map = groupRows(ge24Rows, 'GE_2024');

  // Add uncontested Surat 2024 (BJP - Mukeshkumar Chandrakaant Dalal) so total is exact 543/543
  if (!ge24Map['gujarat_2024_surat']) {
    ge24Map['gujarat_2024_surat'] = {
      s: 'Gujarat',
      ss: 'gujarat',
      y: 2024,
      c: 'SURAT',
      cs: 'surat',
      tv: 0,
      m: 0,
      tp: null,
      ct: 'GEN',
      nc: 1,
      cno: 24,
      uncontested: true,
      cands: [{ n: 'Mukeshkumar Chandrakaant Dalal', p: 'BJP', v: 0, pos: 1, pct: 100 }]
    };
  }

  Object.assign(geExisting, ge24Map);
  const geBuf = gzipSync(JSON.stringify(geExisting));
  fs.writeFileSync(gePath, geBuf);
  console.log(`[SAVE] ge_constituencies.json.gz updated (${Object.keys(geExisting).length} total seats, ${(geBuf.length / 1024 / 1024).toFixed(2)} MB).`);

  // Update lok_sabha_metadata.json 2024 entry
  const lsMetaPath = path.join(CLIENT_DATA, 'lok_sabha_metadata.json');
  const lsMeta = JSON.parse(fs.readFileSync(lsMetaPath, 'utf8'));
  const ge24Summary = summarizeMeta(ge24Map, 'LOK_SABHA')[0];
  const idx24 = lsMeta.findIndex(d => Number(d.year) === 2024);
  if (idx24 >= 0) lsMeta[idx24] = ge24Summary;
  else lsMeta.push(ge24Summary);
  lsMeta.sort((a, b) => a.year - b.year);
  fs.writeFileSync(lsMetaPath, JSON.stringify(lsMeta, null, 2));
  console.log(`[SAVE] lok_sabha_metadata.json 2024 updated: ${ge24Summary.totalSeats} seats.`);

  // 2. AE 2023-2026
  const aeCsv = gunzipSync(fs.readFileSync(path.join(HIST_DIR, 'AE_2023_2026.csv.gz'))).toString('utf8');
  const aeRows = parse(aeCsv, { columns: true, skip_empty_lines: true, relax_quotes: true });
  const aeNewMap = groupRows(aeRows, 'AE_2023_2026');

  const byState = new Map();
  for (const [k, rec] of Object.entries(aeNewMap)) {
    if (!byState.has(rec.ss)) byState.set(rec.ss, {});
    byState.get(rec.ss)[k] = rec;
  }

  for (const [sSlug, stateRecords] of byState.entries()) {
    const filePath = path.join(AE_DIR, `${sSlug}.json.gz`);
    const existing = fs.existsSync(filePath)
      ? JSON.parse(gunzipSync(fs.readFileSync(filePath)).toString('utf8'))
      : {};
    Object.assign(existing, stateRecords);
    fs.writeFileSync(filePath, gzipSync(JSON.stringify(existing)));
    console.log(`[SAVE] ae_by_state/${sSlug}.json.gz (+${Object.keys(stateRecords).length} seats, total ${Object.keys(existing).length}).`);
  }

  // Update state_elections_metadata.json
  const stMetaPath = path.join(CLIENT_DATA, 'state_elections_metadata.json');
  const stMeta = JSON.parse(fs.readFileSync(stMetaPath, 'utf8'));
  const aeSummaries = summarizeMeta(aeNewMap, 'ASSEMBLY');
  for (const sm of aeSummaries) {
    const existingIdx = stMeta.findIndex(d =>
      normSlug(d.stateSlug || d.state) === sm.stateSlug && Number(d.year) === sm.year
    );
    if (existingIdx >= 0) stMeta[existingIdx] = sm;
    else stMeta.push(sm);
  }
  stMeta.sort((a, b) => (a.state || '').localeCompare(b.state || '') || a.year - b.year);
  fs.writeFileSync(stMetaPath, JSON.stringify(stMeta, null, 2));
  console.log(`[SAVE] state_elections_metadata.json updated with ${aeSummaries.length} 2023-2026 state cycles.`);
}

run();
