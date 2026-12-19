import partySymbolsMap from '../data/party_symbols_map.json';

/* Distinguished Broadsheet Monochrome Ink & Greyscale Ramp */
export const PARTY_COLORS = {
  INC: '#3A3A38',
  BJP: '#0A0A0A',
  BJS: '#1F1F1D',
  CPI: '#4A4A46',
  CPM: '#4A4A46',
  TDP: '#5C5C57',
  BJD: '#52524E',
  SP: '#2E2E2C',
  BSP: '#666660',
  AITC: '#333330',
  AAP: '#242422',
  SHS: '#474743',
  NCP: '#5E5E59',
  DMK: '#1A1A18',
  AIADMK: '#4F4F4B',
  DEFAULT: '#7A7A74'
};

/* Monochrome Typographic Heraldic Marks (Zero Color Emoji Leakage) */
export const PARTY_SYMBOLS = {
  INC: '◆',
  'INC(I)': '◆',
  BJP: '✦',
  BJS: '✦',
  CPI: '▪',
  CPM: '▪',
  'CPI(M)': '▪',
  BSP: '❖',
  SP: '◈',
  TDP: '◈',
  NCP: '●',
  AITC: '✦',
  TMC: '✦',
  AAP: '▪',
  SHS: '▲',
  RJD: '◆',
  LJP: '▪',
  'JD(U)': '▲',
  JD: '●',
  SAD: '❖',
  YSRCP: '◈',
  TRS: '◆',
  BRS: '◆',
  BLD: '▪',
  IND: '○'
};

export const PARTY_FLAGS = Object.fromEntries(
  Object.entries(partySymbolsMap || {})
    .filter(([, v]) => v?.symbolUrl)
    .map(([k, v]) => [k, v.symbolUrl])
);

const ALIAS_MAP = {
  'CONGRESS': 'INC',
  'INDIAN NATIONAL CONGRESS': 'INC',
  'BHARATIYA JANATA PARTY': 'BJP',
  'AAM AADMI PARTY': 'AAP',
  'SAMAJWADI PARTY': 'SP',
  'BAHUJAN SAMAJ PARTY': 'BSP',
  'TRINAMOOL CONGRESS': 'AITC',
  'SHIV SENA': 'SHS',
  'JANATA DAL (UNITED)': 'JD(U)',
  'JANATA DAL (SECULAR)': 'JD(S)',
  'TELUGU DESAM PARTY': 'TDP',
  'INDEPENDENT': 'IND'
};

export const getPartyFlag = (party) => {
  if (!party) return null;
  const upper = String(party).trim().toUpperCase();
  if (partySymbolsMap?.[upper]?.symbolUrl) {
    return partySymbolsMap[upper].symbolUrl;
  }
  const alias = ALIAS_MAP[upper];
  if (alias && partySymbolsMap?.[alias]?.symbolUrl) {
    return partySymbolsMap[alias].symbolUrl;
  }
  const compact = upper.replace(/\s+/g, '');
  for (const [k, v] of Object.entries(partySymbolsMap || {})) {
    if (v?.symbolUrl && k.replace(/\s+/g, '') === compact) {
      return v.symbolUrl;
    }
  }
  return null;
};

export const getPartySymbol = (party) => {
  if (!party) return '▪';
  const upper = String(party).trim().toUpperCase();
  if (PARTY_SYMBOLS[upper]) return PARTY_SYMBOLS[upper];
  for (const [key, symbol] of Object.entries(PARTY_SYMBOLS)) {
    if (upper.includes(key)) return symbol;
  }
  return '▪';
};

export const getPartyColor = (party) => {
  if (!party) return PARTY_COLORS.DEFAULT;
  const upper = String(party).trim().toUpperCase();
  if (PARTY_COLORS[upper]) return PARTY_COLORS[upper];
  if (upper.includes('BJP') || upper.includes('BJS')) return PARTY_COLORS.BJP;
  if (upper.includes('INC')) return PARTY_COLORS.INC;
  if (upper.includes('AAP')) return PARTY_COLORS.AAP;
  if (upper.includes('SP')) return PARTY_COLORS.SP;
  if (upper.includes('CPI') || upper.includes('CPM')) return PARTY_COLORS.CPI;
  if (upper.includes('TDP')) return PARTY_COLORS.TDP;
  if (upper.includes('AITC') || upper.includes('TMC') || upper.includes('BJD')) return PARTY_COLORS.AITC;
  /* Deterministic shade of grey for any regional party */
  const shades = ['#1C1C1A', '#333330', '#4A4A46', '#5E5E59', '#73736E', '#8A8A84'];
  let hash = 0;
  for (let i = 0; i < upper.length; i++) hash = (hash * 31 + upper.charCodeAt(i)) >>> 0;
  return shades[hash % shades.length];
};
