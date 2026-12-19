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
  const [categoryFilter, setCategoryFilter] = useState(initialLeaderboard ? 'Leader Scorecards' : 'All');
  const [officialElections, setOfficialElections] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);

  useEffect(() => {
    const syncViewFromUrl = () => {
      const view = new URLSearchParams(window.location.search).get('view');
      if (view === 'leaderboard') setCategoryFilter('Leader Scorecards');
    };
    window.addEventListener('popstate', syncViewFromUrl);
    return () => window.removeEventListener('popstate', syncViewFromUrl);
  }, []);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);

    if (categoryFilter === 'Leader Scorecards') {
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
    <div className="container" style={{ padding: '32px 24px' }}>
      <Helmet>
        <title>Official Civic Polls, Approval Scorecards & Surveys | Opinar</title>
        <meta name="description" content="Participate in live voter sentiment polls, leader satisfaction scorecards, state election predictions, and community civic surveys across India." />
        <meta name="keywords" content="civic polls, opinion polls India, election survey, voter sentiment, live political polls India, leader approval rating, state assembly poll survey" />
        <link rel="canonical" href="https://www.opinar.in/polls" />

        <meta property="og:title" content="Official Civic Polls & Citizen Opinion Surveys | Opinar" />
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

      {/* Header + Filter Pills */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '24px' }}>
        <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: '26px', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
          🗳️ Polls & Citizen Approval Rankings
        </h1>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {['All', 'National Elections', 'State Elections', 'By-Elections', 'Leader Scorecards'].map((tab) => {
            const active = categoryFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setCategoryFilter(tab)}
                style={{
                  padding: '7px 14px',
                  borderRadius: '99px',
                  border: active ? '1px solid #0F172A' : '1px solid var(--border-subtle)',
                  backgroundColor: active ? '#0F172A' : '#FFFFFF',
                  color: active ? '#FFFFFF' : 'var(--text-primary)',
                  fontSize: '12.5px',
                  fontWeight: active ? 700 : 500,
                  cursor: 'pointer'
                }}
              >
                {tab === 'Leader Scorecards' ? '⭐ Leader Scorecards' : tab}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Two-Column Layout */}
      <div className="two-column-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: '32px' }}>
        <div>
          {loading ? (
            <div>
              <PollSkeleton />
              <PollSkeleton />
            </div>
          ) : categoryFilter === 'Leader Scorecards' ? (
            <div className="gazette-card" style={{ padding: '20px' }}>
              <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, margin: '0 0 6px 0' }}>
                ⭐ Citizen Approval & Standing Rankings
              </h2>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 18px 0' }}>
                Click any representative to cast your 1-tap satisfaction vote or view their complete scorecard.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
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
                        gap: '12px',
                        padding: '12px 14px',
                        backgroundColor: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                        borderRadius: '10px',
                        cursor: 'pointer'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', fontWeight: 800, color: '#64748B', width: '24px' }}>
                          #{idx + 1}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: '14.5px', color: 'var(--text-primary)' }}>{leader.name}</div>
                          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                            <strong style={{ color: '#0F172A' }}>{leader.party}</strong> • {leader.constituency}, {leader.state}
                          </div>
                        </div>
                      </div>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', fontWeight: 700, padding: '5px 10px', borderRadius: '99px', backgroundColor: ratings > 0 ? (pct >= 50 ? '#ECFDF5' : '#FEF3C7') : '#EFF6FF', color: ratings > 0 ? (pct >= 50 ? '#047857' : '#92400E') : '#1D4ED8', flexShrink: 0 }}>
                        {ratings > 0 ? `${pct}% Satisfied (${ratings})` : 'Rate Leader →'}
                      </span>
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
