import { Helmet } from 'react-helmet-async';
import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { db } from '../firebase';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { getPartyFlag, getPartySymbol } from '../utils/party_utils';

const ISSUE_OPTIONS = [
  { key: 'roads', label: 'Roads', icon: '🛣️' },
  { key: 'water', label: 'Water', icon: '💧' },
  { key: 'electricity', label: 'Electricity', icon: '⚡' },
  { key: 'healthSchools', label: 'Health & Schools', icon: '🏥' },
  { key: 'jobsSafety', label: 'Jobs & Safety', icon: '💼' }
];

const normAlpha = (text) => String(text || '')
  .replace(/\s*\((sc|st|gen|bl)\)\s*/gi, '')
  .replace(/&/g, 'and')
  .toLowerCase()
  .replace(/[^a-z0-9]/g, '');

const navigateSPA = (url) => {
  window.history.pushState({}, '', url);
  window.dispatchEvent(new Event('popstate'));
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

const getVoterToken = () => {
  try {
    let tok = localStorage.getItem('opinar_voter_token');
    if (!tok) {
      tok = 'v_' + Math.random().toString(36).slice(2, 12) + '_' + Date.now().toString(36);
      localStorage.setItem('opinar_voter_token', tok);
    }
    return tok;
  } catch {
    return 'v_session_guest';
  }
};

export default function ConstituencyResult({ year, stateSlug, constituencySlug, isLS = true, docId = null, onBack }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pulse, setPulse] = useState(null);
  const [userVote, setUserVote] = useState({ rating: null, issues: [] });
  const [savingPulse, setSavingPulse] = useState(false);

  useEffect(() => {
    let active = true;

    async function fetchResult() {
      setLoading(true);
      setData(null);
      let resolved = null;

      try {
        const apiRes = await api.getConstituencyResult({
          type: isLS ? 'LOK_SABHA' : 'ASSEMBLY',
          state: stateSlug,
          year,
          constituency: constituencySlug,
          docId: docId || undefined
        });
        if (apiRes && !apiRes.error) {
          resolved = apiRes;
        }
      } catch {
        // Continue to Firestore fallback
      }

      if (!resolved || !Array.isArray(resolved.candidates) || resolved.candidates.length === 0) {
        try {
          const possibleIds = [
            docId,
            `LS_${year}_${stateSlug}_${constituencySlug}`,
            `${stateSlug}_${year}_${constituencySlug}`,
            `ASSEMBLY_${stateSlug}_${year}_${constituencySlug}`,
            `${(stateSlug || '').replace(/-/g, '_')}_${year}_${(constituencySlug || '').replace(/-/g, '')}`
          ].filter(Boolean);

          for (const id of possibleIds) {
            const ref = doc(db, 'elections_constituencies', id);
            const snapshot = await getDoc(ref);
            if (snapshot.exists()) {
              resolved = { id: snapshot.id, ...snapshot.data() };
              break;
            }
          }

          if (!resolved && year) {
            const q = query(collection(db, 'elections_constituencies'), where('year', '==', parseInt(year, 10)));
            const snap = await getDocs(q);
            const targetAlpha = normAlpha(constituencySlug);
            const targetStateAlpha = normAlpha(stateSlug);
            snap.forEach(docSnap => {
              if (resolved) return;
              const d = docSnap.data();
              if (normAlpha(d.constituency) === targetAlpha && (!targetStateAlpha || normAlpha(d.state) === targetStateAlpha)) {
                resolved = { id: docSnap.id, ...d };
              }
            });
          }
        } catch (error) {
          console.error('Error fetching constituency from Firestore:', error);
        }
      }

      if (active) {
        setData(resolved);
        setPulse(resolved?.pulse || {
          satisfied: 0, neutral: 0, dissatisfied: 0, totalRatings: 0, approvalPct: 0,
          issues: { roads: 0, water: 0, electricity: 0, healthSchools: 0, jobsSafety: 0 }
        });
        if (resolved?.seatKey) {
          try {
            const saved = localStorage.getItem(`opinar_seat_pulse_${resolved.seatKey}`);
            if (saved) setUserVote(JSON.parse(saved));
            else setUserVote({ rating: null, issues: [] });
          } catch {}
        }
        setLoading(false);
      }
    }

    fetchResult();
    return () => { active = false; };
  }, [year, stateSlug, constituencySlug, isLS, docId]);

  if (loading) {
    return <div className="container" style={{ padding: '40px 24px', color: 'var(--text-muted)' }}>Loading constituency intelligence...</div>;
  }

  if (!data) {
    return (
      <div className="container" style={{ padding: '40px 24px', color: 'var(--text-muted)' }}>
        <button
          onClick={onBack}
          style={{ background: 'transparent', border: 'none', color: 'var(--accent-primary)', cursor: 'pointer', marginBottom: '24px', fontSize: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}
        >
          ← Back to {year} Results
        </button>
        <div>Result not found for {constituencySlug} ({year}).</div>
      </div>
    );
  }

  let candidatesList = Array.isArray(data.candidates) && data.candidates.length > 0 ? [...data.candidates] : [];
  if (candidatesList.length === 0 && (data.winner || data.party)) {
    const winnerVotes = parseInt(data.votes, 10) || 0;
    const marginVotes = parseInt(data.margin, 10) || 0;
    const inferredTotal = parseInt(data.total_votes || data.totalVotes, 10) || (winnerVotes > 0 ? winnerVotes + Math.max(0, winnerVotes - marginVotes) : 0);

    candidatesList.push({
      position: 1,
      name: data.winner || 'Declared Winner',
      party: data.party || 'IND',
      votes: winnerVotes,
      percentage: inferredTotal > 0 && winnerVotes > 0 ? parseFloat(((winnerVotes / inferredTotal) * 100).toFixed(2)) : null
    });

    if (winnerVotes > 0 && marginVotes > 0 && winnerVotes > marginVotes) {
      const runnerUpVotes = winnerVotes - marginVotes;
      candidatesList.push({
        position: 2,
        name: 'Runner-Up',
        party: '—',
        votes: runnerUpVotes,
        percentage: inferredTotal > 0 ? parseFloat(((runnerUpVotes / inferredTotal) * 100).toFixed(2)) : null
      });
    }
  }

  const computedTotalVotes =
    parseInt(data.total_votes || data.totalVotes, 10) ||
    candidatesList.reduce((sum, c) => sum + (parseInt(c.votes, 10) || 0), 0) ||
    0;

  candidatesList = candidatesList.map((c, idx) => {
    const v = parseInt(c.votes, 10) || 0;
    const pct = c.percentage !== undefined && c.percentage !== null
      ? c.percentage
      : (computedTotalVotes > 0 && v > 0 ? parseFloat(((v / computedTotalVotes) * 100).toFixed(2)) : null);
    return { ...c, position: c.position || idx + 1, votes: v, percentage: pct };
  });

  const winner = candidatesList[0];
  const runnerUp = candidatesList[1];
  const isAssembly = data.electionType === 'ASSEMBLY' || !isLS;
  const electionLabel = isAssembly ? `State Assembly ${year}` : `Lok Sabha ${year}`;
  const resolvedStateSlug = data.stateSlug || stateSlug;
  const resolvedSeatSlug = data.constituencySlug || constituencySlug;
  const canonicalUrl = isAssembly
    ? `https://www.opinar.in/elections/state/${resolvedStateSlug}/${year}/${resolvedSeatSlug}`
    : `https://www.opinar.in/elections/lok-sabha/${year}/${resolvedStateSlug}/${resolvedSeatSlug}`;

  const rawTitle = `${data.constituency} Election Result ${year}: ${winner ? winner.name + ' (' + winner.party + ')' : 'Winner'} | Opinar`;
  const seoTitle = rawTitle.length <= 64 ? rawTitle : `${data.constituency} Result ${year} (${winner?.party || ''}) | Opinar`;
  const seoDescription = `${winner ? winner.name + ' (' + winner.party + ')' : 'Candidate'} won ${data.constituency} (${data.state}) in ${year} by ${data.margin ? data.margin.toLocaleString() : 'declared'} votes. Full candidate returns, historical cycles & citizen pulse on Opinar.`;

  const insights = data.insights || {};
  const history = Array.isArray(data.history) ? data.history : [];
  const adjacentSeats = Array.isArray(data.adjacentSeats) ? data.adjacentSeats : [];
  const matchedLeaders = Array.isArray(data.matchedLeaders) ? data.matchedLeaders : [];

  const seatKey = data.seatKey || `${isAssembly ? 'ae' : 'ls'}_${resolvedStateSlug}_${resolvedSeatSlug}`;
  const handleSeatPulse = async (payload) => {
    if (savingPulse) return;
    setSavingPulse(true);
    try {
      const res = await api.voteConstituencyPulse({
        seatKey,
        voterToken: getVoterToken(),
        ...payload
      });
      if (res?.pulse) setPulse(res.pulse);
      if (res?.userVote) {
        setUserVote(res.userVote);
        try {
          localStorage.setItem(`opinar_seat_pulse_${seatKey}`, JSON.stringify(res.userVote));
        } catch {}
      }
    } catch {}
    setSavingPulse(false);
  };

  const faqEntities = [
    {
      "@type": "Question",
      "name": `Who won the ${data.constituency} election in ${year}?`,
      "acceptedAnswer": {
        "@type": "Answer",
        "text": `${winner ? winner.name : 'The winning candidate'} (${winner ? winner.party : 'Independent'}) won ${data.constituency} (${data.state}) in ${year} with ${winner?.votes ? winner.votes.toLocaleString() : 'declared'} votes${winner?.percentage ? ` (${winner.percentage}% vote share)` : ''}.`
      }
    },
    {
      "@type": "Question",
      "name": `What was the victory margin in ${data.constituency} in ${year}?`,
      "acceptedAnswer": {
        "@type": "Answer",
        "text": `The victory margin in ${data.constituency} (${year}) was ${data.margin ? data.margin.toLocaleString() + ' votes' : 'declared by the Election Commission'}${runnerUp && runnerUp.name !== 'Runner-Up' ? ` against runner-up ${runnerUp.name} (${runnerUp.party})` : ''}.`
      }
    },
    {
      "@type": "Question",
      "name": `How many total votes were polled in ${data.constituency} in ${year}?`,
      "acceptedAnswer": {
        "@type": "Answer",
        "text": `A total of ${computedTotalVotes ? computedTotalVotes.toLocaleString() : 'valid'} votes were cast across ${candidatesList.length} listed contenders in ${data.constituency}${data.turnout_percentage ? ` (${data.turnout_percentage}% turnout)` : ''}.`
      }
    },
    ...(insights.prevYear ? [{
      "@type": "Question",
      "name": `Did ${data.constituency} change parties in ${year} compared to ${insights.prevYear}?`,
      "acceptedAnswer": {
        "@type": "Answer",
        "text": insights.flipped
          ? `Yes, ${data.constituency} flipped from ${insights.prevParty} (${insights.prevWinner}, ${insights.prevYear}) to ${winner?.party} (${winner?.name}) in ${year}.`
          : `No, ${winner?.party || 'the incumbent party'} retained ${data.constituency} in ${year}, extending its streak to ${insights.incumbencyStreak || 1} consecutive election cycle(s).`
      }
    }] : [])
  ];

  const schemaGraph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://www.opinar.in/" },
          { "@type": "ListItem", "position": 2, "name": "Elections", "item": "https://www.opinar.in/elections" },
          { "@type": "ListItem", "position": 3, "name": data.state, "item": `https://www.opinar.in/elections/state/${resolvedStateSlug}` },
          { "@type": "ListItem", "position": 4, "name": `${data.constituency} (${year})`, "item": canonicalUrl }
        ]
      },
      {
        "@type": "FAQPage",
        "mainEntity": faqEntities
      }
    ]
  };

  const totalSeatRatings = pulse?.totalRatings || 0;
  const satPct = totalSeatRatings > 0 ? Math.round(((pulse?.satisfied || 0) / totalSeatRatings) * 100) : 0;

  return (
    <div className="container page-main-container" style={{ padding: '28px 24px 48px', maxWidth: '1080px' }}>
      <Helmet>
        <title>{seoTitle}</title>
        <meta name="description" content={seoDescription} />
        <meta name="keywords" content={`${data.constituency} election result ${year}, who won ${data.constituency}, ${winner?.name || ''} margin, ${data.constituency} ${isAssembly ? 'mla' : 'mp'} election, ${data.state} election results`} />
        <link rel="canonical" href={canonicalUrl} />

        <meta property="og:title" content={seoTitle} />
        <meta property="og:description" content={seoDescription} />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:type" content="article" />

        <script type="application/ld+json">{JSON.stringify(schemaGraph)}</script>
      </Helmet>

      {/* Breadcrumbs + Back Button */}
      <nav aria-label="Breadcrumb" style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', color: 'var(--text-muted)', marginBottom: '14px', flexWrap: 'wrap' }}>
        <a href="/" onClick={(e) => { e.preventDefault(); navigateSPA('/'); }} style={{ color: '#0369A1', textDecoration: 'none', fontWeight: 600 }}>Home</a>
        <span>/</span>
        <a href={isAssembly ? `/elections/state/${resolvedStateSlug}` : `/elections/lok-sabha/${year}`} onClick={(e) => { e.preventDefault(); onBack?.(); }} style={{ color: '#0369A1', textDecoration: 'none', fontWeight: 600 }}>
          {isAssembly ? `${data.state} ${year}` : `Lok Sabha ${year}`}
        </a>
        <span>/</span>
        <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{data.constituency}</span>
      </nav>

      {/* Hero Constituency Header Card */}
      <header className="gazette-card" style={{ padding: '24px 26px', marginBottom: '22px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '10px' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: '#0369A1', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
            {electionLabel} • {data.state}
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {insights.flipped ? (
              <span className="badge" style={{ backgroundColor: '#FEF3C7', color: '#92400E', border: '1px solid #FCD34D' }}>
                🔄 Flipped ({insights.prevParty} → {winner?.party})
              </span>
            ) : insights.incumbencyStreak >= 2 ? (
              <span className="badge badge-published">
                🏛️ {winner?.party} Held ({insights.incumbencyStreak} Cycles)
              </span>
            ) : null}

            {insights.notaExceededMargin && (
              <span className="badge badge-trending">
                ⚠️ NOTA ({insights.notaVotes?.toLocaleString()}) &gt; Margin
              </span>
            )}
            {insights.closeContest && (
              <span className="badge badge-featured">⚡ Close Contest</span>
            )}
          </div>
        </div>

        <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: '34px', fontWeight: 800, margin: '0 0 14px 0', color: 'var(--text-primary)' }}>
          {data.constituency} Election Result ({year})
        </h1>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px', color: 'var(--text-muted)', fontSize: '15px', marginBottom: insights.narrative ? '16px' : 0 }}>
          <div>Total Votes: <strong style={{ color: 'var(--text-primary)' }}>{computedTotalVotes ? computedTotalVotes.toLocaleString() : 'N/A'}</strong></div>
          <div>Winning Margin: <strong style={{ color: '#059669' }}>{typeof data.margin === 'number' ? data.margin.toLocaleString() : (data.margin || 'N/A')}</strong></div>
          {data.turnout_percentage ? (
            <div>
              Turnout: <strong style={{ color: 'var(--text-primary)' }}>{data.turnout_percentage}%</strong>
              {insights.turnoutVsState !== null && insights.turnoutVsState !== undefined && (
                <span style={{ fontSize: '12px', marginLeft: '6px', color: insights.turnoutVsState >= 0 ? '#059669' : '#B45309', fontWeight: 600 }}>
                  ({insights.turnoutVsState >= 0 ? `+${insights.turnoutVsState}%` : `${insights.turnoutVsState}%`} vs {data.state} avg)
                </span>
              )}
            </div>
          ) : null}
        </div>

        {insights.narrative && (
          <p style={{ margin: 0, padding: '12px 14px', backgroundColor: '#F8FAFC', borderRadius: '8px', borderLeft: '3px solid #0284C7', fontSize: '14px', color: '#334155', lineHeight: 1.6 }}>
            {insights.narrative}
          </p>
        )}
      </header>

      {/* Matched Leader Profiles (Links Seat Pages -> Leader Directory Scorecards) */}
      {matchedLeaders.length > 0 && (
        <section style={{ marginBottom: '22px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
            {matchedLeaders.map(leader => (
              <a
                key={leader.id}
                href={`/directory/${leader.id}`}
                onClick={(e) => { e.preventDefault(); navigateSPA(`/directory/${leader.id}`); }}
                className="gazette-card"
                style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', textDecoration: 'none', color: 'inherit' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                  {leader.profilePhoto ? (
                    <img src={leader.profilePhoto} alt={leader.name} style={{ width: '44px', height: '44px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                  ) : (
                    <div style={{ width: '44px', height: '44px', borderRadius: '50%', backgroundColor: '#0F172A', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, flexShrink: 0 }}>
                      {leader.name?.charAt(0)}
                    </div>
                  )}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '14.5px', color: 'var(--text-primary)' }}>{leader.name}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      {leader.party} • Tracked {leader.type === 'MP_LS' ? 'MP' : 'MLA'} Profile
                    </div>
                  </div>
                </div>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px', fontWeight: 700, color: '#0369A1', flexShrink: 0 }}>
                  {leader.totalRatings > 0 ? `${leader.approvalPct}% 👍 →` : 'Rate Leader →'}
                </span>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* Interactive Constituency Citizen Pulse Poll */}
      <section className="gazette-card" style={{ padding: '20px 24px', marginBottom: '22px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
          <div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700, color: '#0369A1' }}>
              CONSTITUENCY MOOD PULSE • जनमत सर्वे
            </div>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '19px', fontWeight: 800, margin: '2px 0 0 0' }}>
              Are voters satisfied with local work in {data.constituency}?
            </h2>
          </div>
          {totalSeatRatings > 0 && (
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', fontWeight: 700, padding: '4px 10px', borderRadius: '99px', backgroundColor: '#ECFDF5', color: '#047857' }}>
              {satPct}% Satisfied ({totalSeatRatings} votes)
            </span>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', marginBottom: '14px' }}>
          {[
            { key: 'satisfied', label: '👍 Satisfied (संतुष्ट)', count: pulse?.satisfied || 0, bg: '#ECFDF5', border: '#059669', color: '#065F46' },
            { key: 'neutral', label: '😐 Average (ठीक-ठाक)', count: pulse?.neutral || 0, bg: '#FFFBEB', border: '#D97706', color: '#92400E' },
            { key: 'dissatisfied', label: '👎 Needs Change (बदलाव)', count: pulse?.dissatisfied || 0, bg: '#FEF2F2', border: '#DC2626', color: '#991B1B' }
          ].map(opt => {
            const active = userVote.rating === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                disabled={savingPulse}
                onClick={() => handleSeatPulse({ rating: opt.key })}
                style={{
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: active ? `2px solid ${opt.border}` : '1px solid #E2E8F0',
                  backgroundColor: active ? opt.bg : '#F8FAFC',
                  color: active ? opt.color : 'var(--text-primary)',
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <span>{opt.label}</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px' }}>{opt.count}</span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)' }}>Top Local Issue:</span>
          {ISSUE_OPTIONS.map(iss => {
            const active = (userVote.issues || []).includes(iss.key);
            const cnt = pulse?.issues?.[iss.key] || 0;
            return (
              <button
                key={iss.key}
                type="button"
                disabled={savingPulse}
                onClick={() => handleSeatPulse({ issueKey: iss.key })}
                style={{
                  padding: '5px 10px',
                  borderRadius: '99px',
                  border: active ? '1.5px solid #0284C7' : '1px solid #CBD5E1',
                  backgroundColor: active ? '#E0F2FE' : '#FFFFFF',
                  color: active ? '#0369A1' : 'var(--text-primary)',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                {iss.icon} {iss.label}{cnt > 0 ? ` (${cnt})` : ''}
              </button>
            );
          })}
        </div>
      </section>

      {/* Candidate Returns Table */}
      <section className="card table-responsive" style={{ padding: '0', borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--border-color)', backgroundColor: '#FFFFFF', marginBottom: '26px' }}>
        <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, margin: 0 }}>
            Candidate-Wise Votes ({year})
          </h2>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px', color: 'var(--text-muted)' }}>
            Top {candidatesList.length} Returned
          </span>
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid var(--border-color)' }}>
            <tr>
              <th style={{ padding: '14px 20px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '13px' }}>Position</th>
              <th style={{ padding: '14px 20px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '13px' }}>Candidate</th>
              <th style={{ padding: '14px 20px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '13px' }}>Party</th>
              <th style={{ padding: '14px 20px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '13px', textAlign: 'right' }}>Votes</th>
              <th style={{ padding: '14px 20px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '13px', textAlign: 'right' }}>Vote Share</th>
            </tr>
          </thead>
          <tbody>
            {candidatesList.map((c, idx) => (
              <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                <td style={{ padding: '14px 20px', color: c.position === 1 ? '#059669' : 'var(--text-primary)', fontWeight: c.position === 1 ? 'bold' : 'normal', fontSize: '14px' }}>
                  {c.position === 1 ? '🏆 1st (Winner)' : `${c.position}${c.position === 2 ? 'nd' : c.position === 3 ? 'rd' : 'th'}`}
                </td>
                <td style={{ padding: '14px 20px', color: 'var(--text-primary)', fontWeight: c.position === 1 ? 'bold' : 'normal', fontSize: '14px' }}>
                  {c.name}
                </td>
                <td style={{ padding: '14px 20px', color: 'var(--text-muted)', fontSize: '14px' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    {getPartyFlag(c.party) ? (
                      <img src={getPartyFlag(c.party)} alt="" loading="lazy" style={{ width: '16px', height: '16px', objectFit: 'contain', borderRadius: '2px', backgroundColor: '#FFFFFF' }} />
                    ) : (
                      <span>{getPartySymbol(c.party)}</span>
                    )}
                    <span>{c.party}</span>
                  </span>
                </td>
                <td style={{ padding: '14px 20px', color: 'var(--text-primary)', textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '13.5px' }}>
                  {c.votes ? c.votes.toLocaleString() : '—'}
                </td>
                <td style={{ padding: '14px 20px', color: 'var(--text-primary)', textAlign: 'right', fontSize: '13.5px' }}>
                  {c.percentage !== null && c.percentage !== undefined ? (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px' }}>
                      <span>{c.percentage}%</span>
                      <div style={{ width: '58px', height: '6px', background: '#E2E8F0', borderRadius: '3px', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${Math.min(100, c.percentage)}%`, background: c.position === 1 ? '#059669' : '#64748B' }} />
                      </div>
                    </div>
                  ) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Historical Winners Timeline Across Past Election Cycles */}
      {history.length > 1 && (
        <section className="gazette-card table-responsive" style={{ padding: '20px 24px', marginBottom: '26px' }}>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, margin: '0 0 6px 0' }}>
            📜 Past Winners & Election Timeline ({data.constituency})
          </h2>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 14px 0' }}>
            Compare multi-decade winners and margins across every recorded cycle for {data.constituency}. Click any year to view full candidates.
          </p>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13.5px' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid #E2E8F0', color: 'var(--text-muted)' }}>
                <th style={{ padding: '10px 12px' }}>Year</th>
                <th style={{ padding: '10px 12px' }}>Winner</th>
                <th style={{ padding: '10px 12px' }}>Party</th>
                <th style={{ padding: '10px 12px' }}>Runner-Up</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>Margin</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>Turnout</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => {
                const isCurrent = String(h.year) === String(year);
                const cycleUrl = isAssembly
                  ? `/elections/state/${h.stateSlug || resolvedStateSlug}/${h.year}/${h.constituencySlug || resolvedSeatSlug}`
                  : `/elections/lok-sabha/${h.year}/${h.stateSlug || resolvedStateSlug}/${h.constituencySlug || resolvedSeatSlug}`;
                return (
                  <tr key={`${h.year}-${h.winner}`} style={{ borderBottom: '1px solid #F1F5F9', backgroundColor: isCurrent ? '#F0F9FF' : 'transparent' }}>
                    <td style={{ padding: '10px 12px', fontWeight: 800 }}>
                      <a href={cycleUrl} onClick={(e) => { e.preventDefault(); navigateSPA(cycleUrl); }} style={{ color: '#0284C7', textDecoration: 'none' }}>
                        {h.year} {isCurrent ? '•' : ''}
                      </a>
                    </td>
                    <td style={{ padding: '10px 12px', fontWeight: 700 }}>{h.winner || '—'}</td>
                    <td style={{ padding: '10px 12px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        {getPartyFlag(h.party) && (
                          <img src={getPartyFlag(h.party)} alt="" loading="lazy" style={{ width: '14px', height: '14px', objectFit: 'contain', borderRadius: '2px' }} />
                        )}
                        <span>{h.party || '—'}</span>
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px', color: 'var(--text-muted)' }}>
                      {h.runnerUp ? `${h.runnerUp} (${h.runnerUpParty})` : '—'}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                      {h.margin ? h.margin.toLocaleString() : '—'}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                      {h.turnout_percentage ? `${h.turnout_percentage}%` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {/* Visible Frequently Asked Questions */}
      <section className="gazette-card" style={{ padding: '20px 24px', marginBottom: '26px' }}>
        <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, margin: '0 0 14px 0' }}>
          ❓ Key Facts & Frequently Asked Questions
        </h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {faqEntities.map((faq, idx) => (
            <div key={idx} style={{ backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '8px', padding: '14px 16px' }}>
              <h3 style={{ fontSize: '14.5px', fontWeight: 700, margin: '0 0 6px 0', color: 'var(--text-primary)' }}>
                {faq.name}
              </h3>
              <p style={{ fontSize: '13.5px', color: '#475569', margin: 0, lineHeight: 1.55 }}>
                {faq.acceptedAnswer.text}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Adjacent Seats in Same State & Year (Internal Mesh) */}
      {adjacentSeats.length > 0 && (
        <section className="gazette-card" style={{ padding: '20px 24px' }}>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '19px', fontWeight: 800, margin: '0 0 14px 0' }}>
            🗺️ Other {data.state} Constituencies ({year})
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
            {adjacentSeats.map((adj) => {
              const adjUrl = isAssembly
                ? `/elections/state/${adj.stateSlug || resolvedStateSlug}/${adj.year}/${adj.constituencySlug}`
                : `/elections/lok-sabha/${adj.year}/${adj.stateSlug || resolvedStateSlug}/${adj.constituencySlug}`;
              return (
                <a
                  key={adj.constituencySlug}
                  href={adjUrl}
                  onClick={(e) => { e.preventDefault(); navigateSPA(adjUrl); }}
                  style={{ display: 'block', padding: '12px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '8px', textDecoration: 'none', color: 'inherit' }}
                >
                  <div style={{ fontWeight: 700, fontSize: '13.5px', color: 'var(--text-primary)', marginBottom: '3px' }}>{adj.constituency}</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    <strong>{adj.party || 'IND'}</strong> • {adj.winner || 'Declared'}
                  </div>
                </a>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
