import { Helmet } from 'react-helmet-async';
import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import PostComposer from '../components/PostComposer';
import PostCard from '../components/PostCard';
import OfficialElectionPoll from '../components/OfficialElectionPoll';
import { CardSkeleton } from '../components/Skeleton';
import EmptyState from '../components/EmptyState';

const FEATURED_STATES = [
  { name: 'Uttar Pradesh', slug: 'uttar-pradesh' },
  { name: 'Maharashtra', slug: 'maharashtra' },
  { name: 'Bihar', slug: 'bihar' },
  { name: 'West Bengal', slug: 'west-bengal' },
  { name: 'Tamil Nadu', slug: 'tamil-nadu' },
  { name: 'Delhi', slug: 'delhi' }
];

const TIER_CARDS = [
  { label: 'India Map Atlas', sub: '543 LS Seats & Districts', icon: '🧭', path: '/elections/map' },
  { label: 'Parliament & Bills', sub: 'Laws, Speeches & MLCs', icon: '📜', path: '/parliament' },
  { label: 'State Assemblies', sub: '31 States & UTs', icon: '🗳️', path: '/elections/state' },
  { label: 'Municipal & Rural', sub: 'Wards & Zilla Parishads', icon: '🏙️', path: '/elections/municipal' }
];

const navigateClient = (path) => {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new Event('popstate'));
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

export default function Home({ openRegisterModal }) {
  const [posts, setPosts] = useState([]);
  const [featuredLeaders, setFeaturedLeaders] = useState([]);
  const [spotlightPoll, setSpotlightPoll] = useState(null);
  const [recentInsights, setRecentInsights] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const loadData = (showLoading = false) => {
      if (showLoading) setLoading(true);
      Promise.all([
        api.getPosts().catch(() => []),
        api.getLeaderPulseLeaderboard({ limit: 5 }).catch(() => ({ leaders: [] })),
        api.getOfficialElections({ category: 'all' }).catch(() => []),
        api.getInsights().catch(() => [])
      ]).then(([postsData, leadersData, pollsData, insightsData]) => {
        if (!isMounted) return;
        const postsList = Array.isArray(postsData) ? postsData : (postsData?.posts || []);
        setPosts(postsList);

        const lbList = Array.isArray(leadersData) ? leadersData : (leadersData?.leaders || []);
        setFeaturedLeaders(lbList.slice(0, 5));

        const pollsList = Array.isArray(pollsData) ? pollsData : (pollsData?.elections || []);
        setSpotlightPoll(pollsList[0] || null);

        const insList = Array.isArray(insightsData) ? insightsData : (insightsData?.insights || []);
        setRecentInsights(insList.slice(0, 3));

        setLoading(false);
      }).catch(() => {
        if (isMounted) setLoading(false);
      });
    };

    loadData(true);
    const intervalId = setInterval(() => loadData(false), 60000);

    return () => {
      isMounted = false;
      clearInterval(intervalId);
    };
  }, []);

  const handlePostCreated = (newPost) => {
    setPosts(prev => [newPost, ...(Array.isArray(prev) ? prev : [])]);
  };

  const handleSelectLeader = (leaderIdOrSlug) => {
    const cleanSlug = String(leaderIdOrSlug).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-');
    navigateClient(`/directory/${cleanSlug}`);
  };

  const safePosts = Array.isArray(posts) ? posts : [];
  const safeFeaturedLeaders = Array.isArray(featuredLeaders) ? featuredLeaders : [];

  const getTrending = (arr) => {
    const counts = {};
    arr.forEach(item => {
      if (item && item.trim()) {
        const val = item.trim().toUpperCase();
        counts[val] = (counts[val] || 0) + 1;
      }
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
  };

  const trendingIssues = getTrending(safePosts.map(p => p.questionCategory).filter(Boolean));
  const trendingElections = getTrending(safePosts.map(p => p.topicTag).filter(Boolean));

  return (
    <div className="container page-main-container" style={{ padding: '28px 24px 48px' }}>
      <Helmet>
        <title>Opinar | India Civic Pulse, Leader Scorecards & Election Intelligence</title>
        <meta name="description" content="Explore India's Civic Pulse: rate MPs and MLAs in 1 tap, vote on live sentiment polls, explore constituency returns (1952–2026), and discuss public issues on Opinar." />
        <meta name="keywords" content="Opinar, Indian politics, Lok Sabha elections, civic intelligence, public voice, rate MP MLA India, live political discussions India, Indian election tracker" />
        <link rel="canonical" href="https://www.opinar.in/" />

        <meta property="og:title" content="Opinar | India Civic Pulse & Political Intelligence Portal" />
        <meta property="og:description" content="Rate elected representatives, vote in live sentiment polls, and track elections across Indian states on Opinar." />
        <meta property="og:url" content="https://www.opinar.in/" />
        <meta property="og:type" content="website" />

        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "WebSite",
                "name": "Opinar",
                "url": "https://www.opinar.in/",
                "potentialAction": {
                  "@type": "SearchAction",
                  "target": "https://www.opinar.in/directory?search={search_term_string}",
                  "query-input": "required name=search_term_string"
                }
              },
              {
                "@type": "Organization",
                "name": "Opinar",
                "url": "https://www.opinar.in/",
                "logo": "https://www.opinar.in/opinar_logo_vector.svg",
                "sameAs": []
              }
            ]
          })}
        </script>
      </Helmet>

      {/* Hero India Civic Pulse Banner */}
      <section
        style={{
          background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 60%, #0F172A 100%)',
          color: '#FFFFFF',
          borderRadius: '16px',
          padding: '28px',
          marginBottom: '26px',
          boxShadow: '0 12px 32px rgba(15, 23, 42, 0.14)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '20px' }}>
          <div style={{ flex: '1 1 460px' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', backgroundColor: 'rgba(16, 185, 129, 0.15)', border: '1px solid rgba(52, 211, 153, 0.35)', padding: '4px 10px', borderRadius: '99px', fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700, color: '#6EE7B7', marginBottom: '12px' }}>
              <span className="live-pulse-dot" />
              INDIA CIVIC PULSE • जनमत पोर्टल
            </div>
            <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: '30px', fontWeight: 800, margin: '0 0 10px 0', color: '#FFFFFF', lineHeight: 1.2 }}>
              Rate Your Representatives, Explore Elections & Join Civic Debate
            </h1>
            <p style={{ margin: '0 0 18px 0', color: '#CBD5E1', fontSize: '14.5px', maxWidth: '680px' }}>
              4,111+ sitting & former MPs and MLAs, 64,000+ historical constituency returns, and 1-tap bilingual citizen satisfaction scorecards across India.
            </p>

            {/* Quick State Jump Pills */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: '#94A3B8', marginRight: '4px' }}>STATES:</span>
              {FEATURED_STATES.map((st) => (
                <button
                  key={st.slug}
                  type="button"
                  onClick={() => navigateClient(`/elections/state/${st.slug}`)}
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.08)',
                    border: '1px solid rgba(255,255,255,0.18)',
                    color: '#F8FAFC',
                    borderRadius: '99px',
                    padding: '5px 12px',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  {st.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() => navigateClient('/directory')}
                style={{
                  backgroundColor: '#38BDF8',
                  border: 'none',
                  color: '#0F172A',
                  borderRadius: '99px',
                  padding: '5px 14px',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                Rate a Leader →
              </button>
            </div>
          </div>

          {/* 4 Democratic Tier Quick Tiles */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(150px, 1fr))', gap: '10px', flex: '0 1 360px', width: '100%' }}>
            {TIER_CARDS.map((card) => (
              <button
                key={card.label}
                type="button"
                onClick={() => navigateClient(card.path)}
                style={{
                  textAlign: 'left',
                  backgroundColor: 'rgba(255,255,255,0.07)',
                  border: '1px solid rgba(255,255,255,0.14)',
                  borderRadius: '10px',
                  padding: '12px',
                  color: '#FFFFFF',
                  cursor: 'pointer'
                }}
              >
                <div style={{ fontSize: '18px', marginBottom: '4px' }}>{card.icon}</div>
                <div style={{ fontSize: '13px', fontWeight: 700 }}>{card.label}</div>
                <div style={{ fontSize: '11px', color: '#94A3B8', marginTop: '2px' }}>{card.sub}</div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Pulse Discovery Row: Live Poll + Leader Scorecards */}
      <section className="two-column-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 400px', gap: '24px', marginBottom: '28px', alignItems: 'start' }}>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, margin: 0 }}>
              🗳️ Featured Citizen Sentiment Poll
            </h2>
            <button
              type="button"
              onClick={() => navigateClient('/polls')}
              className="btn-ghost"
              style={{ fontSize: '12.5px', color: '#0369A1', padding: '4px 8px' }}
            >
              All Polls & Rankings →
            </button>
          </div>
          {spotlightPoll ? (
            <OfficialElectionPoll election={spotlightPoll} openRegisterModal={openRegisterModal} />
          ) : (
            <div className="gazette-card" style={{ padding: '24px', textAlign: 'center' }}>
              <div style={{ fontSize: '24px', marginBottom: '8px' }}>📊</div>
              <div style={{ fontWeight: 700, marginBottom: '6px' }}>Citizen Sentiment Surveys Ready</div>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '14px' }}>
                Cast your vote on ongoing national & state election moods or rate individual MPs & MLAs.
              </p>
              <button type="button" onClick={() => navigateClient('/polls')} className="btn-primary">
                Open Live Polls
              </button>
            </div>
          )}
        </div>

        {/* Leader Scorecard Movers */}
        <div className="gazette-card" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '19px', fontWeight: 800, margin: 0 }}>
              ⭐ Leader Scorecards
            </h2>
            <button
              type="button"
              onClick={() => navigateClient('/polls?view=leaderboard')}
              style={{ background: 'none', border: 'none', color: '#0369A1', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
            >
              Full Leaderboard →
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {safeFeaturedLeaders.map((leader) => {
              const ratings = leader.pulse?.totalRatings || 0;
              const pct = leader.pulse?.approvalPct || 0;
              return (
                <div
                  key={leader.id}
                  onClick={() => handleSelectLeader(leader.id)}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 12px',
                    backgroundColor: '#F8FAFC',
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '13.5px', color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {leader.name}
                    </div>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      <strong style={{ color: '#0F172A' }}>{leader.party}</strong> • {leader.constituency}, {leader.state}
                    </div>
                  </div>
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '11px',
                      fontWeight: 700,
                      padding: '4px 9px',
                      borderRadius: '99px',
                      backgroundColor: ratings > 0 ? (pct >= 50 ? '#ECFDF5' : '#FEF3C7') : '#EFF6FF',
                      color: ratings > 0 ? (pct >= 50 ? '#047857' : '#92400E') : '#1D4ED8',
                      flexShrink: 0
                    }}
                  >
                    {ratings > 0 ? `${pct}% 👍 (${ratings})` : 'Rate Now →'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Civic Insights & Dispatches Strip */}
      {recentInsights.length > 0 && (
        <section style={{ marginBottom: '30px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, margin: 0 }}>
              📰 Latest Political Insights & Briefs
            </h2>
            <button
              type="button"
              onClick={() => navigateClient('/insights')}
              className="btn-ghost"
              style={{ fontSize: '12.5px', color: '#0369A1', padding: '4px 8px' }}
            >
              Read All Insights →
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
            {recentInsights.map((ins, idx) => (
              <div
                key={ins.id || ins.slug || idx}
                onClick={() => navigateClient(ins.slug ? `/insights/${ins.slug}` : '/insights')}
                className="gazette-card"
                style={{ padding: '18px', cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '10px' }}
              >
                <div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 700, color: '#0369A1', marginBottom: '6px' }}>
                    {ins.category || 'POLITICAL BRIEF'} • {ins.timeAgo || 'RECENT'}
                  </div>
                  <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '16px', fontWeight: 700, margin: '0 0 6px 0', color: 'var(--text-primary)', lineHeight: 1.35 }}>
                    {ins.title}
                  </h3>
                  <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', margin: 0, lineHeight: 1.45 }}>
                    {ins.subtitle || (Array.isArray(ins.paragraphs) ? ins.paragraphs[0]?.slice(0, 110) + '...' : '')}
                  </p>
                </div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#0F172A' }}>
                  Read Brief →
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Main Two-Column Discussions & Civic Voices */}
      <div className="two-column-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: '32px' }}>
        <div>
          <div style={{ marginBottom: '14px' }}>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '22px', fontWeight: 800, margin: '0 0 4px 0', color: 'var(--text-primary)' }}>
              💬 Citizen Discussions & Public Open Questions
            </h2>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)' }}>
              Raise constituency issues or share grounded insights with fellow voters.
            </p>
          </div>

          <PostComposer onPostCreated={handlePostCreated} openRegisterModal={openRegisterModal} />

          {loading ? (
            <div>
              <CardSkeleton />
              <CardSkeleton />
            </div>
          ) : safePosts.length === 0 ? (
            <EmptyState
              icon="💬"
              title="No Discussions Posted Yet"
              description="Be the first verified citizen to post an insight or open question to a leader!"
              actionLabel="Post First Insight"
              onAction={openRegisterModal}
            />
          ) : (
            safePosts.map(post => (
              <PostCard
                key={post.id}
                post={post}
                onDelete={(id) => setPosts(prev => (Array.isArray(prev) ? prev : []).filter(p => p.id !== id))}
              />
            ))
          )}
        </div>

        {/* Sidebar Column: Trending Issues & Elections */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="gazette-card" style={{ padding: '20px' }}>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '18px', fontWeight: 700, margin: '0 0 14px 0', color: 'var(--text-primary)' }}>
              🗳️ Trending Elections & Topics
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {trendingElections.length > 0 ? trendingElections.map(([election, count], idx) => (
                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '10px', borderBottom: idx !== trendingElections.length - 1 ? '1px solid #F1F5F9' : 'none' }}>
                  <span style={{ fontSize: '13px', fontWeight: 600, color: '#0369A1', wordBreak: 'break-word' }}>
                    {election.startsWith('#') ? election : `#${election}`}
                  </span>
                  <span className="badge badge-trending" style={{ fontSize: '10px' }}>
                    {count} POSTS
                  </span>
                </div>
              )) : (
                <div style={{ fontSize: '13px', color: '#94A3B8' }}>No topics trending yet.</div>
              )}
            </div>
          </div>

          {trendingIssues.length > 0 && (
            <div className="gazette-card" style={{ padding: '20px' }}>
              <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '18px', fontWeight: 700, margin: '0 0 14px 0', color: 'var(--text-primary)' }}>
                📌 Top Civic Issues
              </h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {trendingIssues.map(([issue, count]) => (
                  <span key={issue} className="badge badge-verified">
                    {issue} ({count})
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
