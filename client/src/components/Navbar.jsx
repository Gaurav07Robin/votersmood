import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import AvatarSelectionModal from './AvatarSelectionModal';
import ProfileModal from './ProfileModal';
import StreakBadge from './StreakBadge';
import statesDistrictsData from '../data/india_states_districts.json';
import municipalData from '../data/municipal_elections_data.json';

const EditorialFeed = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <rect x="3" y="3" width="18" height="18" />
    <path d="M7 8h10M7 12h10M7 16h6" />
  </svg>
);

const BallotBox = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M18 20V10M12 20V4M6 20v-6" />
  </svg>
);

const AssemblyPillar = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M3 21h18M3 7h18M6 7v14M10 7v14M14 7v14M18 7v14M12 3l9 4H3l9-4z" />
  </svg>
);

const SignalPulse = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
  </svg>
);

const SearchIcon = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="11" cy="11" r="7" />
    <path d="m21 21-4.35-4.35" />
  </svg>
);

const ELECTION_TIERS = [
  { id: 'MAP', numeral: 'I.', label: 'Cartographic India Atlas', desc: '543 Lok Sabha PCs, States & Districts Map', badge: 'ATLAS', path: '/elections/map' },
  { id: 'LOK_SABHA', numeral: 'II.', label: 'Lok Sabha (General)', desc: '543 Parliamentary constituencies (1952–2024)', badge: '543 SEATS', path: '/elections/lok-sabha' },
  { id: 'ASSEMBLY', numeral: 'III.', label: 'State Assemblies & MLC', desc: 'Vidhan Sabha cycles across 31 States & UTs', badge: '31 STATES', path: '/elections/state' },
  { id: 'MUNICIPAL', numeral: 'IV.', label: 'Municipal & Civic Wards', desc: 'Mahanagar Palika, Nagar Palika & Ward rolls', badge: `${municipalData.length} BODIES`, path: '/elections/municipal' },
  { id: 'PANCHAYAT', numeral: 'V.', label: 'Panchayati Raj (Rural)', desc: 'Zilla Parishad, Block Samiti & Gram tiers', badge: '700+ DIST', path: '/elections/panchayats' },
  { id: 'BY_ELECTION', numeral: 'VI.', label: 'By-Elections Chronicle', desc: 'Lok Sabha, Assembly & local bypoll returns', badge: 'BYPOLLS', path: '/elections/by-elections' }
];

const PARLIAMENT_ITEMS = [
  { id: 'bills', numeral: 'I.', label: 'Bills & Citizen Referendum', desc: 'Union & State Bills summarised with public vote', badge: 'DOCKET', path: '/parliament' },
  { id: 'speeches', numeral: 'II.', label: 'Notable Floor Speeches', desc: 'Landmark Lok Sabha & Assembly debate stances', badge: 'HANSARD', path: '/parliament?tab=speeches' },
  { id: 'mlc', numeral: 'III.', label: 'Vidhan Parishad (MLCs)', desc: 'Bicameral legislative councils across 6 states', badge: '6 STATES', path: '/parliament?tab=mlc' }
];

const POLL_INSIGHTS_ITEMS = [
  { id: 'polls-live', numeral: 'I.', label: 'Public Sentiment Ballots', desc: 'Vote on ongoing elections & civic surveys', badge: 'BALLOT', path: '/polls' },
  { id: 'polls-leaderboard', numeral: 'II.', label: 'Approval Standings Ledger', desc: 'Citizen satisfaction & backing rankings', badge: 'LEDGER', path: '/polls?view=leaderboard' },
  { id: 'insights-stories', numeral: 'III.', label: 'Editorial Dispatches & Briefs', desc: 'Investigative reports & political analysis', badge: 'DISPATCH', path: '/insights' }
];

const slugify = (val) => String(val || '').replace(/&/g, 'and').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export default function Navbar({ activeTab = 'discussions', electionCategory = 'LOK_SABHA', setActiveTab, onNavigatePath, onSelectLeader, openRegisterModal: propOpenRegisterModal }) {
  const { user, userProfile, logout, isAdmin, openRegisterModal: contextOpenRegisterModal } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileElectionsOpen, setMobileElectionsOpen] = useState(false);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState(null);
  const [isScrolled, setIsScrolled] = useState(false);

  const [tickerItems, setTickerItems] = useState([
    { label: '4,111+ MPs & MLAs indexed — Open any dossier to record a citizen satisfaction ballot', tag: 'REGISTER', path: '/directory' },
    { label: 'Electoral Archive: 1952–2024 Lok Sabha & State Assembly constituency returns', tag: 'CHRONICLE', path: '/elections/lok-sabha' },
    { label: 'Inspect Municipal Corporations, Civic Wards & By-Election battlegrounds across India', tag: 'CIVIC TIERS', path: '/elections/municipal' }
  ]);
  const [tickerIndex, setTickerIndex] = useState(0);
  const [tickerPaused, setTickerPaused] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [leaderHits, setLeaderHits] = useState([]);
  const [activeResultIdx, setActiveResultIdx] = useState(-1);

  const dropdownRef = useRef(null);
  const navMenusRef = useRef(null);
  const searchWrapRef = useRef(null);
  const searchInputRef = useRef(null);
  const closeHoverTimeout = useRef(null);

  const handleRegisterClick = propOpenRegisterModal || contextOpenRegisterModal;

  const userAvatar = userProfile?.avatarUrl
    || user?.avatarUrl
    || `https://api.dicebear.com/10.x/avataaars/svg?seed=${encodeURIComponent(user?.uid || user?.displayName || 'voter')}`;

  const isVerifiedStreak = !!(userProfile?.isVerifiedStreak || user?.isVerifiedStreak);

  const editionDate = useMemo(() => {
    try {
      return new Date().toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric'
      }).toUpperCase();
    } catch {
      return 'NATIONAL EDITION';
    }
  }, []);

  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 40);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.getPollingSignals().catch(() => null),
      api.getLeaderPulseLeaderboard({ limit: 3 }).catch(() => null)
    ]).then(([signals, lb]) => {
      if (!active) return;
      const dynamicItems = [];
      const totalVotes = signals?.pollingStats?.totalVotes || 0;
      if (totalVotes > 0) {
        dynamicItems.push({
          label: `${totalVotes.toLocaleString()} verified & citizen poll ballots recorded in public ledger`,
          tag: 'BALLOT WIRE',
          path: '/polls'
        });
      }
      if (signals?.recentActivity?.[0]) {
        dynamicItems.push({
          label: signals.recentActivity[0].replace(/^•\s*/, ''),
          tag: 'DISPATCH',
          path: '/polls'
        });
      }
      if (lb?.leaders?.length > 0) {
        const top = lb.leaders[0];
        const ratingPart = top.pulse?.totalRatings > 0
          ? ` — ${top.pulse.approvalPct}% approval (${top.pulse.totalRatings} ratings)`
          : ` (${top.constituency}, ${top.state})`;
        dynamicItems.push({
          label: `Featured Dossier: ${top.name} (${top.party})${ratingPart}`,
          tag: 'DOSSIER',
          path: `/directory/${top.id}`
        });
      }
      dynamicItems.push(
        { label: 'Compare Lok Sabha & State Assembly returns across 31 States & Union Territories', tag: 'ARCHIVE', path: '/elections/state' },
        { label: `Municipal & By-Election register: ${municipalData.length} urban corporations & councils indexed`, tag: 'LOCAL TIERS', path: '/elections/municipal' }
      );
      if (dynamicItems.length > 0) setTickerItems(dynamicItems);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (tickerPaused || tickerItems.length <= 1) return;
    const id = setInterval(() => {
      setTickerIndex((i) => (i + 1) % tickerItems.length);
    }, 4800);
    return () => clearInterval(id);
  }, [tickerPaused, tickerItems.length]);

  useEffect(() => {
    const handleKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setOpenMenu(null);
        setProfileDropdownOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setProfileDropdownOpen(false);
      }
      if (navMenusRef.current && !navMenusRef.current.contains(event.target)) {
        setOpenMenu(null);
      }
      if (searchWrapRef.current && !searchWrapRef.current.contains(event.target)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setLeaderHits([]);
      setSearchLoading(false);
      return;
    }
    setSearchLoading(true);
    const timer = setTimeout(() => {
      api.getLeaders({ search: q, limit: 5 })
        .then((res) => {
          const list = Array.isArray(res) ? res : (res?.leaders || []);
          setLeaderHits(list.slice(0, 5));
          setSearchLoading(false);
        })
        .catch(() => setSearchLoading(false));
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const localMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return { states: [], municipals: [] };
    const states = (statesDistrictsData || [])
      .filter(s => (s.name || '').toLowerCase().includes(q))
      .slice(0, 3)
      .map(s => ({ kind: 'state', id: `st-${s.name}`, label: s.name, sub: `${(s.districts || []).length} Districts • Assembly & LS`, path: `/elections/state/${slugify(s.name)}` }));
    const municipals = (municipalData || [])
      .filter(m => (m.name || '').toLowerCase().includes(q) || (m.district || '').toLowerCase().includes(q))
      .slice(0, 3)
      .map(m => ({ kind: 'municipal', id: `mun-${m.id}`, label: m.name, sub: `${m.state} • ${m.totalSeats} Wards (${m.year})`, path: '/elections/municipal' }));
    return { states, municipals };
  }, [searchQuery]);

  const combinedResults = useMemo(() => {
    return [
      ...leaderHits.map(l => ({
        kind: 'leader',
        id: l.id,
        label: l.name,
        sub: `${l.party || 'IND'} • ${l.constituency || 'Constituency'}, ${l.state || ''}`,
        badge: l.pulse?.totalRatings > 0 ? `${l.pulse.approvalPct}% APPR.` : (l.type === 'MP_LS' ? 'MP' : 'MLA'),
        path: `/directory/${l.id}`
      })),
      ...localMatches.states.map(s => ({ ...s, badge: 'STATE' })),
      ...localMatches.municipals.map(m => ({ ...m, badge: 'MUNICIPAL' }))
    ];
  }, [leaderHits, localMatches]);

  const navigateTo = (targetPath, fallbackTab = null) => {
    setOpenMenu(null);
    setSearchOpen(false);
    setMobileMenuOpen(false);
    setSearchQuery('');
    if (onNavigatePath) {
      onNavigatePath(targetPath);
    } else if (fallbackTab && setActiveTab) {
      setActiveTab(fallbackTab);
    } else {
      window.history.pushState({}, '', targetPath);
      window.dispatchEvent(new Event('popstate'));
    }
  };

  const handleNavClick = (tabId) => {
    setOpenMenu(null);
    setMobileMenuOpen(false);
    if (setActiveTab) setActiveTab(tabId);
  };

  const handleSearchKeyDown = (e) => {
    if (!searchOpen && e.key !== 'Escape') setSearchOpen(true);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveResultIdx(prev => Math.min(combinedResults.length - 1, prev + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveResultIdx(prev => Math.max(-1, prev - 1));
    } else if (e.key === 'Enter' && combinedResults.length > 0) {
      e.preventDefault();
      const chosen = activeResultIdx >= 0 ? combinedResults[activeResultIdx] : combinedResults[0];
      if (chosen) {
        if (chosen.kind === 'leader' && onSelectLeader) {
          setSearchOpen(false);
          setMobileMenuOpen(false);
          setSearchQuery('');
          onSelectLeader(chosen.id);
        } else {
          navigateTo(chosen.path);
        }
      }
    }
  };

  const openDropdownHover = (name) => {
    if (closeHoverTimeout.current) clearTimeout(closeHoverTimeout.current);
    setOpenMenu(name);
  };

  const closeDropdownHover = () => {
    closeHoverTimeout.current = setTimeout(() => setOpenMenu(null), 160);
  };

  const isElectionsActive = ['elections', 'election', 'election-year-detail', 'constituency-result', 'by-election-detail'].includes(activeTab);
  const isLeadersActive = ['directory', 'leader-detail'].includes(activeTab);
  const isPollsInsightsActive = ['polls', 'insights'].includes(activeTab);
  const activeTicker = tickerItems[tickerIndex] || tickerItems[0];

  const navBtnStyle = (isActive) => ({
    height: '100%',
    background: isActive ? 'var(--ink-black)' : 'transparent',
    color: isActive ? '#FFFFFF' : 'var(--ink-black)',
    border: 'none',
    fontFamily: 'var(--font-mono)',
    fontWeight: 700,
    fontSize: '11.5px',
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    cursor: 'pointer',
    padding: '0 14px',
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    transition: 'background-color 140ms ease, color 140ms ease'
  });

  const renderDropdownPanel = (title, items, activeCheck) => (
    <div
      style={{
        position: 'absolute',
        top: '100%',
        left: 0,
        width: '356px',
        paddingTop: '2px',
        zIndex: 240
      }}
    >
      <div
        style={{
          backgroundColor: 'var(--paper-sheet)',
          border: '1px solid var(--ink-black)',
          borderTop: '3px solid var(--ink-black)',
          boxShadow: 'var(--shadow-dropdown)',
          padding: '8px'
        }}
      >
        <div
          style={{
            fontSize: '10px',
            fontFamily: 'var(--font-mono)',
            fontWeight: 700,
            color: 'var(--ink-pewter)',
            padding: '4px 10px 8px',
            letterSpacing: '0.12em',
            borderBottom: '1px solid var(--rule-light)',
            marginBottom: '4px'
          }}
        >
          {title}
        </div>
        {items.map((item) => {
          const isSubActive = activeCheck ? activeCheck(item) : false;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.path)}
              style={{
                width: '100%',
                textAlign: 'left',
                background: isSubActive ? 'var(--paper-tint)' : 'transparent',
                border: isSubActive ? '1px solid var(--ink-black)' : '1px solid transparent',
                padding: '9px 10px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                marginBottom: '2px'
              }}
              onMouseEnter={(e) => { if (!isSubActive) e.currentTarget.style.backgroundColor = 'var(--paper-canvas)'; }}
              onMouseLeave={(e) => { if (!isSubActive) e.currentTarget.style.backgroundColor = 'transparent'; }}
            >
              <span style={{ fontFamily: 'var(--font-serif)', fontWeight: 800, fontSize: '13px', color: 'var(--ink-black)', minWidth: '22px' }}>
                {item.numeral}
              </span>
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontFamily: 'var(--font-serif)', fontWeight: 800, fontSize: '14px', color: 'var(--ink-black)' }}>
                    {item.label}
                  </span>
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '9.5px',
                      fontWeight: 700,
                      padding: '1px 6px',
                      border: '1px solid var(--rule-hairline)',
                      backgroundColor: 'var(--paper-tint)',
                      color: 'var(--ink-charcoal)',
                      letterSpacing: '0.06em'
                    }}
                  >
                    {item.badge}
                  </span>
                </div>
                <div style={{ fontFamily: 'var(--font-editorial)', fontSize: '12.5px', color: 'var(--ink-slate)', marginTop: '2px' }}>
                  {item.desc}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <>
      <header
        style={{
          width: '100%',
          position: 'sticky',
          top: 0,
          zIndex: 100,
          backgroundColor: 'var(--paper-sheet)',
          borderBottom: '4px double var(--ink-black)'
        }}
      >
        {/* 1. TELEGRAPH WIRE STRIP (Collapses on scroll) */}
        <div
          className="gazette-top-tagline"
          onMouseEnter={() => setTickerPaused(true)}
          onMouseLeave={() => setTickerPaused(false)}
          style={{
            backgroundColor: 'var(--ink-black)',
            color: '#F5F5F2',
            overflow: 'hidden',
            maxHeight: isScrolled ? '0px' : '30px',
            opacity: isScrolled ? 0 : 1,
            transition: 'max-height 200ms ease, opacity 160ms ease',
            borderBottom: isScrolled ? 'none' : '1px solid #262624'
          }}
        >
          <div className="container" style={{ height: '30px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', fontSize: '11px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 700, color: '#FFFFFF', letterSpacing: '0.1em', flexShrink: 0 }}>
                <span className="live-pulse-dot" />
                WIRE DISPATCH
              </span>
              <span style={{ color: '#575753' }}>|</span>
              <button
                type="button"
                onClick={() => navigateTo(activeTicker.path)}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  color: '#E5E5E0',
                  fontSize: '11px',
                  fontFamily: 'var(--font-mono)',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  textAlign: 'left'
                }}
                title="Inspect Dispatch"
              >
                <span style={{ border: '1px solid #73736E', color: '#FFFFFF', padding: '0px 6px', fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 700, marginRight: '8px', letterSpacing: '0.06em' }}>
                  {activeTicker.tag}
                </span>
                {activeTicker.label} →
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
              {tickerItems.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Wire ${idx + 1}`}
                  onClick={() => setTickerIndex(idx)}
                  style={{
                    width: idx === tickerIndex ? '14px' : '5px',
                    height: '5px',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    backgroundColor: idx === tickerIndex ? '#FFFFFF' : 'rgba(255,255,255,0.3)',
                    transition: 'width 160ms ease, background-color 160ms ease'
                  }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* 2. GRAND BROADSHEET MASTHEAD BANNER (Collapses gracefully on scroll) */}
        <div
          className="gazette-top-tagline"
          style={{
            overflow: 'hidden',
            maxHeight: isScrolled ? '0px' : '84px',
            opacity: isScrolled ? 0 : 1,
            transition: 'max-height 220ms ease, opacity 160ms ease',
            borderBottom: isScrolled ? 'none' : '2px solid var(--ink-black)',
            backgroundColor: 'var(--paper-sheet)'
          }}
        >
          <div
            className="container"
            style={{
              height: '82px',
              display: 'grid',
              gridTemplateColumns: '1fr auto 1fr',
              alignItems: 'center',
              gap: '16px'
            }}
          >
            {/* Left Ear: Volume & Edition */}
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-slate)', letterSpacing: '0.08em', lineHeight: 1.5 }}>
              <div style={{ fontWeight: 700, color: 'var(--ink-black)' }}>VOL. LXXV • NO. 354</div>
              <div>जनमत • PUBLIC VOICE ARCHIVE</div>
            </div>

            {/* Center Grand Serif Masthead */}
            <div
              onClick={() => navigateTo('/', 'discussions')}
              style={{ textAlign: 'center', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '14px', justifyContent: 'center' }}
            >
              <img
                src="/opinar_logo_vector.svg"
                alt="Opinar Emblem"
                width="42"
                height="36"
                style={{ height: '36px', objectFit: 'contain' }}
              />
              <div>
                <div
                  style={{
                    fontFamily: 'var(--font-serif)',
                    fontSize: '32px',
                    fontWeight: 900,
                    letterSpacing: '0.03em',
                    color: 'var(--ink-black)',
                    lineHeight: 1
                  }}
                >
                  THE OPINAR GAZETTE
                </div>
                <div
                  style={{
                    fontFamily: 'var(--font-editorial)',
                    fontStyle: 'italic',
                    fontSize: '12px',
                    color: 'var(--ink-slate)',
                    marginTop: '3px',
                    letterSpacing: '0.02em'
                  }}
                >
                  India’s Electoral Chronicle, Parliamentary Register &amp; Public Forum
                </div>
              </div>
            </div>

            {/* Right Ear: Dateline */}
            <div style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-slate)', letterSpacing: '0.08em', lineHeight: 1.5 }}>
              <div style={{ fontWeight: 700, color: 'var(--ink-black)' }}>{editionDate}</div>
              <div>REPUBLIC OF INDIA • GRATIS EDITION</div>
            </div>
          </div>
        </div>

        {/* 3. SECTION NAVIGATION & INDEX BAR */}
        <nav style={{ height: '48px', display: 'flex', alignItems: 'center', backgroundColor: 'var(--paper-sheet)' }}>
          <div className="container page-main-container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: '100%', gap: '14px' }}>

            {/* Compact Brand Mark (Always visible on mobile, and appears on desktop when scrolled) */}
            <div
              onClick={() => navigateTo('/', 'discussions')}
              style={{
                display: isScrolled ? 'flex' : 'flex',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer',
                flexShrink: 0,
                paddingRight: '8px',
                borderRight: '1px solid var(--rule-hairline)'
              }}
            >
              <img src="/opinar_logo_vector.svg" alt="Opinar" width="28" height="24" style={{ height: '24px', objectFit: 'contain' }} />
              <span
                className="brand-logo-text"
                style={{
                  fontFamily: 'var(--font-serif)',
                  fontSize: '17px',
                  fontWeight: 900,
                  letterSpacing: '0.03em',
                  color: 'var(--ink-black)'
                }}
              >
                OPINAR
              </span>
            </div>

            {/* Desktop Section Links */}
            <div ref={navMenusRef} className="desktop-nav" style={{ display: 'flex', height: '100%', alignItems: 'center', flexShrink: 0 }}>
              <button onClick={() => navigateTo('/', 'discussions')} style={navBtnStyle(activeTab === 'discussions')}>
                <SignalPulse size={13} />
                <span>Front Page</span>
              </button>

              <span style={{ height: '18px', width: '1px', backgroundColor: 'var(--rule-hairline)' }} />

              {/* Elections Dropdown */}
              <div
                style={{ position: 'relative', height: '100%', display: 'flex', alignItems: 'center' }}
                onMouseEnter={() => openDropdownHover('elections')}
                onMouseLeave={closeDropdownHover}
              >
                <button
                  onClick={() => setOpenMenu(openMenu === 'elections' ? null : 'elections')}
                  style={navBtnStyle(isElectionsActive)}
                >
                  <AssemblyPillar size={13} />
                  <span>Elections</span>
                  <span style={{ fontSize: '8px', opacity: 0.75 }}>{openMenu === 'elections' ? '▲' : '▼'}</span>
                </button>
                {openMenu === 'elections' && renderDropdownPanel(
                  'ELECTORAL ARCHIVE & TIERS',
                  ELECTION_TIERS,
                  (tier) => isElectionsActive && electionCategory === tier.id
                )}
              </div>

              <span style={{ height: '18px', width: '1px', backgroundColor: 'var(--rule-hairline)' }} />

              {/* Parliament Dropdown */}
              <div
                style={{ position: 'relative', height: '100%', display: 'flex', alignItems: 'center' }}
                onMouseEnter={() => openDropdownHover('parliament')}
                onMouseLeave={closeDropdownHover}
              >
                <button
                  onClick={() => setOpenMenu(openMenu === 'parliament' ? null : 'parliament')}
                  style={navBtnStyle(activeTab === 'parliament')}
                >
                  <EditorialFeed size={13} />
                  <span>Parliament</span>
                  <span style={{ fontSize: '8px', opacity: 0.75 }}>{openMenu === 'parliament' ? '▲' : '▼'}</span>
                </button>
                {openMenu === 'parliament' && renderDropdownPanel('LEGISLATIVE DOCKET & HANSARD', PARLIAMENT_ITEMS)}
              </div>

              <span style={{ height: '18px', width: '1px', backgroundColor: 'var(--rule-hairline)' }} />

              {/* Representatives Directory */}
              <button onClick={() => navigateTo('/directory', 'directory')} style={navBtnStyle(isLeadersActive)}>
                <span>Representatives</span>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '9.5px',
                    fontWeight: 700,
                    border: isLeadersActive ? '1px solid rgba(255,255,255,0.5)' : '1px solid var(--ink-black)',
                    padding: '0 4px'
                  }}
                >
                  4.1K
                </span>
              </button>

              <span style={{ height: '18px', width: '1px', backgroundColor: 'var(--rule-hairline)' }} />

              {/* Polls & Dispatches Dropdown */}
              <div
                style={{ position: 'relative', height: '100%', display: 'flex', alignItems: 'center' }}
                onMouseEnter={() => openDropdownHover('polls')}
                onMouseLeave={closeDropdownHover}
              >
                <button
                  onClick={() => setOpenMenu(openMenu === 'polls' ? null : 'polls')}
                  style={navBtnStyle(isPollsInsightsActive)}
                >
                  <BallotBox size={13} />
                  <span>Polls &amp; Dispatches</span>
                  <span style={{ fontSize: '8px', opacity: 0.75 }}>{openMenu === 'polls' ? '▲' : '▼'}</span>
                </button>
                {openMenu === 'polls' && renderDropdownPanel('PUBLIC BALLOTS & EDITORIAL DESK', POLL_INSIGHTS_ITEMS)}
              </div>
            </div>

            {/* Desktop Omni-Search */}
            <div ref={searchWrapRef} className="navbar-omnisearch-desktop navbar-omnisearch-wrap" style={{ position: 'relative', flex: '1 1 210px', maxWidth: '280px', minWidth: '150px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  backgroundColor: searchOpen ? 'var(--paper-sheet)' : 'var(--paper-canvas)',
                  border: searchOpen ? '1px solid var(--ink-black)' : '1px solid var(--rule-hairline)',
                  padding: '0 10px',
                  height: '32px'
                }}
              >
                <span style={{ color: 'var(--ink-slate)', display: 'flex', alignItems: 'center' }}>
                  <SearchIcon size={13} />
                </span>
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onFocus={() => setSearchOpen(true)}
                  onChange={(e) => { setSearchQuery(e.target.value); setActiveResultIdx(-1); setSearchOpen(true); }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Index: MP, MLA, State..."
                  aria-label="Global Gazette Index Search"
                  className="borderless-input"
                  style={{ padding: 0, fontSize: '12px', fontFamily: 'var(--font-sans)', width: '100%', height: '100%' }}
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => { setSearchQuery(''); setLeaderHits([]); }}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '11px', color: 'var(--ink-slate)', padding: 0 }}
                    aria-label="Clear search"
                  >
                    ✕
                  </button>
                ) : (
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', color: 'var(--ink-slate)', border: '1px solid var(--rule-hairline)', padding: '0 4px', flexShrink: 0 }}>
                    /
                  </span>
                )}
              </div>

              {searchOpen && (searchQuery.trim().length >= 2) && (
                <div
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 4px)',
                    right: 0,
                    width: '370px',
                    maxWidth: '90vw',
                    backgroundColor: 'var(--paper-sheet)',
                    border: '1px solid var(--ink-black)',
                    borderTop: '3px solid var(--ink-black)',
                    boxShadow: 'var(--shadow-dropdown)',
                    padding: '8px',
                    zIndex: 250,
                    maxHeight: '420px',
                    overflowY: 'auto'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '10px', fontFamily: 'var(--font-mono)', color: 'var(--ink-pewter)', padding: '2px 8px 6px', borderBottom: '1px solid var(--rule-light)', marginBottom: '6px' }}>
                    <span>GAZETTE ARCHIVE INDEX</span>
                    <span>{searchLoading ? 'INDEXING...' : `${combinedResults.length} ENTRIES`}</span>
                  </div>

                  {!searchLoading && combinedResults.length === 0 ? (
                    <div style={{ padding: '14px 10px', fontSize: '13px', fontFamily: 'var(--font-editorial)', fontStyle: 'italic', color: 'var(--ink-slate)', textAlign: 'center' }}>
                      No representative, state, or municipality matched “{searchQuery}”.
                    </div>
                  ) : (
                    combinedResults.map((item, idx) => (
                      <button
                        key={`${item.kind}-${item.id}`}
                        type="button"
                        onClick={() => {
                          if (item.kind === 'leader' && onSelectLeader) {
                            setSearchOpen(false);
                            setSearchQuery('');
                            onSelectLeader(item.id);
                          } else {
                            navigateTo(item.path);
                          }
                        }}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          background: idx === activeResultIdx ? 'var(--paper-tint)' : 'transparent',
                          border: 'none',
                          borderBottom: '1px solid var(--rule-light)',
                          padding: '8px 10px',
                          cursor: 'pointer',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px'
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontFamily: 'var(--font-serif)', fontSize: '13.5px', fontWeight: 700, color: 'var(--ink-black)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {item.label}
                          </div>
                          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-slate)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {item.sub}
                          </div>
                        </div>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 700, padding: '2px 6px', border: '1px solid var(--ink-black)', backgroundColor: 'var(--paper-tint)', color: 'var(--ink-black)', flexShrink: 0 }}>
                          {item.badge}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Desktop Right Actions */}
            <div className="desktop-nav" style={{ display: 'flex', gap: '8px', alignItems: 'center', flexShrink: 0 }}>
              {isAdmin && (
                <button onClick={() => handleNavClick('admin')} className="btn-secondary" style={{ height: '32px', padding: '0 10px', fontSize: '10.5px' }}>
                  DESK ADMIN
                </button>
              )}

              {user ? (
                <div ref={dropdownRef} style={{ position: 'relative' }}>
                  <div
                    onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                    title="Citizen Dossier Menu"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      cursor: 'pointer',
                      backgroundColor: profileDropdownOpen ? 'var(--paper-tint)' : 'var(--paper-sheet)',
                      border: '1px solid var(--ink-black)',
                      padding: '2px 10px 2px 3px'
                    }}
                  >
                    <img
                      src={userAvatar}
                      alt="Citizen Portrait"
                      style={{ width: '26px', height: '26px', border: '1px solid var(--rule-hairline)', backgroundColor: '#FFFFFF' }}
                    />
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, color: 'var(--ink-black)', maxWidth: '100px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {userProfile?.displayName || user.email?.split('@')[0]}
                    </span>
                    {isVerifiedStreak && <StreakBadge isVerified={true} size="15px" fontSize="10px" />}
                    <span style={{ fontSize: '8px', color: 'var(--ink-slate)' }}>
                      {profileDropdownOpen ? '▲' : '▼'}
                    </span>
                  </div>

                  {profileDropdownOpen && (
                    <div
                      style={{
                        position: 'absolute',
                        top: 'calc(100% + 4px)',
                        right: 0,
                        width: '250px',
                        backgroundColor: 'var(--paper-sheet)',
                        border: '1px solid var(--ink-black)',
                        borderTop: '3px solid var(--ink-black)',
                        boxShadow: 'var(--shadow-dropdown)',
                        padding: '12px',
                        zIndex: 240
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', paddingBottom: '10px', borderBottom: '1px solid var(--rule-hairline)', marginBottom: '8px' }}>
                        <img src={userAvatar} alt="User" style={{ width: '36px', height: '36px', border: '1px solid var(--ink-black)' }} />
                        <div style={{ overflow: 'hidden' }}>
                          <div style={{ fontFamily: 'var(--font-serif)', fontSize: '14px', fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {userProfile?.displayName || user.email?.split('@')[0]}
                          </div>
                          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-pewter)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {user.email}
                          </div>
                        </div>
                      </div>
                      <div style={{ backgroundColor: 'var(--paper-tint)', border: '1px solid var(--rule-hairline)', padding: '6px 10px', marginBottom: '8px', fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-charcoal)' }}>
                        § {userProfile?.constituency || 'Mumbai South'}, {userProfile?.state || 'MH'}
                      </div>
                      <button onClick={() => { setProfileModalOpen(true); setProfileDropdownOpen(false); }} className="btn-ghost" style={{ width: '100%', textAlign: 'left', padding: '8px 10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span>I.</span> Edit Citizen Dossier
                      </button>
                      <button onClick={() => { setAvatarModalOpen(true); setProfileDropdownOpen(false); }} className="btn-ghost" style={{ width: '100%', textAlign: 'left', padding: '8px 10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span>II.</span> Engraving Portrait
                      </button>
                      <button onClick={() => { logout(); setProfileDropdownOpen(false); }} className="btn-ghost" style={{ width: '100%', textAlign: 'left', padding: '8px 10px', display: 'flex', alignItems: 'center', gap: '8px', borderTop: '1px solid var(--rule-light)', marginTop: '4px' }}>
                        <span>✕</span> Sign Out
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <button onClick={handleRegisterClick} className="btn-primary" style={{ height: '32px', padding: '0 14px', fontSize: '11px' }}>
                  REGISTER VOTER
                </button>
              )}
            </div>

            {/* Mobile Hamburger Toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="mobile-hamburger"
              aria-label="Toggle Gazette Index"
              style={{ display: 'none', background: 'none', border: '1px solid var(--ink-black)', fontSize: '15px', fontFamily: 'var(--font-mono)', cursor: 'pointer', padding: '4px 10px', color: 'var(--ink-black)' }}
            >
              {mobileMenuOpen ? '✕ CLOSE' : '☰ SECTIONS'}
            </button>
          </div>
        </nav>

        {/* Mobile Slide-Down Broadsheet Index Drawer */}
        {mobileMenuOpen && (
          <div style={{ backgroundColor: 'var(--paper-sheet)', borderTop: '2px solid var(--ink-black)', padding: '14px 16px 20px', display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '80vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: 'var(--paper-canvas)', border: '1px solid var(--ink-black)', padding: '0 10px', height: '38px' }}>
              <SearchIcon size={14} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setSearchOpen(true); }}
                onKeyDown={handleSearchKeyDown}
                placeholder="Search MP, MLA, State or City..."
                className="borderless-input"
                style={{ padding: 0, fontSize: '13px', width: '100%' }}
              />
            </div>

            {searchQuery.trim().length >= 2 && combinedResults.length > 0 && (
              <div style={{ border: '1px solid var(--ink-black)', padding: '6px', backgroundColor: 'var(--paper-canvas)' }}>
                {combinedResults.slice(0, 6).map((item) => (
                  <button
                    key={`mob-${item.kind}-${item.id}`}
                    type="button"
                    onClick={() => navigateTo(item.path)}
                    style={{ width: '100%', textAlign: 'left', background: 'none', border: 'none', padding: '8px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--rule-hairline)' }}
                  >
                    <div>
                      <div style={{ fontSize: '13px', fontFamily: 'var(--font-serif)', fontWeight: 700, color: 'var(--ink-black)' }}>{item.label}</div>
                      <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--ink-slate)' }}>{item.sub}</div>
                    </div>
                    <span className="badge badge-verified">{item.badge}</span>
                  </button>
                ))}
              </div>
            )}

            <button onClick={() => navigateTo('/', 'discussions')} className="btn-ghost" style={{ textAlign: 'left', padding: '10px', justifyContent: 'flex-start', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <SignalPulse size={15} /> <span>I. Front Page (Civic Pulse)</span>
            </button>

            <button onClick={() => setMobileElectionsOpen(!mobileElectionsOpen)} className="btn-ghost" style={{ textAlign: 'left', padding: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><AssemblyPillar size={15} /> II. Electoral Archives</span>
              <span style={{ fontSize: '10px' }}>{mobileElectionsOpen ? '▲' : '▼'}</span>
            </button>
            {mobileElectionsOpen && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', paddingLeft: '14px', borderLeft: '2px solid var(--ink-black)', marginLeft: '10px' }}>
                {ELECTION_TIERS.map(t => (
                  <button key={t.id} onClick={() => navigateTo(t.path, 'elections')} className="btn-ghost" style={{ textAlign: 'left', padding: '7px 10px', fontSize: '11.5px' }}>
                    {t.numeral} {t.label}
                  </button>
                ))}
              </div>
            )}

            <button onClick={() => navigateTo('/parliament', 'parliament')} className="btn-ghost" style={{ textAlign: 'left', padding: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <EditorialFeed size={15} /> <span>III. Parliament Bills &amp; MLCs</span>
            </button>
            <button onClick={() => navigateTo('/directory', 'directory')} className="btn-ghost" style={{ textAlign: 'left', padding: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AssemblyPillar size={15} /> <span>IV. Representatives (4,111+)</span>
            </button>
            <button onClick={() => navigateTo('/polls', 'polls')} className="btn-ghost" style={{ textAlign: 'left', padding: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <BallotBox size={15} /> <span>V. Polls &amp; Standings</span>
            </button>
            <button onClick={() => navigateTo('/insights', 'insights')} className="btn-ghost" style={{ textAlign: 'left', padding: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <EditorialFeed size={15} /> <span>VI. Editorial Dispatches</span>
            </button>

            <div style={{ borderTop: '1px solid var(--rule-hairline)', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {isAdmin && (
                <button onClick={() => handleNavClick('admin')} className="btn-secondary" style={{ width: '100%' }}>
                  DESK ADMIN PANEL
                </button>
              )}
              {user ? (
                <>
                  <button onClick={() => { setProfileModalOpen(true); setMobileMenuOpen(false); }} className="btn-secondary" style={{ width: '100%' }}>
                    Edit Citizen Dossier
                  </button>
                  <button onClick={logout} className="btn-danger" style={{ width: '100%' }}>
                    Sign Out ({user.email?.split('@')[0]})
                  </button>
                </>
              ) : (
                <button onClick={() => { if (handleRegisterClick) handleRegisterClick(); setMobileMenuOpen(false); }} className="btn-primary" style={{ width: '100%' }}>
                  REGISTER VOTER
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Mobile Bottom Section Bar */}
      <nav className="mobile-bottom-nav" aria-label="Mobile quick navigation">
        {[
          { id: 'discussions', label: 'Front', path: '/', icon: SignalPulse },
          { id: 'elections', label: 'Atlas', path: '/elections/map', icon: AssemblyPillar },
          { id: 'parliament', label: 'Bills', path: '/parliament', icon: EditorialFeed },
          { id: 'directory', label: 'Leaders', path: '/directory', icon: AssemblyPillar },
          { id: 'polls', label: 'Ballots', path: '/polls', icon: BallotBox }
        ].map((item) => {
          const IconComp = item.icon;
          const active = item.id === activeTab || (item.id === 'elections' && isElectionsActive) || (item.id === 'directory' && isLeadersActive);
          return (
            <button
              key={`mob-bar-${item.id}`}
              type="button"
              onClick={() => navigateTo(item.path, item.id)}
              style={{
                background: active ? 'var(--ink-black)' : 'transparent',
                border: 'none',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '2px',
                cursor: 'pointer',
                color: active ? '#FFFFFF' : 'var(--ink-slate)',
                fontFamily: 'var(--font-mono)',
                fontWeight: active ? 700 : 600,
                fontSize: '9.5px',
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                padding: '5px 10px'
              }}
            >
              <IconComp size={15} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <AvatarSelectionModal isOpen={avatarModalOpen} onClose={() => setAvatarModalOpen(false)} />
      <ProfileModal isOpen={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
    </>
  );
}
