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
  'AAAP': 'AAP',
  'SAMAJWADI PARTY': 'SP',
  'BAHUJAN SAMAJ PARTY': 'BSP',
  'TRINAMOOL CONGRESS': 'AITC',
  'TMC': 'AITC',
  'SHIV SENA': 'SHS',
  'SS': 'SHS',
  'SHSUBT': 'SS(UBT)',
  'SHIV SENA (UBT)': 'SS(UBT)',
  'SSUBT': 'SS(UBT)',
  'NCPSP': 'NCP(SP)',
  'NCP-SP': 'NCP(SP)',
  'LJPRV': 'LJP(RV)',
  'JKNC': 'JKN',
  'JKPDP': 'PDP',
  'ADMK': 'AIADMK',
  'BOPF': 'BPF',
  'AJSUP': 'AJSU',
  'ADAL': 'AD(S)',
  'AD(S)': 'AD(S)',
  'BHRTADVSIP': 'BAP',
  'RSHTLKM': 'RLP',
  'HAMS': 'HAM',
  'CPI(ML)(L)': 'CPI(ML)L',
  'CPIML': 'CPI(ML)L',
  'JANATA DAL (UNITED)': 'JD(U)',
  'JANATA DAL (SECULAR)': 'JD(S)',
  'TELUGU DESAM PARTY': 'TDP',
  'JANA SENA PARTY': 'JSP',
  'MGP': 'MAG',
  'TMP': 'TIPRA',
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

/* Vivid Political Party Palette for Cartographic Atlas */
export const MAP_PARTY_COLORS = {
  BJP: '#F97316',
  BJS: '#EA580C',
  INC: '#0284C7',
  'INC(I)': '#0284C7',
  'INC(R)': '#0284C7',
  AITC: '#10B981',
  TMC: '#10B981',
  AAP: '#0D9488',
  AAAP: '#0D9488',
  TVK: '#B91C1C',
  DMK: '#E11D48',
  AIADMK: '#15803D',
  ADMK: '#15803D',
  PMK: '#CA8A04',
  VCK: '#1D4ED8',
  SP: '#DC2626',
  BSP: '#7C3AED',
  TDP: '#EAB308',
  JSP: '#BE123C',
  YSRCP: '#2563EB',
  BJD: '#16A34A',
  BRS: '#EC4899',
  TRS: '#EC4899',
  'JD(U)': '#22C55E',
  JDU: '#22C55E',
  'JD(S)': '#059669',
  RJD: '#16A34A',
  SHS: '#EA580C',
  SS: '#EA580C',
  'SS(UBT)': '#1D4ED8',
  SHSUBT: '#1D4ED8',
  NCP: '#0369A1',
  'NCP(SP)': '#0F766E',
  NCPSP: '#0F766E',
  VBA: '#2563EB',
  MNS: '#D97706',
  CPI: '#B91C1C',
  CPM: '#B91C1C',
  'CPI(M)': '#B91C1C',
  'CPI(ML)L': '#991B1B',
  IUML: '#15803D',
  MUL: '#15803D',
  AIMIM: '#166534',
  LJP: '#6366F1',
  LJPRV: '#6366F1',
  'LJP(RV)': '#6366F1',
  SAD: '#F59E0B',
  JMM: '#15803D',
  AJSU: '#CA8A04',
  RLD: '#10B981',
  AGP: '#0284C7',
  BPF: '#EA580C',
  BOPF: '#EA580C',
  AIUDF: '#065F46',
  AINRC: '#0EA5E9',
  JKN: '#DC2626',
  JKNC: '#DC2626',
  PDP: '#15803D',
  JKPDP: '#15803D',
  SKM: '#16A34A',
  SDF: '#0284C7',
  NPP: '#CA8A04',
  NDPP: '#DC2626',
  ZPM: '#2563EB',
  MNF: '#0EA5E9',
  BAP: '#059669',
  RLP: '#EAB308',
  'AD(S)': '#0284C7',
  IND: '#64748B'
};

export const getVibrantPartyColor = (party) => {
  if (!party) return '#CBD5E1';
  const upper = String(party).trim().toUpperCase();
  if (MAP_PARTY_COLORS[upper]) return MAP_PARTY_COLORS[upper];
  const compact = upper.replace(/[^A-Z0-9]/g, '');
  if (MAP_PARTY_COLORS[compact]) return MAP_PARTY_COLORS[compact];
  if (upper.includes('BJP') || upper.includes('BHARATIYA JANATA')) return MAP_PARTY_COLORS.BJP;
  if (upper.includes('INC') || upper.includes('CONGRESS')) return MAP_PARTY_COLORS.INC;
  if (upper.includes('AITC') || upper.includes('TRINAMOOL')) return MAP_PARTY_COLORS.AITC;
  if (upper.includes('AAP')) return MAP_PARTY_COLORS.AAP;
  if (upper.includes('AIADMK') || upper.includes('ADMK')) return MAP_PARTY_COLORS.AIADMK;
  if (upper.includes('DMK')) return MAP_PARTY_COLORS.DMK;
  if (upper.includes('CPI')) return MAP_PARTY_COLORS.CPM;
  if (upper.includes('YSR')) return MAP_PARTY_COLORS.YSRCP;
  if (upper.includes('TDP') || upper.includes('TELUGU DESAM')) return MAP_PARTY_COLORS.TDP;
  if (upper.includes('SHIV SENA') || upper.includes('SHS')) return MAP_PARTY_COLORS.SHS;
  if (upper.includes('SAMAJWADI')) return MAP_PARTY_COLORS.SP;
  const fallbacks = ['#0EA5E9', '#8B5CF6', '#F43F5E', '#14B8A6', '#F59E0B', '#6366F1', '#10B981', '#D946EF'];
  let hash = 0;
  for (let i = 0; i < upper.length; i++) hash = (hash * 31 + upper.charCodeAt(i)) >>> 0;
  return fallbacks[hash % fallbacks.length];
};

/* Distinct Bureaucratic / Administrative Fill Palette (Districts, Sub-Divisions, Blocks) */
const ADMIN_PALETTE = [
  '#93C5FD', '#86EFAC', '#FDE047', '#F9A8D4', '#C4B5FD', '#5EEAD4',
  '#FDBA74', '#67E8F9', '#A7F3D0', '#FCA5A5', '#D8B4FE', '#BEF264',
  '#7DD3FC', '#FCD34D', '#A5B4FC', '#6EE7B7'
];

export const getAdminDivisionColor = (name, stateName = '') => {
  const key = `${stateName || ''}::${name || ''}`.toUpperCase();
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 33 + key.charCodeAt(i)) >>> 0;
  return ADMIN_PALETTE[hash % ADMIN_PALETTE.length];
};
