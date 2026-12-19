import { Helmet } from 'react-helmet-async';
import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { db } from '../firebase';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { getPartyFlag, getPartySymbol } from '../utils/party_utils';

const ISSUE_OPTIONS = [
  { key: 'roads', label: 'Roads & Transit' },
  { key: 'water', label: 'Water Supply' },
  { key: 'electricity', label: 'Electricity' },
  { key: 'healthSchools', label: 'Health & Schools' },
  { key: 'jobsSafety', label: 'Employment & Order' }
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
      } catch {}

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
    return (
      <div className="container" style={{ padding: '48px 28px', fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--ink-pewter)', letterSpacing: '0.08em' }}>
        TYPESETTING CONSTITUENCY RETURN SHEET...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="container" style={{ padding: '48px 28px' }}>
        <button onClick={onBack} className="btn-secondary" style={{ marginBottom: '24px' }}>
          ← RETURN TO {year} ROLLS
        </button>
        <div className="gazette-card" style={{ fontFamily: 'var(--font-editorial)', fontStyle: 'italic' }}>
          Archival return sheet not found for {constituencySlug} ({year}).
        </div>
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
  const seoDescription = `${winner ? winner.name + ' (' + winner.party + ')' : 'Candidate'} won ${data.constituency} (${data.state}) in ${year} by ${data.margin ? data.margin.toLocaleString() : 'declared'} votes.`;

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
    }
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
      { "@type": "FAQPage", "mainEntity": faqEntities }
    ]
  };

  const totalSeatRatings = pulse?.totalRatings || 0;
  const satPct = totalSeatRatings > 0 ? Math.round(((pulse?.satisfied || 0) / totalSeatRatings) * 100) : 0;

  return (
    <div className="container page-main-container" style={{ padding: '28px 28px 56px', maxWidth: '1080px' }}>
      <Helmet>
        <title>{seoTitle}</title>
        <meta name="description" content={seoDescription} />
        <link rel="canonical" href={canonicalUrl} />
        <meta property="og:title" content={seoTitle} />
        <meta property="og:description" content={seoDescription} />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:type" content="article" />
        <script type="application/ld+json">{JSON.stringify(schemaGraph)}</script>
      </Helmet>

      {/* Top Folio Breadcrumbs */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px', paddingBottom: '10px', borderBottom: '1px solid var(--rule-hairline)' }}>
        <nav aria-label="Breadcrumb" style={{ display: 'flex', alignItems: 'center', gap: '8px', fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-pewter)', flexWrap: 'wrap' }}>
          <a href="/" onClick={(e) => { e.preventDefault(); navigateSPA('/'); }} style={{ color: 'var(--ink-black)', textDecoration: 'none', fontWeight: 700 }}>FRONT PAGE</a>
          <span>/</span>
          <a href={isAssembly ? `/elections/state/${resolvedStateSlug}` : `/elections/lok-sabha/${year}`} onClick={(e) => { e.preventDefault(); onBack?.(); }} style={{ color: 'var(--ink-black)', textDecoration: 'none', fontWeight: 700 }}>
            {isAssembly ? `${data.state.toUpperCase()} ${year}` : `LOK SABHA ${year}`}
          </a>
          <span>/</span>
          <span style={{ color: 'var(--ink-black)', fontWeight: 700 }}>{data.constituency.toUpperCase()}</span>
        </nav>

        <button onClick={onBack} className="btn-secondary" style={{ height: '30px', fontSize: '10.5px', padding: '0 12px' }}>
          ← RETURN TO {year} ROLLS
        </button>
      </div>

      {/* BROADSHEET CONSTITUENCY HEADER */}
      <header className="broadsheet-page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '8px' }}>
          <div className="broadsheet-kicker" style={{ marginBottom: 0 }}>
            OFFICIAL CONSTITUENCY RETURN • {electionLabel.toUpperCase()} • {data.state.toUpperCase()}
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {insights.flipped ? (
              <span className="badge badge-official">
                SEAT FLIPPED ({insights.prevParty} → {winner?.party})
              </span>
            ) : insights.incumbencyStreak >= 2 ? (
              <span className="badge badge-verified">
                {winner?.party} HELD ({insights.incumbencyStreak} CYCLES)
              </span>
            ) : null}
            {insights.notaExceededMargin && (
              <span className="badge badge-featured">
                NOTA ({insights.notaVotes?.toLocaleString()}) &gt; MARGIN
              </span>
            )}
            {insights.closeContest && (
              <span className="badge badge-featured">CLOSE CONTEST</span>
            )}
          </div>
        </div>

        <h1 className="broadsheet-title" style={{ marginBottom: '16px' }}>
          {data.constituency} Election Return ({year})
        </h1>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', padding: '14px 16px', backgroundColor: 'var(--paper-tint)', border: '1px solid var(--rule-hairline)', marginBottom: insights.narrative ? '16px' : 0 }}>
          <div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-pewter)', letterSpacing: '0.08em' }}>TOTAL VALID VOTES</div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800 }}>{computedTotalVotes ? computedTotalVotes.toLocaleString() : 'N/A'}</div>
          </div>
          <div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-pewter)', letterSpacing: '0.08em' }}>VICTORY MARGIN</div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800 }}>{typeof data.margin === 'number' ? data.margin.toLocaleString() : (data.margin || 'N/A')}</div>
          </div>
          {data.turnout_percentage ? (
            <div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-pewter)', letterSpacing: '0.08em' }}>ELECTORAL TURNOUT</div>
              <div style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800 }}>
                {data.turnout_percentage}%
                {insights.turnoutVsState !== null && insights.turnoutVsState !== undefined && (
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', marginLeft: '6px', color: 'var(--ink-slate)', fontWeight: 600 }}>
                    ({insights.turnoutVsState >= 0 ? `+${insights.turnoutVsState}%` : `${insights.turnoutVsState}%`} vs state)
                  </span>
                )}
              </div>
            </div>
          ) : null}
        </div>

        {insights.narrative && (
          <p style={{ margin: 0, padding: '12px 16px', backgroundColor: 'var(--paper-canvas)', borderLeft: '3px solid var(--ink-black)', fontFamily: 'var(--font-editorial)', fontSize: '15px', color: 'var(--ink-charcoal)', lineHeight: 1.65 }}>
            {insights.narrative}
          </p>
        )}
      </header>

      {/* Matched Representative Dossiers */}
      {matchedLeaders.length > 0 && (
        <section style={{ marginBottom: '24px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
            {matchedLeaders.map(leader => (
              <a
                key={leader.id}
                href={`/directory/${leader.id}`}
                onClick={(e) => { e.preventDefault(); navigateSPA(`/directory/${leader.id}`); }}
                className="gazette-card"
                style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', textDecoration: 'none', color: 'inherit' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                  {leader.profilePhoto ? (
                    <img src={leader.profilePhoto} alt={leader.name} style={{ width: '46px', height: '46px', border: '1px solid var(--ink-black)', objectFit: 'cover', flexShrink: 0 }} />
                  ) : (
                    <div style={{ width: '46px', height: '46px', backgroundColor: 'var(--ink-black)', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-serif)', fontWeight: 800, flexShrink: 0 }}>
                      {leader.name?.charAt(0)}
                    </div>
                  )}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 800, fontSize: '15.5px', color: 'var(--ink-black)' }}>{leader.name}</div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-slate)' }}>
                      {leader.party} • {leader.type === 'MP_LS' ? 'MP' : 'MLA'} Dossier
                    </div>
                  </div>
                </div>
                <span className="badge badge-official">
                  {leader.totalRatings > 0 ? `${leader.approvalPct}% →` : 'DOSSIER →'}
                </span>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* Interactive Constituency Citizen Mood Ballot */}
      <section className="gazette-card" style={{ padding: '22px 24px', marginBottom: '26px', borderTop: '2px solid var(--ink-black)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
          <div>
            <div className="broadsheet-kicker" style={{ marginBottom: '4px' }}>
              CONSTITUENCY SENTIMENT BALLOT • जनमत सर्वे
            </div>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, margin: 0 }}>
              Are residents satisfied with civic administration in {data.constituency}?
            </h2>
          </div>
          {totalSeatRatings > 0 && (
            <span className="badge badge-official">
              {satPct}% SATISFIED ({totalSeatRatings} BALLOTS)
            </span>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px', marginBottom: '16px' }}>
          {[
            { key: 'satisfied', mark: '✓', label: 'Satisfied (संतुष्ट)', count: pulse?.satisfied || 0 },
            { key: 'neutral', mark: '•', label: 'Average (ठीक-ठाक)', count: pulse?.neutral || 0 },
            { key: 'dissatisfied', mark: '✕', label: 'Needs Change (बदलाव)', count: pulse?.dissatisfied || 0 }
          ].map(opt => {
            const active = userVote.rating === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                disabled={savingPulse}
                onClick={() => handleSeatPulse({ rating: opt.key })}
                className={`broadsheet-tab ${active ? 'active' : ''}`}
                style={{ padding: '10px 14px', justifyContent: 'space-between', width: '100%' }}
              >
                <span>[{opt.mark}] {opt.label}</span>
                <span>{opt.count}</span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', paddingTop: '12px', borderTop: '1px solid var(--rule-light)' }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, color: 'var(--ink-slate)' }}>PRIMARY ISSUE:</span>
          {ISSUE_OPTIONS.map(iss => {
            const active = (userVote.issues || []).includes(iss.key);
            const cnt = pulse?.issues?.[iss.key] || 0;
            return (
              <button
                key={iss.key}
                type="button"
                disabled={savingPulse}
                onClick={() => handleSeatPulse({ issueKey: iss.key })}
                className={`broadsheet-tab ${active ? 'active' : ''}`}
                style={{ padding: '4px 10px', fontSize: '10.5px' }}
              >
                {iss.label}{cnt > 0 ? ` (${cnt})` : ''}
              </button>
            );
          })}
        </div>
      </section>

      {/* Candidate Returns Table */}
      <section className="gazette-card table-responsive" style={{ padding: 0, borderTop: '2px solid var(--ink-black)', marginBottom: '28px' }}>
        <div style={{ padding: '16px 22px', borderBottom: '1px solid var(--rule-hairline)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, margin: 0 }}>
            Candidate-Wise Electoral Roll ({year})
          </h2>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-pewter)' }}>
            {candidatesList.length} CONTENDERS RECORDED
          </span>
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead style={{ backgroundColor: 'var(--paper-tint)', borderBottom: '2px solid var(--ink-black)' }}>
            <tr style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--ink-black)' }}>
              <th style={{ padding: '12px 20px' }}>Standing</th>
              <th style={{ padding: '12px 20px' }}>Candidate</th>
              <th style={{ padding: '12px 20px' }}>Party</th>
              <th style={{ padding: '12px 20px', textAlign: 'right' }}>Votes Polled</th>
              <th style={{ padding: '12px 20px', textAlign: 'right' }}>Share</th>
            </tr>
          </thead>
          <tbody>
            {candidatesList.map((c, idx) => (
              <tr key={idx} style={{ borderBottom: '1px solid var(--rule-light)', backgroundColor: c.position === 1 ? 'var(--paper-canvas)' : 'transparent' }}>
                <td style={{ padding: '13px 20px', fontFamily: 'var(--font-mono)', fontWeight: c.position === 1 ? 700 : 500, fontSize: '12.5px' }}>
                  {c.position === 1 ? 'I. ELECTED' : `#${c.position}`}
                </td>
                <td style={{ padding: '13px 20px', fontFamily: 'var(--font-serif)', fontWeight: c.position === 1 ? 800 : 500, fontSize: '15px', color: 'var(--ink-black)' }}>
                  {c.name}
                </td>
                <td style={{ padding: '13px 20px', fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--ink-charcoal)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    {getPartyFlag(c.party) ? (
                      <img src={getPartyFlag(c.party)} alt="" loading="lazy" style={{ width: '15px', height: '15px', objectFit: 'contain', backgroundColor: '#FFFFFF', padding: '1px' }} />
                    ) : (
                      <span>{getPartySymbol(c.party)}</span>
                    )}
                    <span>{c.party}</span>
                  </span>
                </td>
                <td style={{ padding: '13px 20px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '13px' }}>
                  {c.votes ? c.votes.toLocaleString() : '—'}
                </td>
                <td style={{ padding: '13px 20px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '12.5px' }}>
                  {c.percentage !== null && c.percentage !== undefined ? (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px' }}>
                      <span>{c.percentage}%</span>
                      <div style={{ width: '60px', height: '6px', background: 'var(--paper-deep)', border: '1px solid var(--rule-hairline)' }}>
                        <div style={{ height: '100%', width: `${Math.min(100, c.percentage)}%`, background: c.position === 1 ? 'var(--ink-black)' : 'var(--ink-pewter)' }} />
                      </div>
                    </div>
                  ) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Historical Winners Table */}
      {history.length > 1 && (
        <section className="gazette-card table-responsive" style={{ padding: '22px 24px', marginBottom: '28px', borderTop: '2px solid var(--ink-black)' }}>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, margin: '0 0 6px 0' }}>
            Historical Cycle Winners — {data.constituency}
          </h2>
          <p style={{ fontFamily: 'var(--font-editorial)', fontStyle: 'italic', fontSize: '14px', color: 'var(--ink-slate)', margin: '0 0 16px 0' }}>
            Multi-decade constituency outcomes recorded across past general and assembly elections.
          </p>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13.5px' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--ink-black)', fontFamily: 'var(--font-mono)', fontSize: '10.5px', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                <th style={{ padding: '10px 12px' }}>Cycle</th>
                <th style={{ padding: '10px 12px' }}>Returned Winner</th>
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
                  <tr key={`${h.year}-${h.winner}`} style={{ borderBottom: '1px solid var(--rule-light)', backgroundColor: isCurrent ? 'var(--paper-tint)' : 'transparent' }}>
                    <td style={{ padding: '10px 12px', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                      <a href={cycleUrl} onClick={(e) => { e.preventDefault(); navigateSPA(cycleUrl); }} style={{ color: 'var(--ink-black)' }}>
                        {h.year}{isCurrent ? ' *' : ''}
                      </a>
                    </td>
                    <td style={{ padding: '10px 12px', fontFamily: 'var(--font-serif)', fontWeight: 700 }}>{h.winner || '—'}</td>
                    <td style={{ padding: '10px 12px', fontFamily: 'var(--font-mono)', fontSize: '12px' }}>{h.party || '—'}</td>
                    <td style={{ padding: '10px 12px', fontFamily: 'var(--font-editorial)', color: 'var(--ink-slate)' }}>
                      {h.runnerUp ? `${h.runnerUp} (${h.runnerUpParty})` : '—'}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                      {h.margin ? h.margin.toLocaleString() : '—'}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                      {h.turnout_percentage ? `${h.turnout_percentage}%` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {/* Reference FAQs */}
      <section className="gazette-card" style={{ padding: '22px 24px', marginBottom: '28px', borderTop: '2px solid var(--ink-black)' }}>
        <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, margin: '0 0 14px 0' }}>
          Archival Digest &amp; Frequently Asked Questions
        </h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {faqEntities.map((faq, idx) => (
            <div key={idx} style={{ backgroundColor: 'var(--paper-tint)', border: '1px solid var(--rule-hairline)', padding: '14px 16px' }}>
              <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '15.5px', fontWeight: 800, margin: '0 0 6px 0', color: 'var(--ink-black)' }}>
                {faq.name}
              </h3>
              <p style={{ fontFamily: 'var(--font-editorial)', fontSize: '14.5px', color: 'var(--ink-graphite)', margin: 0, lineHeight: 1.6 }}>
                {faq.acceptedAnswer.text}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Adjacent Seats */}
      {adjacentSeats.length > 0 && (
        <section className="gazette-card" style={{ padding: '22px 24px', borderTop: '2px solid var(--ink-black)' }}>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, margin: '0 0 14px 0' }}>
            Neighboring {data.state} Constituencies ({year})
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
                  style={{ display: 'block', padding: '12px 14px', backgroundColor: 'var(--paper-canvas)', border: '1px solid var(--rule-hairline)', textDecoration: 'none', color: 'inherit' }}
                >
                  <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 800, fontSize: '14.5px', color: 'var(--ink-black)', marginBottom: '3px' }}>{adj.constituency}</div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-slate)' }}>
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
