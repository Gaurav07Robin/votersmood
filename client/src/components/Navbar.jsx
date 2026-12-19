import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import AvatarSelectionModal from './AvatarSelectionModal';
import ProfileModal from './ProfileModal';
import StreakBadge from './StreakBadge';
import statesDistrictsData from '../data/india_states_districts.json';
import municipalData from '../data/municipal_elections_data.json';

const EditorialFeed = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z" />
    <path d="M7 7h10" />
    <path d="M7 11h10" />
    <path d="M7 15h6" />
  </svg>
);

const BallotBox = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M18 20V10M12 20V4M6 20v-6" />
  </svg>
);

const AssemblyPillar = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M3 21h18M3 7h18M6 7v14M10 7v14M14 7v14M18 7v14M12 3l9 4H3l9-4z" />
  </svg>
);

const SignalPulse = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
  </svg>
);

const SearchIcon = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
    <circle cx="11" cy="11" r="7" />
    <path d="m21 21-4.35-4.35" />
  </svg>
);

const ELECTION_TIERS = [
  { id: 'MAP', label: 'Interactive India Map', desc: '543 Lok Sabha PCs, States & Districts SVG Atlas', badge: 'ATLAS', path: '/elections/map', icon: '🧭' },
  { id: 'LOK_SABHA', label: 'Lok Sabha (General)', desc: '543 Parliamentary seats (1952–2024)', badge: '543 SEATS', path: '/elections/lok-sabha', icon: '🏛️' },
  { id: 'ASSEMBLY', label: 'State Assemblies & MLC', desc: 'Vidhan Sabha cycles across 31 States & UTs', badge: '31 STATES', path: '/elections/state', icon: '🗳️' },
  { id: 'MUNICIPAL', label: 'Municipal & Wards', desc: 'Mahanagar Palika, Nagar Palika & Ward breakdowns', badge: `${municipalData.length} BODIES`, path: '/elections/municipal', icon: '🏙️' },
  { id: 'PANCHAYAT', label: 'Panchayati Raj (Rural)', desc: 'Zilla Parishad, Block Samiti & Gram tiers', badge: '700+ DIST', path: '/elections/panchayats', icon: '🌾' },
  { id: 'BY_ELECTION', label: 'By-Elections Radar', desc: 'Lok Sabha, Assembly & local bypoll results', badge: 'BYPOLLS', path: '/elections/by-elections', icon: '⚡' }
];

const PARLIAMENT_ITEMS = [
  { id: 'bills', label: 'Bills & Citizen Vote', desc: 'Plain-English Union & State Bills + support polls', badge: 'NEW', path: '/parliament', icon: '📜' },
  { id: 'speeches', label: 'Notable Speeches', desc: 'Landmark Lok Sabha & Assembly debate stances', badge: 'DEBATES', path: '/parliament?tab=speeches', icon: '🎤' },
  { id: 'mlc', label: 'Vidhan Parishad (MLCs)', desc: 'Bicameral councils across 6 Indian states', badge: '6 STATES', path: '/parliament?tab=mlc', icon: '🏛️' }
];

const POLL_INSIGHTS_ITEMS = [
  { id: 'polls-live', label: 'Live Citizen Sentiment Polls', desc: 'Vote on ongoing elections & civic surveys', badge: 'LIVE', path: '/polls', icon: '📊' },
  { id: 'polls-leaderboard', label: 'Leader Approval Scorecards', desc: 'See citizen satisfaction & backing rankings', badge: 'TOP RATED', path: '/polls?view=leaderboard', icon: '⭐' },
  { id: 'insights-stories', label: 'Civic Insights & Briefs', desc: 'Trending political radar & election analysis', badge: 'DISPATCH', path: '/insights', icon: '📰' }
];

const slugify = (val) => String(val || '').replace(/&/g, 'and').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export default function Navbar({ activeTab = 'discussions', electionCategory = 'LOK_SABHA', setActiveTab, onNavigatePath, onSelectLeader, openRegisterModal: propOpenRegisterModal }) {
  const { user, userProfile, logout, isAdmin, openRegisterModal: contextOpenRegisterModal } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileElectionsOpen, setMobileElectionsOpen] = useState(false);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState(null); // 'elections' | 'polls' | null
  const [isScrolled, setIsScrolled] = useState(false);

  // Live dynamic signal ticker states
  const [tickerItems, setTickerItems] = useState([
    { label: '4,111+ MPs & MLAs tracked • Tap any leader profile to cast a 1-tap satisfaction vote', tag: 'SCORECARDS', path: '/directory' },
    { label: 'Election Archive: 1952–2024 Lok Sabha & State Assembly constituency returns', tag: 'ELECTIONS', path: '/elections/lok-sabha' },
    { label: 'Explore Municipal Corporations & By-Election battlegrounds across India', tag: 'LOCAL BODIES', path: '/elections/municipal' }
  ]);
  const [tickerIndex, setTickerIndex] = useState(0);
  const [tickerPaused, setTickerPaused] = useState(false);

  // Omni-search state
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

  // Scroll listener for dynamic sticky compact bar
  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 28);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Fetch live signals & leaderboard to enrich dynamic top ticker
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
          label: `${totalVotes.toLocaleString()} verified & citizen poll votes recorded live`,
          tag: 'POLL PULSE',
          path: '/polls'
        });
      }
      if (signals?.recentActivity?.[0]) {
        dynamicItems.push({
          label: signals.recentActivity[0].replace(/^•\s*/, ''),
          tag: 'LIVE ACTIVITY',
          path: '/polls'
        });
      }
      if (lb?.leaders?.length > 0) {
        const top = lb.leaders[0];
        const ratingPart = top.pulse?.totalRatings > 0
          ? ` — ${top.pulse.approvalPct}% approval (${top.pulse.totalRatings} ratings)`
          : ` (${top.constituency}, ${top.state})`;
        dynamicItems.push({
          label: `Featured Profile: ${top.name} (${top.party})${ratingPart}`,
          tag: 'LEADER PULSE',
          path: `/directory/${top.id}`
        });
      }
      dynamicItems.push(
        { label: 'Compare Lok Sabha & State Assembly returns across 31 States & UTs', tag: 'EXPLORE', path: '/elections/state' },
        { label: `Municipal & By-Election tracker: ${municipalData.length} urban bodies covered`, tag: 'CIVIC TIERS', path: '/elections/municipal' }
      );
      if (dynamicItems.length > 0) setTickerItems(dynamicItems);
    });
    return () => { active = false; };
  }, []);

  // Rotate live ticker
  useEffect(() => {
    if (tickerPaused || tickerItems.length <= 1) return;
    const id = setInterval(() => {
      setTickerIndex((i) => (i + 1) % tickerItems.length);
    }, 4500);
    return () => clearInterval(id);
  }, [tickerPaused, tickerItems.length]);

  // Keyboard shortcuts (Ctrl+K or '/' opens Omni-Search, Esc closes dropdowns)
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

  // Outside click closes menus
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

  // Debounced Leader Omni-Search API call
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

  // Instant local State + Municipal matching for Omni-Search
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
    const list = [
      ...leaderHits.map(l => ({
        kind: 'leader',
        id: l.id,
        label: l.name,
        sub: `${l.party || 'IND'} • ${l.constituency || 'Constituency'}, ${l.state || ''}`,
        badge: l.pulse?.totalRatings > 0 ? `${l.pulse.approvalPct}% 👍` : (l.type === 'MP_LS' ? 'MP' : 'MLA'),
        path: `/directory/${l.id}`
      })),
      ...localMatches.states.map(s => ({ ...s, badge: 'STATE' })),
      ...localMatches.municipals.map(m => ({ ...m, badge: 'MUNICIPAL' }))
    ];
    return list;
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

  return (
    <>
      <header
        style={{
          width: '100%',
          position: 'sticky',
          top: 0,
          zIndex: 100,
          backgroundColor: isScrolled ? 'rgba(255, 255, 255, 0.94)' : '#FFFFFF',
          backdropFilter: isScrolled ? 'blur(14px)' : 'none',
          borderBottom: '1px solid var(--border-subtle)',
          boxShadow: isScrolled ? '0 6px 24px rgba(15, 23, 42, 0.08)' : 'none',
          transition: 'background-color 180ms ease, box-shadow 200ms ease'
        }}
      >
        {/* Dynamic Top Live Civic Signal Strip (Collapses gracefully on scroll) */}
        <div
          className="gazette-top-tagline"
          onMouseEnter={() => setTickerPaused(true)}
          onMouseLeave={() => setTickerPaused(false)}
          style={{
            backgroundColor: '#0F172A',
            color: '#F8FAFC',
            overflow: 'hidden',
            maxHeight: isScrolled ? '0px' : '32px',
            opacity: isScrolled ? 0 : 1,
            transition: 'max-height 220ms ease, opacity 180ms ease',
            borderBottom: isScrolled ? 'none' : '1px solid #1E293B'
          }}
        >
          <div className="container" style={{ height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', fontSize: '11.5px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 700, color: '#34D399', letterSpacing: '0.06em', flexShrink: 0 }}>
                <span className="live-pulse-dot" />
                LIVE PULSE
              </span>
              <button
                type="button"
                onClick={() => navigateTo(activeTicker.path)}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  color: '#E2E8F0',
                  fontSize: '11.5px',
                  fontFamily: 'var(--font-sans)',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  textAlign: 'left'
                }}
                title="Click to open"
              >
                <span style={{ backgroundColor: 'rgba(255,255,255,0.12)', color: '#FDE68A', padding: '1px 6px', borderRadius: '4px', fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 700, marginRight: '8px' }}>
                  {activeTicker.tag}
                </span>
                {activeTicker.label} →
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
              {tickerItems.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Signal ${idx + 1}`}
                  onClick={() => setTickerIndex(idx)}
                  style={{
                    width: idx === tickerIndex ? '16px' : '6px',
                    height: '6px',
                    borderRadius: '99px',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    backgroundColor: idx === tickerIndex ? '#34D399' : 'rgba(255,255,255,0.28)',
                    transition: 'width 180ms ease, background-color 180ms ease'
                  }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Main Navigation Bar */}
        <nav style={{ height: isScrolled ? '58px' : '64px', display: 'flex', alignItems: 'center', transition: 'height 180ms ease' }}>
          <div className="container page-main-container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: '100%', gap: '16px' }}>

            {/* Left: Brand Identity */}
            <div
              onClick={() => navigateTo('/', 'discussions')}
              style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', flexShrink: 0 }}
            >
              <div style={{ color: 'var(--bg-navy-authority)', display: 'flex', alignItems: 'center' }}>
                <img src="/opinar_logo_vector.svg" alt="Opinar Logo" width="44" height="38" style={{ height: '38px', objectFit: 'contain' }} />
              </div>
              <div className="gazette-top-tagline" style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', letterSpacing: '0.14em', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  जनमत • PUBLIC VOICE
                </span>
              </div>
            </div>

            {/* Desktop Center Interactive Menus */}
            <div ref={navMenusRef} className="desktop-nav" style={{ display: 'flex', gap: '18px', height: '100%', alignItems: 'center', flexShrink: 0 }}>
              {/* 1. Pulse / Home */}
              <button
                onClick={() => navigateTo('/', 'discussions')}
                style={{
                  height: '100%',
                  background: 'none',
                  border: 'none',
                  borderBottom: activeTab === 'discussions' ? '2px solid var(--bg-navy-authority)' : '2px solid transparent',
                  color: activeTab === 'discussions' ? 'var(--text-primary)' : 'var(--text-muted)',
                  fontWeight: activeTab === 'discussions' ? 700 : 500,
                  fontSize: '13.5px',
                  cursor: 'pointer',
                  padding: '0 4px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <SignalPulse size={15} />
                <span>Pulse</span>
              </button>

              {/* 2. Elections Mega Dropdown */}
              <div
                style={{ position: 'relative', height: '100%', display: 'flex', alignItems: 'center' }}
                onMouseEnter={() => openDropdownHover('elections')}
                onMouseLeave={closeDropdownHover}
              >
                <button
                  onClick={() => setOpenMenu(openMenu === 'elections' ? null : 'elections')}
                  style={{
                    height: '100%',
                    background: 'none',
                    border: 'none',
                    borderBottom: isElectionsActive ? '2px solid var(--bg-navy-authority)' : '2px solid transparent',
                    color: isElectionsActive ? 'var(--text-primary)' : 'var(--text-muted)',
                    fontWeight: isElectionsActive ? 700 : 500,
                    fontSize: '13.5px',
                    cursor: 'pointer',
                    padding: '0 4px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px'
                  }}
                >
                  <AssemblyPillar size={15} />
                  <span>Elections</span>
                  <span style={{ fontSize: '9px', opacity: 0.7 }}>{openMenu === 'elections' ? '▲' : '▼'}</span>
                </button>

                {openMenu === 'elections' && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: '-20px',
                      width: '340px',
                      paddingTop: '4px',
                      zIndex: 220
                    }}
                  >
                    <div
                      style={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E2E8F0',
                        borderRadius: '14px',
                        boxShadow: '0 16px 36px -6px rgba(15, 23, 42, 0.16)',
                        padding: '10px'
                      }}
                    >
                    <div style={{ fontSize: '10px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-muted)', padding: '4px 10px 8px', letterSpacing: '0.08em' }}>
                      DEMOCRATIC TIERS
                    </div>
                    {ELECTION_TIERS.map((tier) => {
                      const activeSub = isElectionsActive && electionCategory === tier.id;
                      return (
                        <button
                          key={tier.id}
                          onClick={() => navigateTo(tier.path, 'elections')}
                          style={{
                            width: '100%',
                            textAlign: 'left',
                            background: activeSub ? '#F0F9FF' : 'transparent',
                            border: activeSub ? '1px solid #BAE6FD' : '1px solid transparent',
                            borderRadius: '10px',
                            padding: '9px 10px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: '10px',
                            marginBottom: '4px'
                          }}
                        >
                          <span style={{ fontSize: '18px', lineHeight: 1.1 }}>{tier.icon}</span>
                          <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                              <span style={{ fontWeight: 700, fontSize: '13px', color: 'var(--text-primary)' }}>{tier.label}</span>
                              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 700, padding: '1px 6px', borderRadius: '4px', backgroundColor: '#F1F5F9', color: '#0369A1' }}>
                                {tier.badge}
                              </span>
                            </div>
                            <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>{tier.desc}</div>
                          </div>
                        </button>
                      );
                    })}
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Parliament & Bills Dropdown */}
              <div
                style={{ position: 'relative', height: '100%', display: 'flex', alignItems: 'center' }}
                onMouseEnter={() => openDropdownHover('parliament')}
                onMouseLeave={closeDropdownHover}
              >
                <button
                  onClick={() => setOpenMenu(openMenu === 'parliament' ? null : 'parliament')}
                  style={{
                    height: '100%',
                    background: 'none',
                    border: 'none',
                    borderBottom: activeTab === 'parliament' ? '2px solid var(--bg-navy-authority)' : '2px solid transparent',
                    color: activeTab === 'parliament' ? 'var(--text-primary)' : 'var(--text-muted)',
                    fontWeight: activeTab === 'parliament' ? 700 : 500,
                    fontSize: '13.5px',
                    cursor: 'pointer',
                    padding: '0 4px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px'
                  }}
                >
                  <EditorialFeed size={15} />
                  <span>Parliament</span>
                  <span style={{ fontSize: '9px', opacity: 0.7 }}>{openMenu === 'parliament' ? '▲' : '▼'}</span>
                </button>

                {openMenu === 'parliament' && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 4px)',
                      left: '-12px',
                      width: '320px',
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: '14px',
                      boxShadow: '0 16px 36px -6px rgba(15, 23, 42, 0.16)',
                      padding: '10px',
                      zIndex: 220
                    }}
                  >
                    {PARLIAMENT_ITEMS.map((item) => (
                      <button
                        key={item.id}
                        onClick={() => navigateTo(item.path)}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          background: 'transparent',
                          border: '1px solid transparent',
                          borderRadius: '10px',
                          padding: '9px 10px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '10px',
                          marginBottom: '4px'
                        }}
                      >
                        <span style={{ fontSize: '18px', lineHeight: 1.1 }}>{item.icon}</span>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontWeight: 700, fontSize: '13px', color: 'var(--text-primary)' }}>{item.label}</span>
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 700, padding: '1px 6px', borderRadius: '4px', backgroundColor: '#EFF6FF', color: '#1D4ED8' }}>
                              {item.badge}
                            </span>
                          </div>
                          <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>{item.desc}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 4. Leaders Directory */}
              <button
                onClick={() => navigateTo('/directory', 'directory')}
                style={{
                  height: '100%',
                  background: 'none',
                  border: 'none',
                  borderBottom: isLeadersActive ? '2px solid var(--bg-navy-authority)' : '2px solid transparent',
                  color: isLeadersActive ? 'var(--text-primary)' : 'var(--text-muted)',
                  fontWeight: isLeadersActive ? 700 : 500,
                  fontSize: '13.5px',
                  cursor: 'pointer',
                  padding: '0 4px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <AssemblyPillar size={15} />
                <span>Leaders</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 700, backgroundColor: '#EFF6FF', color: '#1D4ED8', padding: '1px 5px', borderRadius: '99px' }}>
                  4.1k
                </span>
              </button>

              {/* 4. Polls & Insights Dropdown */}
              <div
                style={{ position: 'relative', height: '100%', display: 'flex', alignItems: 'center' }}
                onMouseEnter={() => openDropdownHover('polls')}
                onMouseLeave={closeDropdownHover}
              >
                <button
                  onClick={() => setOpenMenu(openMenu === 'polls' ? null : 'polls')}
                  style={{
                    height: '100%',
                    background: 'none',
                    border: 'none',
                    borderBottom: isPollsInsightsActive ? '2px solid var(--bg-navy-authority)' : '2px solid transparent',
                    color: isPollsInsightsActive ? 'var(--text-primary)' : 'var(--text-muted)',
                    fontWeight: isPollsInsightsActive ? 700 : 500,
                    fontSize: '13.5px',
                    cursor: 'pointer',
                    padding: '0 4px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px'
                  }}
                >
                  <BallotBox size={15} />
                  <span>Polls & Insights</span>
                  <span style={{ fontSize: '9px', opacity: 0.7 }}>{openMenu === 'polls' ? '▲' : '▼'}</span>
                </button>

                {openMenu === 'polls' && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 4px)',
                      left: '-12px',
                      width: '320px',
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: '14px',
                      boxShadow: '0 16px 36px -6px rgba(15, 23, 42, 0.16)',
                      padding: '10px',
                      zIndex: 220
                    }}
                  >
                    {POLL_INSIGHTS_ITEMS.map((item) => (
                      <button
                        key={item.id}
                        onClick={() => navigateTo(item.path)}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          background: 'transparent',
                          border: '1px solid transparent',
                          borderRadius: '10px',
                          padding: '9px 10px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '10px',
                          marginBottom: '4px'
                        }}
                      >
                        <span style={{ fontSize: '18px', lineHeight: 1.1 }}>{item.icon}</span>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontWeight: 700, fontSize: '13px', color: 'var(--text-primary)' }}>{item.label}</span>
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 700, padding: '1px 6px', borderRadius: '4px', backgroundColor: '#ECFDF5', color: '#047857' }}>
                              {item.badge}
                            </span>
                          </div>
                          <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>{item.desc}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Desktop Dynamic Global Omni-Search Bar */}
            <div ref={searchWrapRef} className="navbar-omnisearch-desktop navbar-omnisearch-wrap" style={{ position: 'relative', flex: '1 1 240px', maxWidth: '300px', minWidth: '165px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  backgroundColor: searchOpen ? '#FFFFFF' : '#F4F4F5',
                  border: searchOpen ? '1px solid var(--bg-navy-authority)' : '1px solid #E4E4E7',
                  borderRadius: '99px',
                  padding: '0 12px',
                  height: '36px',
                  boxShadow: searchOpen ? '0 0 0 3px rgba(15, 23, 42, 0.08)' : 'none',
                  transition: 'all 150ms ease'
                }}
              >
                <span style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center' }}>
                  <SearchIcon size={14} />
                </span>
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onFocus={() => setSearchOpen(true)}
                  onChange={(e) => { setSearchQuery(e.target.value); setActiveResultIdx(-1); setSearchOpen(true); }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Search MP, MLA, State, City..."
                  aria-label="Global Search"
                  className="borderless-input"
                  style={{ padding: 0, fontSize: '12.5px', width: '100%', height: '100%' }}
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => { setSearchQuery(''); setLeaderHits([]); }}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '12px', color: 'var(--text-muted)', padding: 0 }}
                    aria-label="Clear search"
                  >
                    ✕
                  </button>
                ) : (
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', color: '#71717A', backgroundColor: '#E4E4E7', padding: '1px 5px', borderRadius: '4px', flexShrink: 0 }}>
                    /
                  </span>
                )}
              </div>

              {searchOpen && (searchQuery.trim().length >= 2) && (
                <div
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 8px)',
                    right: 0,
                    width: '370px',
                    maxWidth: '90vw',
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: '14px',
                    boxShadow: '0 18px 40px -8px rgba(15, 23, 42, 0.2)',
                    padding: '10px',
                    zIndex: 250,
                    maxHeight: '420px',
                    overflowY: 'auto'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '10px', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', padding: '2px 8px 6px', borderBottom: '1px solid #F1F5F9', marginBottom: '6px' }}>
                    <span>INSTANT SEARCH</span>
                    <span>{searchLoading ? 'SEARCHING...' : `${combinedResults.length} MATCHES`}</span>
                  </div>

                  {!searchLoading && combinedResults.length === 0 ? (
                    <div style={{ padding: '14px 10px', fontSize: '12.5px', color: 'var(--text-muted)', textAlign: 'center' }}>
                      No representative, state, or city matched "{searchQuery}".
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
                          background: idx === activeResultIdx ? '#F0F9FF' : 'transparent',
                          border: 'none',
                          borderRadius: '8px',
                          padding: '8px 10px',
                          cursor: 'pointer',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px'
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {item.label}
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {item.sub}
                          </div>
                        </div>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 700, padding: '2px 6px', borderRadius: '5px', backgroundColor: item.kind === 'leader' ? '#EFF6FF' : item.kind === 'state' ? '#ECFDF5' : '#FEF3C7', color: item.kind === 'leader' ? '#1D4ED8' : item.kind === 'state' ? '#047857' : '#92400E', flexShrink: 0 }}>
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
                <button onClick={() => handleNavClick('admin')} className="btn-authority" style={{ height: '34px', padding: '0 12px', fontSize: '11.5px' }}>
                  ADMIN
                </button>
              )}

              {user ? (
                <div ref={dropdownRef} style={{ position: 'relative' }}>
                  <div
                    onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                    title="Open Citizen Profile Menu"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      cursor: 'pointer',
                      backgroundColor: profileDropdownOpen ? '#F1F5F9' : 'var(--bg-canvas)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '20px',
                      padding: '3px 10px 3px 3px'
                    }}
                  >
                    <img
                      src={userAvatar}
                      alt="Profile Avatar"
                      style={{ width: '28px', height: '28px', borderRadius: '50%', border: '1px solid var(--border-subtle)', backgroundColor: '#FFFFFF' }}
                    />
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)', maxWidth: '100px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {userProfile?.displayName || user.email?.split('@')[0]}
                    </span>
                    {isVerifiedStreak && <StreakBadge isVerified={true} size="15px" fontSize="10px" />}
                    <span style={{ fontSize: '9px', color: 'var(--text-muted)' }}>
                      {profileDropdownOpen ? '▲' : '▼'}
                    </span>
                  </div>

                  {profileDropdownOpen && (
                    <div
                      style={{
                        position: 'absolute',
                        top: 'calc(100% + 8px)',
                        right: 0,
                        width: '250px',
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E2E8F0',
                        borderRadius: '12px',
                        boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)',
                        padding: '12px',
                        zIndex: 220
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', paddingBottom: '10px', borderBottom: '1px solid #F1F5F9', marginBottom: '8px' }}>
                        <img src={userAvatar} alt="User Avatar" style={{ width: '36px', height: '36px', borderRadius: '50%', border: '1px solid #E2E8F0' }} />
                        <div style={{ overflow: 'hidden' }}>
                          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '12.5px', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {userProfile?.displayName || user.email?.split('@')[0]}
                          </div>
                          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {user.email}
                          </div>
                        </div>
                      </div>
                      <div style={{ backgroundColor: '#F8FAFC', borderRadius: '6px', padding: '8px 10px', marginBottom: '8px', fontSize: '12.5px', color: '#475569' }}>
                        📍 {userProfile?.constituency || 'Mumbai South'}, {userProfile?.state || 'MH'}
                      </div>
                      <button onClick={() => { setProfileModalOpen(true); setProfileDropdownOpen(false); }} className="btn-ghost" style={{ width: '100%', textAlign: 'left', fontSize: '12.5px', padding: '8px 10px', borderRadius: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span>✏️</span> Edit Profile
                      </button>
                      <button onClick={() => { setAvatarModalOpen(true); setProfileDropdownOpen(false); }} className="btn-ghost" style={{ width: '100%', textAlign: 'left', fontSize: '12.5px', padding: '8px 10px', borderRadius: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span>🎨</span> Change 2D Avatar
                      </button>
                      <button onClick={() => { logout(); setProfileDropdownOpen(false); }} className="btn-ghost" style={{ width: '100%', textAlign: 'left', fontSize: '12.5px', padding: '8px 10px', borderRadius: '6px', display: 'flex', alignItems: 'center', gap: '8px', color: '#DC2626', fontWeight: 700 }}>
                        <span>🚪</span> Sign Out
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <button onClick={handleRegisterClick} className="btn-primary" style={{ height: '34px', padding: '0 14px', fontSize: '12px' }}>
                  REGISTER VOTER
                </button>
              )}
            </div>

            {/* Mobile Hamburger Toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="mobile-hamburger"
              aria-label="Toggle navigation menu"
              style={{ display: 'none', background: 'none', border: 'none', fontSize: '22px', cursor: 'pointer', padding: '4px 8px', color: 'var(--text-primary)' }}
            >
              {mobileMenuOpen ? '✕' : '☰'}
            </button>
          </div>
        </nav>

        {/* Mobile Slide-Down Drawer (with Omni-Search + Sub-Tiers) */}
        {mobileMenuOpen && (
          <div style={{ backgroundColor: '#FFFFFF', borderTop: '1px solid var(--border-subtle)', padding: '12px 16px 18px', display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '78vh', overflowY: 'auto' }}>
            {/* Mobile Search */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: '#F4F4F5', border: '1px solid #E4E4E7', borderRadius: '10px', padding: '0 10px', height: '40px' }}>
              <SearchIcon size={15} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setSearchOpen(true); }}
                onKeyDown={handleSearchKeyDown}
                placeholder="Search any MP, MLA, State or City..."
                className="borderless-input"
                style={{ padding: 0, fontSize: '13.5px', width: '100%' }}
              />
            </div>

            {searchQuery.trim().length >= 2 && combinedResults.length > 0 && (
              <div style={{ border: '1px solid #E2E8F0', borderRadius: '10px', padding: '6px', backgroundColor: '#F8FAFC' }}>
                {combinedResults.slice(0, 6).map((item) => (
                  <button
                    key={`mob-${item.kind}-${item.id}`}
                    type="button"
                    onClick={() => navigateTo(item.path)}
                    style={{ width: '100%', textAlign: 'left', background: 'none', border: 'none', padding: '8px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #E2E8F0' }}
                  >
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>{item.label}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{item.sub}</div>
                    </div>
                    <span style={{ fontSize: '10px', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>{item.badge}</span>
                  </button>
                ))}
              </div>
            )}

            <button onClick={() => navigateTo('/', 'discussions')} className="btn-ghost" style={{ textAlign: 'left', padding: '10px 12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <SignalPulse size={16} /> <span>India Civic Pulse (Home)</span>
            </button>

            <button onClick={() => setMobileElectionsOpen(!mobileElectionsOpen)} className="btn-ghost" style={{ textAlign: 'left', padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><AssemblyPillar size={16} /> Elections Explorer</span>
              <span style={{ fontSize: '11px' }}>{mobileElectionsOpen ? '▲' : '▼'}</span>
            </button>
            {mobileElectionsOpen && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', paddingLeft: '14px', borderLeft: '2px solid #E2E8F0', marginLeft: '12px' }}>
                {ELECTION_TIERS.map(t => (
                  <button key={t.id} onClick={() => navigateTo(t.path, 'elections')} className="btn-ghost" style={{ textAlign: 'left', padding: '8px 10px', fontSize: '13px' }}>
                    {t.icon} {t.label}
                  </button>
                ))}
              </div>
            )}

            <button onClick={() => navigateTo('/directory', 'directory')} className="btn-ghost" style={{ textAlign: 'left', padding: '10px 12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AssemblyPillar size={16} /> <span>Leaders Directory (4,111+)</span>
            </button>
            <button onClick={() => navigateTo('/parliament', 'parliament')} className="btn-ghost" style={{ textAlign: 'left', padding: '10px 12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <EditorialFeed size={16} /> <span>Parliament Bills, Speeches & MLCs</span>
            </button>
            <button onClick={() => navigateTo('/polls', 'polls')} className="btn-ghost" style={{ textAlign: 'left', padding: '10px 12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <BallotBox size={16} /> <span>Polls & Approval Rankings</span>
            </button>
            <button onClick={() => navigateTo('/insights', 'insights')} className="btn-ghost" style={{ textAlign: 'left', padding: '10px 12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <EditorialFeed size={16} /> <span>Civic Insights & Stories</span>
            </button>

            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {isAdmin && (
                <button onClick={() => handleNavClick('admin')} className="btn-authority" style={{ width: '100%', height: '38px' }}>
                  ⚙ ADMIN PANEL
                </button>
              )}
              {user ? (
                <>
                  <button onClick={() => { setProfileModalOpen(true); setMobileMenuOpen(false); }} className="btn-secondary" style={{ width: '100%' }}>
                    ✏️ Edit Profile
                  </button>
                  <button onClick={logout} className="btn-secondary" style={{ width: '100%', color: '#DC2626' }}>
                    🚪 Sign Out ({user.email?.split('@')[0]})
                  </button>
                </>
              ) : (
                <button onClick={() => { if (handleRegisterClick) handleRegisterClick(); setMobileMenuOpen(false); }} className="btn-primary" style={{ width: '100%' }}>
                  🔑 REGISTER VOTER
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Sticky Mobile Bottom Quick-Navigation Bar */}
      <nav className="mobile-bottom-nav" aria-label="Mobile quick navigation">
        {[
          { id: 'discussions', label: 'Pulse', path: '/', icon: SignalPulse },
          { id: 'elections', label: 'Map', path: '/elections/map', icon: AssemblyPillar },
          { id: 'parliament', label: 'Bills', path: '/parliament', icon: EditorialFeed },
          { id: 'directory', label: 'Leaders', path: '/directory', icon: AssemblyPillar },
          { id: 'polls', label: 'Polls', path: '/polls', icon: BallotBox }
        ].map((item) => {
          const IconComp = item.icon;
          const active = item.id === activeTab || (item.id === 'elections' && isElectionsActive) || (item.id === 'directory' && isLeadersActive);
          return (
            <button
              key={`mob-bar-${item.id}`}
              type="button"
              onClick={() => navigateTo(item.path, item.id)}
              style={{
                background: 'none',
                border: 'none',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '3px',
                cursor: 'pointer',
                color: active ? '#0F172A' : '#71717A',
                fontWeight: active ? 700 : 500,
                fontSize: '10.5px',
                padding: '4px 8px'
              }}
            >
              <IconComp size={16} />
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
