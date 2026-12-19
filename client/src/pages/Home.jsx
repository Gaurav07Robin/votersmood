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
  { numeral: 'I.', label: 'India Electoral Atlas', sub: '543 LS Seats & Districts Map', path: '/elections/map' },
  { numeral: 'II.', label: 'Parliament & Bills', sub: 'Dockets, Speeches & MLCs', path: '/parliament' },
  { numeral: 'III.', label: 'State Assemblies', sub: '31 States & Union Territories', path: '/elections/state' },
  { numeral: 'IV.', label: 'Municipal & Rural', sub: 'Civic Wards & Zilla Parishads', path: '/elections/municipal' }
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
    <div className="container page-main-container" style={{ padding: '28px 28px 40px' }}>
      <Helmet>
        <title>The Opinar Gazette | India Civic Pulse, Leader Scorecards &amp; Electoral Chronicle</title>
        <meta name="description" content="Explore India's Civic Pulse: rate MPs and MLAs in 1 tap, vote on live sentiment polls, explore constituency returns (1952–2026), and discuss public issues on Opinar." />
        <meta name="keywords" content="Opinar, Indian politics, Lok Sabha elections, civic intelligence, public voice, rate MP MLA India, live political discussions India, Indian election tracker" />
        <link rel="canonical" href="https://www.opinar.in/" />

        <meta property="og:title" content="The Opinar Gazette | India Civic Pulse & Political Intelligence Portal" />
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

      {/* FRONT PAGE BROADSHEET LEAD HEADER */}
      <section className="broadsheet-page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '24px' }}>
          <div style={{ flex: '1 1 500px' }}>
            <div className="broadsheet-kicker">
              SECTION I • FRONT PAGE EDITION • जनमत गज़ट
            </div>
            <h1 className="broadsheet-title">
              Rate Elected Representatives, Inspect Electoral Archives &amp; Join Public Debate
            </h1>
            <p className="broadsheet-deck" style={{ marginBottom: '20px' }}>
              An archival register of 4,111+ sitting and former MPs and MLAs, 64,000+ constituency returns since 1952, and bilingual citizen satisfaction scorecards across the Republic.
            </p>

            {/* Regional Bureaus / State Register Strip */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center', paddingTop: '14px', borderTop: '1px solid var(--rule-light)' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700, color: 'var(--ink-black)', letterSpacing: '0.08em', marginRight: '6px' }}>
                STATE BUREAUS:
              </span>
              {FEATURED_STATES.map((st) => (
                <button
                  key={st.slug}
                  type="button"
                  onClick={() => navigateClient(`/elections/state/${st.slug}`)}
                  className="broadsheet-tab"
                  style={{ padding: '4px 10px', fontSize: '10.5px' }}
                >
                  {st.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() => navigateClient('/directory')}
                className="btn-primary"
                style={{ height: '28px', padding: '0 12px', fontSize: '10.5px' }}
              >
                Rate a Representative →
              </button>
            </div>
          </div>

          {/* 4-Part Edition Index Box */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(155px, 1fr))',
              border: '1px solid var(--ink-black)',
              backgroundColor: 'var(--paper-tint)',
              gap: '1px',
              flex: '0 1 360px',
              width: '100%'
            }}
          >
            {TIER_CARDS.map((card) => (
              <button
                key={card.label}
                type="button"
                onClick={() => navigateClient(card.path)}
                style={{
                  textAlign: 'left',
                  backgroundColor: 'var(--paper-sheet)',
                  border: 'none',
                  padding: '14px',
                  color: 'var(--ink-black)',
                  cursor: 'pointer',
                  transition: 'background-color 140ms ease'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'var(--paper-tint)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'var(--paper-sheet)'; }}
              >
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 700, color: 'var(--ink-pewter)', letterSpacing: '0.1em', marginBottom: '4px' }}>
                  INDEX {card.numeral}
                </div>
                <div style={{ fontFamily: 'var(--font-serif)', fontSize: '14.5px', fontWeight: 800, color: 'var(--ink-black)' }}>
                  {card.label}
                </div>
                <div style={{ fontFamily: 'var(--font-editorial)', fontSize: '12px', color: 'var(--ink-slate)', marginTop: '3px' }}>
                  {card.sub}
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ABOVE-THE-FOLD SPLIT: FEATURED BALLOT + APPROVAL STANDINGS LEDGER */}
      <section className="two-column-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 400px', gap: '28px', marginBottom: '32px', alignItems: 'start' }}>
        <div>
          <div className="broadsheet-section-header">
            <h2 className="broadsheet-section-title">Featured Public Sentiment Ballot</h2>
            <button
              type="button"
              onClick={() => navigateClient('/polls')}
              className="btn-ghost"
              style={{ fontSize: '11px', padding: '3px 8px' }}
            >
              All Ballots &amp; Standings →
            </button>
          </div>
          {spotlightPoll ? (
            <OfficialElectionPoll election={spotlightPoll} openRegisterModal={openRegisterModal} />
          ) : (
            <div className="gazette-card" style={{ padding: '28px', textAlign: 'center' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-pewter)', letterSpacing: '0.1em', marginBottom: '8px' }}>
                § PUBLIC BALLOT BOX
              </div>
              <div style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, marginBottom: '8px' }}>
                Citizen Sentiment Surveys Open
              </div>
              <p style={{ fontFamily: 'var(--font-editorial)', fontSize: '14.5px', color: 'var(--ink-graphite)', marginBottom: '16px' }}>
                Record your anonymous ballot on national and state electoral moods or evaluate sitting representatives.
              </p>
              <button type="button" onClick={() => navigateClient('/polls')} className="btn-primary">
                Open Public Ballots
              </button>
            </div>
          )}
        </div>

        {/* Representative Approval Ledger */}
        <div>
          <div className="broadsheet-section-header">
            <h2 className="broadsheet-section-title">Representative Standings</h2>
            <button
              type="button"
              onClick={() => navigateClient('/polls?view=leaderboard')}
              className="btn-ghost"
              style={{ fontSize: '11px', padding: '3px 8px' }}
            >
              Full Ledger →
            </button>
          </div>

          <div className="gazette-card" style={{ padding: '0' }}>
            {safeFeaturedLeaders.length === 0 ? (
              <div style={{ padding: '20px', fontFamily: 'var(--font-editorial)', fontStyle: 'italic', color: 'var(--ink-pewter)', fontSize: '14px' }}>
                Compiling representative approval returns...
              </div>
            ) : (
              safeFeaturedLeaders.map((leader, idx) => {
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
                      gap: '12px',
                      padding: '13px 16px',
                      borderBottom: idx !== safeFeaturedLeaders.length - 1 ? '1px solid var(--rule-light)' : 'none',
                      cursor: 'pointer',
                      transition: 'background-color 140ms ease'
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'var(--paper-tint)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
                  >
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px', minWidth: 0 }}>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, color: 'var(--ink-pewter)', minWidth: '20px' }}>
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 800, fontSize: '15px', color: 'var(--ink-black)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {leader.name}
                        </div>
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-slate)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          <strong style={{ color: 'var(--ink-black)' }}>{leader.party}</strong> • {leader.constituency}, {leader.state}
                        </div>
                      </div>
                    </div>
                    <span
                      className={ratings > 0 ? 'badge badge-official' : 'badge badge-verified'}
                      style={{ flexShrink: 0 }}
                    >
                      {ratings > 0 ? `${pct}% (${ratings})` : 'RATE →'}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* EDITORIAL DISPATCHES STRIP */}
      {recentInsights.length > 0 && (
        <section style={{ marginBottom: '34px' }}>
          <div className="broadsheet-section-header">
            <h2 className="broadsheet-section-title">Latest Editorial Dispatches &amp; Briefs</h2>
            <button
              type="button"
              onClick={() => navigateClient('/insights')}
              className="btn-ghost"
              style={{ fontSize: '11px', padding: '3px 8px' }}
            >
              Read Full Edition →
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '18px' }}>
            {recentInsights.map((ins, idx) => (
              <article
                key={ins.id || ins.slug || idx}
                onClick={() => navigateClient(ins.slug ? `/insights/${ins.slug}` : '/insights')}
                className="gazette-card"
                style={{ padding: '20px', cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px', borderTop: '2px solid var(--ink-black)' }}
              >
                <div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 700, color: 'var(--ink-pewter)', letterSpacing: '0.08em', marginBottom: '8px' }}>
                    NO. 0{idx + 1} • {(ins.category || 'POLITICAL BRIEF').toUpperCase()} • {(ins.timeAgo || 'RECENT').toUpperCase()}
                  </div>
                  <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '18px', fontWeight: 800, margin: '0 0 8px 0', color: 'var(--ink-black)', lineHeight: 1.3 }}>
                    {ins.title}
                  </h3>
                  <p style={{ fontFamily: 'var(--font-editorial)', fontSize: '14px', color: 'var(--ink-graphite)', margin: 0, lineHeight: 1.55 }}>
                    {ins.subtitle || (Array.isArray(ins.paragraphs) ? ins.paragraphs[0]?.slice(0, 125) + '…' : '')}
                  </p>
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, color: 'var(--ink-black)', letterSpacing: '0.06em', textTransform: 'uppercase', paddingTop: '8px', borderTop: '1px solid var(--rule-light)' }}>
                  Read Dispatch →
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* LETTERS TO THE GAZETTE & PUBLIC INQUIRIES */}
      <div className="two-column-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: '32px' }}>
        <div>
          <div className="broadsheet-section-header">
            <div>
              <h2 className="broadsheet-section-title">Letters to the Gazette &amp; Public Inquiries</h2>
              <p style={{ margin: '2px 0 0 0', fontFamily: 'var(--font-editorial)', fontStyle: 'italic', fontSize: '14px', color: 'var(--ink-slate)' }}>
                Submit constituency grievances, open questions to elected officials, or grounded civic commentary.
              </p>
            </div>
          </div>

          <PostComposer onPostCreated={handlePostCreated} openRegisterModal={openRegisterModal} />

          {loading ? (
            <div>
              <CardSkeleton />
              <CardSkeleton />
            </div>
          ) : safePosts.length === 0 ? (
            <EmptyState
              icon="§"
              title="No Public Letters Filed Yet"
              description="Be the first verified citizen to file an editorial letter or open inquiry to an elected representative."
              actionLabel="File First Letter"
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

        {/* Sidebar Column: Index of Subjects & Civic Issues */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
          <div>
            <div className="broadsheet-section-header">
              <h2 className="broadsheet-section-title">Subjects in Dispatch</h2>
            </div>
            <div className="gazette-card" style={{ padding: '18px 20px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {trendingElections.length > 0 ? trendingElections.map(([election, count], idx) => (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '10px', borderBottom: idx !== trendingElections.length - 1 ? '1px solid var(--rule-light)' : 'none' }}>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', fontWeight: 700, color: 'var(--ink-black)', wordBreak: 'break-word' }}>
                      {election.startsWith('#') ? election : `#${election}`}
                    </span>
                    <span className="badge badge-verified">
                      {count} LETTERS
                    </span>
                  </div>
                )) : (
                  <div style={{ fontFamily: 'var(--font-editorial)', fontStyle: 'italic', fontSize: '14px', color: 'var(--ink-pewter)' }}>
                    No subjects indexed in current edition.
                  </div>
                )}
              </div>
            </div>
          </div>

          {trendingIssues.length > 0 && (
            <div>
              <div className="broadsheet-section-header">
                <h2 className="broadsheet-section-title">Civic Issues Register</h2>
              </div>
              <div className="gazette-card" style={{ padding: '18px 20px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {trendingIssues.map(([issue, count]) => (
                    <span key={issue} className="badge badge-featured">
                      {issue} ({count})
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
