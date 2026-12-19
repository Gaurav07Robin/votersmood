import { Helmet } from 'react-helmet-async';
import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import PostCard from '../components/PostCard';
import PostComposer from '../components/PostComposer';
import ShareLeaderModal from '../components/ShareLeaderModal';
import LeaderPulseCard from '../components/LeaderPulseCard';
import { getPartyFlag } from '../utils/party_utils';

const CATEGORIES = [
  'All',
  'Water Supply',
  'Infrastructure',
  'Employment',
  'Healthcare',
  'Education',
  'Roads',
  'Agriculture',
  'Law & Order',
  'Other'
];

const buildLeaderSeo = (leaderData) => {
  if (!leaderData?.name) {
    return {
      title: 'Representative Dossier | The Opinar Gazette',
      desc: 'Track elected representative performance and citizen open questions on Opinar.'
    };
  }
  const roleTag = leaderData.type === 'MP_LS' || leaderData.repType === 'MP' ? 'MP' : 'MLA';
  const rawParty = (leaderData.party || 'IND').trim();
  const shortParty = rawParty.toUpperCase() === 'INDEPENDENT' ? 'IND' : rawParty;
  const constRaw = leaderData.constituency || '';
  const constClean = constRaw.replace(/\s*\((SC|ST)\)\s*$/i, '').trim() || constRaw;
  const statePart = leaderData.state ? `, ${leaderData.state}` : '';

  let title;
  if (!constClean || constClean === 'Constituency') {
    const t = `${leaderData.name} (${shortParty}) ${roleTag} | Opinar`;
    title = t.length <= 60 ? t : `${leaderData.name} (${shortParty}) ${roleTag}`;
  } else {
    const t1 = `${constClean} ${roleTag}: ${leaderData.name} (${shortParty}) | Opinar`;
    const t2 = `${constClean} ${roleTag}: ${leaderData.name} (${shortParty})`;
    const t3 = `${constClean} ${roleTag}: ${leaderData.name}`;
    title = t1.length <= 60 ? t1 : t2.length <= 60 ? t2 : t3.length <= 60 ? t3 : `${t3.slice(0, 57)}...`;
  }

  const statusLower = (leaderData.status || 'Active').toLowerCase();
  const standingLabel = statusLower === 'active' ? 'current' : statusLower === 'deceased' ? 'former' : statusLower;
  const ageSnippet = leaderData.age ? `, age ${leaderData.age}` : '';
  const yearSnippet = leaderData.electionYear ? ` (elected ${leaderData.electionYear})` : '';
  const eduSnippet = leaderData.education ? ` ${leaderData.education}.` : '';
  const fullWithEdu = constRaw
    ? `${leaderData.name} (${shortParty}${ageSnippet}) is the ${standingLabel} ${roleTag} of ${constRaw}${statePart}${yearSnippet}.${eduSnippet} View career & record on Opinar.`
    : `${leaderData.name} (${shortParty}${ageSnippet}) represents${statePart || ' India'} as an elected ${roleTag}${yearSnippet}. View career & record on Opinar.`;
  const compactNoEdu = constRaw
    ? `${leaderData.name} (${shortParty}${ageSnippet}) is the ${standingLabel} ${roleTag} of ${constRaw}${statePart}${yearSnippet}. View career & public record on Opinar.`
    : `${leaderData.name} (${shortParty}${ageSnippet}) represents${statePart || ' India'} as an elected ${roleTag}${yearSnippet}. View profile on Opinar.`;
  const desc = fullWithEdu.length <= 155 ? fullWithEdu : compactNoEdu.length <= 155 ? compactNoEdu : `${compactNoEdu.slice(0, 152).replace(/\s+\S*$/, '')}.`;

  return { title, desc };
};

const navigateClient = (url) => {
  window.history.pushState({}, '', url);
  window.dispatchEvent(new Event('popstate'));
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

export default function LeaderDetail({ leaderId, onBack, openRegisterModal }) {
  const [leader, setLeader] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [relatedLeaders, setRelatedLeaders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isShareOpen, setIsShareOpen] = useState(false);

  const [sortOption, setSortOption] = useState('supported');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter] = useState('All');

  useEffect(() => {
    let isMounted = true;

    const fetchLeaderData = (showLoading = false) => {
      if (showLoading) setLoading(true);
      Promise.all([
        api.getLeaderById(leaderId),
        api.getPosts({ leaderId, isOpenQuestion: 'true', sort: sortOption, category: categoryFilter })
      ]).then(([leaderData, postsData]) => {
        if (isMounted) {
          setLeader(leaderData);

          if (leaderData?.state) {
            api.getLeaders({ state: leaderData.state, limit: 8 }).then(data => {
              const list = Array.isArray(data) ? data : (data?.leaders || []);
              if (isMounted) {
                setRelatedLeaders(list.filter(l => l.id !== leaderData.id).slice(0, 6));
              }
            }).catch(() => {});
          }

          if (leaderData?.name) {
            const { title: pageTitle, desc: pageDesc } = buildLeaderSeo(leaderData);
            document.title = pageTitle;
            const metaDesc = document.querySelector('meta[name="description"]');
            if (metaDesc) metaDesc.setAttribute('content', pageDesc);
            const ogTitle = document.querySelector('meta[property="og:title"]');
            if (ogTitle) ogTitle.setAttribute('content', pageTitle);
            const ogDesc = document.querySelector('meta[property="og:description"]');
            if (ogDesc) ogDesc.setAttribute('content', pageDesc);
            const ogUrl = document.querySelector('meta[property="og:url"]');
            if (ogUrl) ogUrl.setAttribute('content', window.location.href);
            const photoUrl = leaderData.profilePhoto || leaderData.profilePhotoUrl || leaderData.photoURL;
            if (photoUrl) {
              const ogImage = document.querySelector('meta[property="og:image"]');
              if (ogImage) ogImage.setAttribute('content', photoUrl);
            }
          }

          let list = Array.isArray(postsData) ? postsData : (postsData?.posts || []);
          let filtered = list.filter(p => p.isOpenQuestion === true || p.targetLeaderId === leaderId || p.targetLeaderId === leaderData?.id);
          if (statusFilter === 'Answered') filtered = filtered.filter(p => p.responseStatus === 'answered');
          if (statusFilter === 'Unanswered') filtered = filtered.filter(p => p.responseStatus === 'pending');

          setQuestions(filtered);
          setLoading(false);
        }
      }).catch(() => {
        if (isMounted) setLoading(false);
      });
    };

    fetchLeaderData(true);
    const intervalId = setInterval(() => fetchLeaderData(false), 60000);

    return () => {
      isMounted = false;
      clearInterval(intervalId);
    };
  }, [leaderId, sortOption, categoryFilter, statusFilter]);

  const handleOpenWebsite = () => {
    if (leader?.website) {
      let url = leader.website.trim();
      if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const photoUrl = leader?.profilePhoto || leader?.profilePhotoUrl || leader?.photoURL;
  const roleLabel = leader?.type === 'MP_LS' || leader?.repType === 'MP' ? 'MP' : 'MLA';
  const { title: highCtrTitle, desc: highCtrDesc } = buildLeaderSeo(leader);

  return (
    <div className="container page-main-container" style={{ padding: '28px 28px 56px', maxWidth: '1040px' }}>
      <Helmet>
        <title>{highCtrTitle}</title>
        <meta name="description" content={highCtrDesc} />
        <meta name="keywords" content={`${leader?.name || 'Indian politician'}, ${leader?.name || ''} ${leader?.party || ''}, ${roleLabel} ${leader?.name || ''}, ${leader?.name || ''} ${leader?.constituency || ''}, ${leader?.name || ''} MLA, ${leader?.name || ''} MP, ${leader?.constituency || ''} election result`} />
        <link rel="canonical" href={`https://www.opinar.in/directory/${leader?.id || leaderId || ''}`} />

        <meta property="og:title" content={highCtrTitle} />
        <meta property="og:description" content={highCtrDesc} />
        <meta property="og:url" content={`https://www.opinar.in/directory/${leader?.id || leaderId || ''}`} />
        <meta property="og:type" content="profile" />
        <meta property="og:image" content={photoUrl || 'https://www.opinar.in/og-image.jpg'} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content={photoUrl || 'https://www.opinar.in/og-image.jpg'} />

        {leader?.name && (
          <script type="application/ld+json">
            {JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "Person",
                  "name": leader.name,
                  "jobTitle": leader.portfolio || (leader.type === 'MP_LS' ? 'Member of Parliament (Lok Sabha)' : 'Member of Legislative Assembly'),
                  "affiliation": {
                    "@type": "Organization",
                    "name": leader.party
                  },
                  "address": {
                    "@type": "PostalAddress",
                    "addressRegion": leader.state,
                    "addressCountry": "IN"
                  }
                },
                {
                  "@type": "BreadcrumbList",
                  "itemListElement": [
                    { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://www.opinar.in/" },
                    { "@type": "ListItem", "position": 2, "name": "Directory", "item": "https://www.opinar.in/directory" },
                    { "@type": "ListItem", "position": 3, "name": leader.state || "State", "item": `https://www.opinar.in/elections/state/${(leader.state || 'india').replace(/&/g, 'and').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}` },
                    { "@type": "ListItem", "position": 4, "name": `${leader.name} (${leader.party || 'Leader'})`, "item": `https://www.opinar.in/directory/${leader.id}` }
                  ]
                },
                {
                  "@type": "FAQPage",
                  "mainEntity": [
                    {
                      "@type": "Question",
                      "name": `Which constituency does ${leader.name} represent?`,
                      "acceptedAnswer": {
                        "@type": "Answer",
                        "text": `${leader.name} represents ${leader.constituency || 'their constituency'} in ${leader.state} as a member of ${leader.party}.`
                      }
                    },
                    {
                      "@type": "Question",
                      "name": `How can I ask an open question to ${leader.name}?`,
                      "acceptedAnswer": {
                        "@type": "Answer",
                        "text": `You can post a verified citizen open question to ${leader.name} directly on their Opinar profile page.`
                      }
                    }
                  ]
                }
              ]
            })}
          </script>
        )}
      </Helmet>

      {/* Top Folio Breadcrumb & Return Strip */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px', paddingBottom: '10px', borderBottom: '1px solid var(--rule-hairline)' }}>
        {leader ? (
          <nav aria-label="Breadcrumb" style={{ display: 'flex', alignItems: 'center', gap: '8px', fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-pewter)', flexWrap: 'wrap' }}>
            <a href="/" onClick={(e) => { e.preventDefault(); navigateClient('/'); }} style={{ color: 'var(--ink-black)', textDecoration: 'none', fontWeight: 700 }}>FRONT PAGE</a>
            <span>/</span>
            <a href="/directory" onClick={(e) => { e.preventDefault(); onBack?.(); }} style={{ color: 'var(--ink-black)', textDecoration: 'none', fontWeight: 700 }}>REPRESENTATIVES</a>
            <span>/</span>
            <span>{(leader.state || 'STATE').toUpperCase()}</span>
            <span>/</span>
            <span style={{ color: 'var(--ink-black)', fontWeight: 700 }}>{leader.name.toUpperCase()}</span>
          </nav>
        ) : <span />}

        <button onClick={onBack} className="btn-secondary" style={{ height: '30px', padding: '0 12px', fontSize: '10.5px' }}>
          ← RETURN TO REGISTER
        </button>
      </div>

      {/* REPRESENTATIVE BIOGRAPHICAL DOSSIER */}
      {leader && (
        <div className="gazette-card" style={{ padding: '28px 30px', marginBottom: '26px', borderTop: '3px solid var(--ink-black)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '20px', paddingBottom: '22px', borderBottom: '4px double var(--ink-black)' }}>
            <div style={{ display: 'flex', gap: '20px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={leader.name}
                  style={{ width: '82px', height: '82px', objectFit: 'cover', border: '1px solid var(--ink-black)', padding: '2px', backgroundColor: 'var(--paper-sheet)', flexShrink: 0 }}
                />
              ) : (
                <div style={{ width: '82px', height: '82px', backgroundColor: 'var(--ink-black)', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-serif)', fontSize: '34px', fontWeight: 800, flexShrink: 0 }}>
                  {leader.name?.charAt(0)}
                </div>
              )}

              <div>
                <div className="broadsheet-kicker" style={{ marginBottom: '6px' }}>
                  REPRESENTATIVE DOSSIER • {leader.chamber || 'LEGISLATIVE ASSEMBLY'}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px', flexWrap: 'wrap' }}>
                  <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: '32px', fontWeight: 900, margin: 0, color: 'var(--ink-black)', lineHeight: 1.15 }}>
                    {leader.name}
                  </h1>
                  <span className="badge badge-official" style={{ gap: '6px' }}>
                    {getPartyFlag(leader.party) && (
                      <img
                        src={getPartyFlag(leader.party)}
                        alt=""
                        style={{ width: '14px', height: '14px', objectFit: 'contain', backgroundColor: '#FFFFFF', padding: '1px' }}
                      />
                    )}
                    <span>{leader.party}</span>
                  </span>
                  <span className="badge badge-verified">{leader.type}</span>
                  {leader.status && leader.status !== 'Active' && (
                    <span className="badge badge-featured">
                      {leader.status.toUpperCase()}
                    </span>
                  )}
                </div>

                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--ink-charcoal)', letterSpacing: '0.03em' }}>
                  CONSTITUENCY: <strong>{leader.constituency}</strong> • STATE: <strong>{leader.state}</strong>
                </div>

                {leader.portfolio && (
                  <div style={{ fontFamily: 'var(--font-editorial)', fontStyle: 'italic', fontSize: '15px', color: 'var(--ink-graphite)', marginTop: '6px' }}>
                    Portfolio: {leader.portfolio}
                  </div>
                )}

                {leader.statusNote && (
                  <div style={{ backgroundColor: 'var(--paper-tint)', borderLeft: '3px solid var(--ink-black)', padding: '8px 12px', marginTop: '10px', fontFamily: 'var(--font-editorial)', fontSize: '13.5px', color: 'var(--ink-charcoal)' }}>
                    <strong>Archival Note:</strong> {leader.statusNote}
                  </div>
                )}
              </div>
            </div>

            {/* Dossier Actions */}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setIsShareOpen(true)}
                className="btn-secondary"
                style={{ height: '32px', padding: '0 12px', fontSize: '10.5px' }}
              >
                SHARE DOSSIER
              </button>
              {leader.website && (
                <button
                  type="button"
                  onClick={handleOpenWebsite}
                  className="btn-secondary"
                  style={{ height: '32px', padding: '0 12px', fontSize: '10.5px' }}
                >
                  OFFICIAL RECORD ↗
                </button>
              )}
            </div>
          </div>

          <div style={{ marginTop: '24px' }}>
            <LeaderPulseCard
              leader={leader}
              onPulseUpdated={(newPulse) => setLeader((prev) => (prev ? { ...prev, pulse: newPulse } : prev))}
            />
          </div>

          {/* POLITICAL CHRONOLOGY & CAREER TIMELINE */}
          {leader.careerTimeline && leader.careerTimeline.length > 0 && (
            <div style={{ marginTop: '30px' }}>
              <div className="broadsheet-section-header">
                <h3 className="broadsheet-section-title">Political Career &amp; Electoral Chronology</h3>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', position: 'relative', marginLeft: '6px', paddingLeft: '22px', borderLeft: '1px solid var(--ink-black)' }}>
                {leader.careerTimeline.map((milestone, idx) => (
                  <div key={idx} style={{ position: 'relative' }}>
                    <div
                      style={{
                        position: 'absolute',
                        left: '-27px',
                        top: '5px',
                        width: '9px',
                        height: '9px',
                        backgroundColor: 'var(--ink-black)',
                        border: '2px solid var(--paper-sheet)'
                      }}
                    />
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px', flexWrap: 'wrap' }}>
                      <span className="badge badge-official">{milestone.year}</span>
                      {milestone.place && (
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-pewter)' }}>
                          {milestone.place.toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div style={{ fontFamily: 'var(--font-serif)', fontSize: '17px', fontWeight: 800, color: 'var(--ink-black)', marginBottom: '4px' }}>
                      {milestone.title}
                    </div>
                    <div style={{ fontFamily: 'var(--font-editorial)', fontSize: '14.5px', color: 'var(--ink-graphite)', lineHeight: 1.6 }}>
                      {milestone.description}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* FREQUENTLY ASKED QUESTIONS */}
          <div style={{ marginTop: '32px' }}>
            <div className="broadsheet-section-header">
              <h3 className="broadsheet-section-title">Archival Notes &amp; Reference Questions</h3>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
              <div style={{ background: 'var(--paper-tint)', border: '1px solid var(--rule-hairline)', padding: '16px' }}>
                <h4 style={{ fontFamily: 'var(--font-serif)', fontSize: '15.5px', fontWeight: 800, margin: '0 0 6px 0', color: 'var(--ink-black)' }}>
                  Which constituency does {leader.name} represent?
                </h4>
                <p style={{ fontFamily: 'var(--font-editorial)', fontSize: '14px', color: 'var(--ink-graphite)', margin: 0, lineHeight: 1.55 }}>
                  {leader.name} represents the <strong>{leader.constituency}</strong> constituency in <strong>{leader.state}</strong> as an elected {roleLabel} affiliated with <strong>{leader.party}</strong>.
                </p>
              </div>
              <div style={{ background: 'var(--paper-tint)', border: '1px solid var(--rule-hairline)', padding: '16px' }}>
                <h4 style={{ fontFamily: 'var(--font-serif)', fontSize: '15.5px', fontWeight: 800, margin: '0 0 6px 0', color: 'var(--ink-black)' }}>
                  How may citizens address an open inquiry to {leader.name}?
                </h4>
                <p style={{ fontFamily: 'var(--font-editorial)', fontSize: '14px', color: 'var(--ink-graphite)', margin: 0, lineHeight: 1.55 }}>
                  Citizens may file verified public inquiries directly below on {leader.name}’s dossier to record constituency grievances and track representative accountability.
                </p>
              </div>
            </div>
          </div>

          {/* PEER STATE REPRESENTATIVES */}
          {relatedLeaders.length > 0 && (
            <div style={{ marginTop: '32px' }}>
              <div className="broadsheet-section-header">
                <h3 className="broadsheet-section-title">Colleagues Representing {leader.state}</h3>
                {leader.state && (
                  <a
                    href={`/elections/state/${leader.state.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigateClient(`/elections/state/${leader.state.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`);
                    }}
                    style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, color: 'var(--ink-black)', textDecoration: 'none' }}
                  >
                    {leader.state.toUpperCase()} ASSEMBLY ARCHIVE →
                  </a>
                )}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
                {relatedLeaders.map(peer => (
                  <a
                    key={peer.id}
                    href={`/directory/${peer.id}`}
                    onClick={(e) => { e.preventDefault(); navigateClient(`/directory/${peer.id}`); }}
                    className="gazette-card"
                    style={{ display: 'block', padding: '14px 16px', textDecoration: 'none', color: 'var(--ink-black)' }}
                  >
                    <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 800, fontSize: '15px', marginBottom: '4px' }}>{peer.name}</div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-slate)' }}>
                      <strong style={{ color: 'var(--ink-black)' }}>{peer.party}</strong> • {peer.constituency}
                    </div>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* CITIZEN PUBLIC INQUIRIES & LETTERS */}
      {leader && (
        <section style={{ marginTop: '12px', marginBottom: '28px' }}>
          <div className="broadsheet-section-header">
            <div>
              <h2 className="broadsheet-section-title">Public Inquiries &amp; Letters Addressed to {leader.name}</h2>
              <p style={{ margin: '2px 0 0 0', fontFamily: 'var(--font-editorial)', fontStyle: 'italic', fontSize: '14px', color: 'var(--ink-slate)' }}>
                Record constituency infrastructure updates or file open civic inquiries.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter inquiries by category"
                style={{ width: 'auto', fontSize: '12px', padding: '6px 10px' }}
              >
                {CATEGORIES.map(c => <option key={c} value={c}>{c === 'All' ? 'All Subjects' : c}</option>)}
              </select>
              <select
                value={sortOption}
                onChange={(e) => setSortOption(e.target.value)}
                aria-label="Sort inquiries"
                style={{ width: 'auto', fontSize: '12px', padding: '6px 10px' }}
              >
                <option value="supported">Most Endorsed</option>
                <option value="recent">Latest Filed</option>
                <option value="discussed">Most Debated</option>
              </select>
            </div>
          </div>

          <PostComposer
            presetLeader={leader}
            openRegisterModal={openRegisterModal}
            onPostCreated={(newPost) => setQuestions(prev => [newPost, ...prev])}
          />

          {loading ? (
            <div style={{ fontFamily: 'var(--font-mono)', color: 'var(--ink-pewter)', fontSize: '11.5px', padding: '12px 0' }}>
              RETRIEVING FILED CITIZEN INQUIRIES...
            </div>
          ) : questions.length === 0 ? (
            <div className="gazette-card" style={{ padding: '24px', textAlign: 'center', fontFamily: 'var(--font-editorial)', fontStyle: 'italic', color: 'var(--ink-slate)', fontSize: '14.5px' }}>
              No public inquiries have been filed yet for {leader.name}. Be the first constituent to place a question on the public record.
            </div>
          ) : (
            questions.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onDelete={(id) => setQuestions(prev => prev.filter(p => p.id !== id))}
              />
            ))
          )}
        </section>
      )}

      <ShareLeaderModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        leader={leader}
      />
    </div>
  );
}
