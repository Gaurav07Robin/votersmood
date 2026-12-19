import { Helmet } from 'react-helmet-async';
import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import OfficialElectionPoll from '../components/OfficialElectionPoll';
import CommunityPollsSection from '../components/CommunityPollsSection';
import RegisterModal from '../components/RegisterModal';
import { PollSkeleton } from '../components/Skeleton';
import EngagementSidebar from '../components/EngagementSidebar';

export default function Polls() {
  const initialLeaderboard = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('view') === 'leaderboard';
  const [categoryFilter, setCategoryFilter] = useState(initialLeaderboard ? 'Approval Standings' : 'All');
  const [officialElections, setOfficialElections] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);

  useEffect(() => {
    const syncViewFromUrl = () => {
      const view = new URLSearchParams(window.location.search).get('view');
      if (view === 'leaderboard') setCategoryFilter('Approval Standings');
    };
    window.addEventListener('popstate', syncViewFromUrl);
    return () => window.removeEventListener('popstate', syncViewFromUrl);
  }, []);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);

    if (categoryFilter === 'Approval Standings') {
      api.getLeaderPulseLeaderboard({ limit: 18 }).then(data => {
        if (isMounted) {
          setLeaderboard(data?.leaders || []);
          setLoading(false);
        }
      }).catch(() => {
        if (isMounted) setLoading(false);
      });
      return () => { isMounted = false; };
    }

    let catParam = 'all';
    if (categoryFilter === 'National Elections') catParam = 'national';
    if (categoryFilter === 'State Elections') catParam = 'state';
    if (categoryFilter === 'By-Elections') catParam = 'byelection';

    api.getOfficialElections({ category: catParam }).then(data => {
      if (isMounted) {
        const electionsList = Array.isArray(data) ? data : (data?.elections || []);
        setOfficialElections(electionsList);
        setLoading(false);
      }
    }).catch(() => {
      if (isMounted) setLoading(false);
    });

    return () => { isMounted = false; };
  }, [categoryFilter]);

  const safeElections = Array.isArray(officialElections) ? officialElections : [];

  const openLeaderProfile = (leaderId) => {
    window.history.pushState({}, '', `/directory/${leaderId}`);
    window.dispatchEvent(new Event('popstate'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="container page-main-container" style={{ padding: '28px 28px 56px' }}>
      <Helmet>
        <title>Public Sentiment Ballots, Approval Standings &amp; Surveys | The Opinar Gazette</title>
        <meta name="description" content="Participate in live voter sentiment polls, leader satisfaction scorecards, state election predictions, and community civic surveys across India." />
        <meta name="keywords" content="civic polls, opinion polls India, election survey, voter sentiment, live political polls India, leader approval rating, state assembly poll survey" />
        <link rel="canonical" href="https://www.opinar.in/polls" />

        <meta property="og:title" content="Public Sentiment Ballots & Citizen Opinion Surveys | The Opinar Gazette" />
        <meta property="og:description" content="Participate in live voter sentiment polls and leadership approval ratings across India." />
        <meta property="og:url" content="https://www.opinar.in/polls" />
        <meta property="og:type" content="website" />

        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
              {
                "@type": "Question",
                "name": "How does voting work on Opinar civic polls?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": "Every citizen can participate in official election polls, leader performance scorecards, and community issue surveys with real-time aggregated results."
                }
              },
              {
                "@type": "Question",
                "name": "Are Opinar political polls anonymous?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": "Yes, all citizen votes in official election polls and issue surveys are completely anonymous and aggregated publicly."
                }
              }
            ]
          })}
        </script>
      </Helmet>

      {/* BROADSHEET SECTION HEADER */}
      <header className="broadsheet-page-header">
        <div className="broadsheet-kicker">
          SECTION V • PUBLIC BALLOT LEDGER &amp; REPRESENTATIVE STANDINGS
        </div>
        <h1 className="broadsheet-title">
          Public Sentiment Polls &amp; Approval Rankings
        </h1>
        <p className="broadsheet-deck" style={{ marginBottom: '20px' }}>
          Anonymous citizen polling segregated between verified constituency residents and national observers, paired with live MP and MLA approval standings.
        </p>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '16px', borderTop: '1px solid var(--rule-light)' }}>
          {['All', 'National Elections', 'State Elections', 'By-Elections', 'Approval Standings'].map((tab) => {
            const active = categoryFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setCategoryFilter(tab)}
                className={`broadsheet-tab ${active ? 'active' : ''}`}
              >
                {tab}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Two-Column Broadsheet Layout */}
      <div className="two-column-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: '32px' }}>
        <div>
          {loading ? (
            <div>
              <PollSkeleton />
              <PollSkeleton />
            </div>
          ) : categoryFilter === 'Approval Standings' ? (
            <div className="gazette-card" style={{ padding: '24px', borderTop: '2px solid var(--ink-black)' }}>
              <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '22px', fontWeight: 800, margin: '0 0 6px 0' }}>
                Citizen Approval &amp; Standing Ledger
              </h2>
              <p style={{ fontFamily: 'var(--font-editorial)', fontStyle: 'italic', fontSize: '14px', color: 'var(--ink-slate)', margin: '0 0 18px 0', paddingBottom: '12px', borderBottom: '1px solid var(--rule-hairline)' }}>
                Select any elected representative below to file your satisfaction ballot or inspect their complete parliamentary dossier.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {leaderboard.map((leader, idx) => {
                  const ratings = leader.pulse?.totalRatings || 0;
                  const pct = leader.pulse?.approvalPct || 0;
                  return (
                    <div
                      key={leader.id}
                      onClick={() => openLeaderProfile(leader.id)}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '14px',
                        padding: '13px 12px',
                        borderBottom: idx !== leaderboard.length - 1 ? '1px solid var(--rule-light)' : 'none',
                        cursor: 'pointer',
                        transition: 'background-color 140ms ease'
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'var(--paper-tint)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
                    >
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px', minWidth: 0 }}>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', fontWeight: 700, color: 'var(--ink-pewter)', width: '28px' }}>
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 800, fontSize: '16px', color: 'var(--ink-black)' }}>{leader.name}</div>
                          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-slate)' }}>
                            <strong style={{ color: 'var(--ink-black)' }}>{leader.party}</strong> • {leader.constituency}, {leader.state}
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
                        {ratings > 0 && (
                          <div style={{ width: '64px', height: '6px', backgroundColor: 'var(--paper-deep)', border: '1px solid var(--rule-hairline)' }}>
                            <div style={{ width: `${Math.min(100, pct)}%`, height: '100%', backgroundColor: 'var(--ink-black)' }} />
                          </div>
                        )}
                        <span className={ratings > 0 ? 'badge badge-official' : 'badge badge-verified'}>
                          {ratings > 0 ? `${pct}% (${ratings})` : 'RATE DOSSIER →'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div>
              {safeElections.map(election => (
                <OfficialElectionPoll
                  key={election.id}
                  election={election}
                  openRegisterModal={() => setIsRegisterOpen(true)}
                />
              ))}
              <CommunityPollsSection openRegisterModal={() => setIsRegisterOpen(true)} />
            </div>
          )}
        </div>

        <div>
          <EngagementSidebar />
        </div>
      </div>

      <RegisterModal isOpen={isRegisterOpen} onClose={() => setIsRegisterOpen(false)} />
    </div>
  );
}
