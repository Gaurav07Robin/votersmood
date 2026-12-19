import partySymbolsMap from '../data/party_symbols_map.json';

export const PARTY_COLORS = {
  INC: '#3B82F6',
  BJP: '#F97316',
  BJS: '#F97316',
  CPI: '#EF4444',
  CPM: '#DC2626',
  TDP: '#FDE047',
  BJD: '#22C55E',
  SP: '#EF4444',
  BSP: '#3B82F6',
  AITC: '#22C55E',
  DEFAULT: '#A1A1AA'
};

export const PARTY_SYMBOLS = {
  INC: '✋',
  'INC(I)': '✋',
  BJP: '🪷',
  BJS: '🪔',
  CPI: '☭',
  CPM: '☭',
  'CPI(M)': '☭',
  BSP: '🐘',
  SP: '🚲',
  TDP: '🚲',
  NCP: '🕒',
  AITC: '🌱',
  TMC: '🌱',
  AAP: '🧹',
  SHS: '🏹',
  RJD: '🏮',
  LJP: '🏠',
  'JD(U)': '⬆️',
  JD: '☸️',
  SAD: '⚖️',
  YSRCP: '🪭',
  TRS: '🚗',
  BRS: '🚗',
  BLD: '🧑‍🌾',
  IND: '👤'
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
  // Check hyphen/space variants e.g. "CPI (M)" -> "CPI(M)"
  const compact = upper.replace(/\s+/g, '');
  for (const [k, v] of Object.entries(partySymbolsMap || {})) {
    if (v?.symbolUrl && k.replace(/\s+/g, '') === compact) {
      return v.symbolUrl;
    }
  }
  return null;
};

export const getPartySymbol = (party) => {
  if (!party) return '🏳️';
  const upper = String(party).trim().toUpperCase();
  if (PARTY_SYMBOLS[upper]) return PARTY_SYMBOLS[upper];
  for (const [key, symbol] of Object.entries(PARTY_SYMBOLS)) {
    if (upper.includes(key)) return symbol;
  }
  return '🏳️';
};

export const getPartyColor = (party) => {
  if (!party) return PARTY_COLORS.DEFAULT;
  const upper = String(party).toUpperCase();
  if (upper.includes('INC')) return PARTY_COLORS.INC;
  if (upper.includes('BJP') || upper.includes('BJS')) return PARTY_COLORS.BJP;
  if (upper.includes('CPI') || upper.includes('CPM')) return PARTY_COLORS.CPI;
  if (upper.includes('TDP')) return PARTY_COLORS.TDP;
  if (upper.includes('AITC') || upper.includes('TMC') || upper.includes('BJD')) return PARTY_COLORS.AITC;
  return PARTY_COLORS.DEFAULT;
};
