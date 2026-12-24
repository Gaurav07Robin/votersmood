import { Helmet } from 'react-helmet-async';
import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { db } from '../firebase';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { getVibrantPartyColor } from '../utils/party_utils';
import municipalData from '../data/municipal_elections_data.json';
import kalyanHistoryCycles from '../data/kalyan_history_cycles.json';
import kalyanConstituencyProfile from '../data/kalyan_constituency_profile.json';
import MiniIndiaLocator from '../components/MiniIndiaLocator';
import DelimitationSplitMapCard from '../components/DelimitationSplitMapCard';
import ConstituencyInsightsPanel from '../components/ConstituencyInsightsPanel';
import PartyBadge from '../components/PartyBadge';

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
  const carouselRef = React.useRef(null);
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

  // Keep Kalyan 2019 URL showing 2024 LS data seamlessly for SEO traffic continuity
  const isKalyanLs = (constituencySlug || '').toLowerCase() === 'kalyan' && isLS;
  const displayYear = isKalyanLs ? 2024 : year;
  const effectiveData = (isKalyanLs && Number(year) < 2024)
    ? {
        ...data,
        year: 2024,
        winner: 'Dr. Shrikant Eknath Shinde',
        party: 'SHS',
        votes: 589636,
        margin: 209144,
        total_votes: 1045736,
        turnout_percentage: 50.21,
        electors: 2082800,
        constituencyType: 'GEN',
        nCand: 28,
        depositLost: 26,
        notaVotes: 11686,
        notaPct: 1.12,
        candidates: [
          { position: 1, name: 'Dr. Shrikant Eknath Shinde', party: 'SHS', votes: 589636, percentage: 56.38 },
          { position: 2, name: 'Vaishali Darekar-Rane', party: 'SS(UBT)', votes: 380492, percentage: 36.39 },
          { position: 3, name: 'Mohd. Sahabuddin Shaikh Sulemani Thakur', party: 'VBA', votes: 18741, percentage: 1.79 },
          { position: 4, name: 'Prashant Ramesh Ingle', party: 'BSP', votes: 11341, percentage: 1.08 },
          { position: 5, name: 'Amit Upadhyay', party: 'RRPA', votes: 4205, percentage: 0.40 },
          { position: 6, name: 'Arun Bhaurao Niture', party: 'RKBP', votes: 2753, percentage: 0.26 }
        ]
      }
    : data;

  let candidatesList = Array.isArray(effectiveData.candidates) && effectiveData.candidates.length > 0 ? [...effectiveData.candidates] : [];
  if (candidatesList.length === 0 && (effectiveData.winner || effectiveData.party)) {
    const winnerVotes = parseInt(effectiveData.votes, 10) || 0;
    const marginVotes = parseInt(effectiveData.margin, 10) || 0;
    const inferredTotal = parseInt(effectiveData.total_votes || effectiveData.totalVotes, 10) || (winnerVotes > 0 ? winnerVotes + Math.max(0, winnerVotes - marginVotes) : 0);

    candidatesList.push({
      position: 1,
      name: effectiveData.winner || 'Declared Winner',
      party: effectiveData.party || 'IND',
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
    parseInt(effectiveData.total_votes || effectiveData.totalVotes, 10) ||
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
  const winnerAccent = getVibrantPartyColor(winner?.party || effectiveData.party || 'SHS');
  const isAssembly = data.electionType === 'ASSEMBLY' || !isLS;
  const electionLabel = isAssembly ? `State Assembly ${displayYear}` : `Lok Sabha ${displayYear}`;
  const resolvedStateSlug = data.stateSlug || stateSlug;
  const resolvedSeatSlug = data.constituencySlug || constituencySlug;
  const canonicalUrl = isAssembly
    ? `https://www.opinar.in/elections/state/${resolvedStateSlug}/${year}/${resolvedSeatSlug}`
    : `https://www.opinar.in/elections/lok-sabha/${year}/${resolvedStateSlug}/${resolvedSeatSlug}`;

  const rawTitle = isKalyanLs
    ? 'Kalyan Election Result 2026 (KDMC) & 2024 LS | Opinar'
    : `${data.constituency} Election Result ${displayYear}: ${winner ? winner.name + ' (' + winner.party + ')' : 'Winner'} | Opinar`;
  const seoTitle = rawTitle.length <= 64 ? rawTitle : `${data.constituency} Result ${displayYear} (${winner?.party || ''}) | Opinar`;
  const seoDescription = isKalyanLs
    ? 'KDMC 2026 final result (SHS 53, BJP 50, SS-UBT 11) and Kalyan Lok Sabha 2024 winner Dr. Shrikant Eknath Shinde (SHS, +209,144 margin). Electors, turnout & history.'
    : `${winner ? winner.name + ' (' + winner.party + ')' : 'Candidate'} won ${data.constituency} (${data.state}) in ${displayYear} by ${effectiveData.margin ? Number(effectiveData.margin).toLocaleString() : 'declared'} votes.`;

  const insights = data.insights || {};
  const rawHistory = Array.isArray(data.history) ? data.history : [];
  const history = rawHistory;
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
    ...(isKalyanLs ? [{
      "@type": "Question",
      "name": "Who won the KDMC 2026 municipal election in Kalyan-Dombivli?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "In the 2026 Kalyan-Dombivli Municipal Corporation (KDMC) election across 122 seats, SHS won 53 seats, BJP won 50, SS(UBT) 11, MNS 5, INC 2, and NCP(SP) 1. Harshali Chaudhari-Thavil (SHS) became Mayor."
      }
    }] : []),
    {
      "@type": "Question",
      "name": `Who won the ${data.constituency} election in ${displayYear}?`,
      "acceptedAnswer": {
        "@type": "Answer",
        "text": `${winner ? winner.name : 'The winning candidate'} (${winner ? winner.party : 'Independent'}) won ${data.constituency} (${data.state}) in ${displayYear} with ${winner?.votes ? winner.votes.toLocaleString() : 'declared'} votes${winner?.percentage ? ` (${winner.percentage}% vote share)` : ''}.`
      }
    },
    {
      "@type": "Question",
      "name": `What was the victory margin in ${data.constituency} in ${displayYear}?`,
      "acceptedAnswer": {
        "@type": "Answer",
        "text": `The victory margin in ${data.constituency} (${displayYear}) was ${effectiveData.margin ? Number(effectiveData.margin).toLocaleString() + ' votes' : 'declared by the Election Commission'}${runnerUp && runnerUp.name !== 'Runner-Up' ? ` against runner-up ${runnerUp.name} (${runnerUp.party})` : ''}.`
      }
    },
    {
      "@type": "Question",
      "name": `How many total votes were polled in ${data.constituency} in ${displayYear}?`,
      "acceptedAnswer": {
        "@type": "Answer",
        "text": `A total of ${computedTotalVotes ? computedTotalVotes.toLocaleString() : 'valid'} votes were cast${effectiveData.electors ? ` out of ${Number(effectiveData.electors).toLocaleString()} registered electors` : ''} across ${effectiveData.nCand || candidatesList.length} contesting candidates in ${data.constituency}${effectiveData.turnout_percentage ? ` (${effectiveData.turnout_percentage}% turnout)` : ''}.`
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
          { "@type": "ListItem", "position": 4, "name": `${data.constituency} (${displayYear})`, "item": canonicalUrl }
        ]
      },
      { "@type": "FAQPage", "mainEntity": faqEntities }
    ]
  };

  const totalSeatRatings = pulse?.totalRatings || 0;
  const satPct = totalSeatRatings > 0 ? Math.round(((pulse?.satisfied || 0) / totalSeatRatings) * 100) : 0;

  // Build universal Netflix-style historical carousel items (Kalyan keeps its custom delimitation split archive)
  const carouselCycles = isKalyanLs
    ? kalyanHistoryCycles
    : history
        .filter(h => Array.isArray(h.cands) && h.cands.length > 0)
        .map(h => ({
          year: Number(h.year),
          label: String(h.year),
          totalVotes: h.total_votes || 0,
          turnout: h.turnout_percentage,
          margin: h.margin,
          stateSlug: h.stateSlug || resolvedStateSlug,
          constituencySlug: h.constituencySlug || resolvedSeatSlug,
          cands: h.cands
        }));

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
          <a href={isAssembly ? `/elections/state/${resolvedStateSlug}` : `/elections/lok-sabha/${displayYear}`} onClick={(e) => { e.preventDefault(); onBack?.(); }} style={{ color: 'var(--ink-black)', textDecoration: 'none', fontWeight: 700 }}>
            {isAssembly ? `${data.state.toUpperCase()} ${displayYear}` : `LOK SABHA ${displayYear}`}
          </a>
          <span>/</span>
          <span style={{ color: 'var(--ink-black)', fontWeight: 700 }}>{data.constituency.toUpperCase()}</span>
        </nav>

        <button onClick={onBack} className="btn-secondary" style={{ height: '30px', fontSize: '10.5px', padding: '0 12px' }}>
          ← RETURN TO {displayYear} ROLLS
        </button>
      </div>

      {/* KALYAN-ONLY 2026 MUNICIPAL UPDATE (Preserved per user instruction — NOT duplicated to other constituencies) */}
      {isKalyanLs && (() => {
        const relatedMun = (municipalData || []).find(
          (m) =>
            Number(m.year) >= 2025 &&
            resolvedSeatSlug &&
            (m.name || '').toLowerCase().includes(resolvedSeatSlug.replace(/-/g, ' '))
        );
        if (!relatedMun) return null;
        const standings = relatedMun.partyStandings || [];
        const prevCycle = relatedMun.previousCycle || null;
        const comparisonParties = prevCycle
          ? Array.from(new Set([...standings.map(s => s.party), ...(prevCycle.partyStandings || []).map(s => s.party)]))
              .map(party => {
                const cur = standings.find(s => s.party === party)?.seats || 0;
                const prev = (prevCycle.partyStandings || []).find(s => s.party === party)?.seats || 0;
                return { party, cur, prev, diff: cur - prev };
              })
          : [];
        const maxSeats = Math.max(1, ...comparisonParties.flatMap(p => [p.cur, p.prev]));
        return (
          <section
            className="gazette-card"
            style={{
              padding: '20px 22px',
              marginBottom: '22px',
              borderTop: '4px solid #0F766E',
              backgroundColor: '#FFFFFF'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ backgroundColor: '#DC2626', color: '#FFFFFF', fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 800, padding: '2px 7px', letterSpacing: '0.08em' }}>
                  ● {relatedMun.status === 'RESULT' ? 'FINAL RESULT' : 'LIVE'}
                </span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 800, color: '#0F766E', letterSpacing: '0.08em' }}>
                  {relatedMun.year} CIVIC ELECTION • {relatedMun.lastElectionDate} • UNDER {data.constituency.toUpperCase()} LS
                </span>
              </div>
              <span className="badge badge-official">
                {relatedMun.rulingAlliance} • MAJORITY: {relatedMun.majoritySeats}/{relatedMun.totalSeats}
              </span>
            </div>

            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '22px', fontWeight: 900, margin: '0 0 6px 0', color: 'var(--ink-black)' }}>
              {relatedMun.name} ({relatedMun.year})
            </h2>
            <p style={{ fontFamily: 'var(--font-editorial)', fontSize: '14px', color: 'var(--ink-charcoal)', margin: '0 0 14px 0' }}>
              {relatedMun.summary}
            </p>

            {Array.isArray(relatedMun.keyLeaders) && relatedMun.keyLeaders.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '8px', marginBottom: '14px' }}>
                {relatedMun.keyLeaders.map(kl => {
                  const inner = (
                    <>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#64748B', letterSpacing: '0.06em' }}>{kl.role.toUpperCase()}</div>
                      <div style={{ fontFamily: 'var(--font-serif)', fontSize: '14px', fontWeight: 800, color: '#0F172A' }}>
                        {kl.name}{kl.leaderId ? ' →' : ''}
                      </div>
                      <div style={{ marginTop: '3px' }}>
                        <PartyBadge party={kl.party} size={14} compact />
                      </div>
                    </>
                  );
                  return kl.leaderId ? (
                    <a
                      key={kl.role}
                      href={`/directory/${kl.leaderId}`}
                      onClick={(e) => { e.preventDefault(); navigateSPA(`/directory/${kl.leaderId}`); }}
                      style={{ border: '1px solid #0F766E', backgroundColor: '#F0FDFA', padding: '8px 10px', textDecoration: 'none', color: 'inherit', display: 'block' }}
                    >
                      {inner}
                    </a>
                  ) : (
                    <div key={kl.role} style={{ border: '1px solid var(--rule-hairline)', backgroundColor: '#F8FAFC', padding: '8px 10px' }}>
                      {inner}
                    </div>
                  );
                })}
              </div>
            )}

            <div style={{ display: 'flex', height: '14px', width: '100%', overflow: 'hidden', border: '1px solid #0F172A', marginBottom: '14px' }}>
              {standings.map(ps => {
                const widthPct = relatedMun.totalSeats > 0 ? (ps.seats / relatedMun.totalSeats) * 100 : 0;
                return (
                  <div
                    key={ps.party}
                    title={`${ps.party}: ${ps.seats} seats (${widthPct.toFixed(1)}%)`}
                    style={{ width: `${widthPct}%`, backgroundColor: getVibrantPartyColor(ps.party) }}
                  />
                );
              })}
            </div>

            {(() => {
              const seats = [];
              standings.forEach(ps => {
                const color = getVibrantPartyColor(ps.party);
                for (let k = 0; k < ps.seats; k++) seats.push({ party: ps.party, color });
              });
              const rows = [
                { r: 58, count: 16 },
                { r: 72, count: 21 },
                { r: 86, count: 25 },
                { r: 100, count: 28 },
                { r: 114, count: 32 }
              ];
              const dots = [];
              let si = 0;
              rows.forEach(({ r, count }) => {
                for (let i = 0; i < count && si < seats.length; i++, si++) {
                  const angle = Math.PI - (i / Math.max(1, count - 1)) * Math.PI;
                  dots.push({
                    x: Number((150 + r * Math.cos(angle)).toFixed(1)),
                    y: Number((132 - r * Math.sin(angle)).toFixed(1)),
                    color: seats[si].color,
                    party: seats[si].party
                  });
                }
              });
              return (
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '24px', padding: '14px 12px', marginBottom: '16px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                  <svg viewBox="0 0 300 148" style={{ width: '100%', maxWidth: '340px', height: 'auto', display: 'block' }} aria-label="KDMC 2026 Seat Hemicycle">
                    {dots.map((d, idx) => (
                      <circle key={idx} cx={d.x} cy={d.y} r="4.6" fill={d.color}>
                        <title>{d.party}</title>
                      </circle>
                    ))}
                    <text x="150" y="114" textAnchor="middle" fontFamily="var(--font-serif)" fontSize="28" fontWeight="900" fill="#0F172A">
                      {relatedMun.totalSeats}
                    </text>
                    <text x="150" y="130" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9.5" fontWeight="700" fill="#475569" letterSpacing="1">
                      KDMC SEATS {relatedMun.year}
                    </text>
                  </svg>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', minWidth: '190px', fontFamily: 'var(--font-mono)', fontSize: '11.5px' }}>
                    {standings.map(ps => (
                      <div key={ps.party} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', borderBottom: '1px dashed #CBD5E1', paddingBottom: '3px' }}>
                        <PartyBadge party={ps.party} size={15} compact />
                        <strong style={{ color: '#0F172A' }}>{ps.seats}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            <div style={{ overflowX: 'auto', marginBottom: '18px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: 'var(--font-mono)', fontSize: '12px' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #0F172A', textAlign: 'left', fontSize: '10px', color: 'var(--ink-slate)', letterSpacing: '0.06em' }}>
                    <th style={{ padding: '7px 10px' }}>PARTY</th>
                    <th style={{ padding: '7px 10px' }}>2026 SEATS</th>
                    <th style={{ padding: '7px 10px' }}>HOUSE SHARE</th>
                    <th style={{ padding: '7px 10px' }}>VISUAL</th>
                  </tr>
                </thead>
                <tbody>
                  {standings.map(ps => {
                    const pct = relatedMun.totalSeats > 0 ? ((ps.seats / relatedMun.totalSeats) * 100).toFixed(1) : '0.0';
                    const barColor = getVibrantPartyColor(ps.party);
                    return (
                      <tr key={ps.party} style={{ borderBottom: '1px solid var(--rule-light)' }}>
                        <td style={{ padding: '8px 10px', fontWeight: 800, color: 'var(--ink-black)' }}>
                          <PartyBadge party={ps.party} size={18} />
                        </td>
                        <td style={{ padding: '8px 10px', fontWeight: 800, color: '#0F172A' }}>{ps.seats}</td>
                        <td style={{ padding: '8px 10px', color: 'var(--ink-slate)' }}>{pct}%</td>
                        <td style={{ padding: '8px 10px', width: '38%' }}>
                          <div style={{ height: '8px', width: '100%', backgroundColor: '#E2E8F0' }}>
                            <div style={{ height: '100%', width: `${pct}%`, backgroundColor: barColor }} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {comparisonParties.length > 0 && (
              <div style={{ borderTop: '1px solid var(--rule-hairline)', paddingTop: '14px', marginBottom: '18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 800, color: '#0F172A', letterSpacing: '0.06em' }}>
                    SEAT COMPARISON HISTOGRAM: KDMC {prevCycle.year} vs {relatedMun.year} (122 SEATS)
                  </div>
                  <div style={{ display: 'flex', gap: '12px', fontFamily: 'var(--font-mono)', fontSize: '10px' }}>
                    <span><i style={{ display: 'inline-block', width: 9, height: 9, backgroundColor: '#94A3B8', marginRight: 4 }} />{prevCycle.year}</span>
                    <span><i style={{ display: 'inline-block', width: 9, height: 9, backgroundColor: '#0F766E', marginRight: 4 }} />{relatedMun.year}</span>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: `repeat(${comparisonParties.length}, minmax(72px, 1fr))`, gap: '12px', alignItems: 'end', padding: '22px 14px 14px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', overflowX: 'auto' }}>
                  {comparisonParties.map(cp => {
                    const prevH = Math.round((cp.prev / maxSeats) * 165);
                    const curH = Math.round((cp.cur / maxSeats) * 165);
                    return (
                      <div key={cp.party} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
                        <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px', height: '188px' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, color: '#475569' }}>{cp.prev}</span>
                            <div style={{ width: '26px', height: `${Math.max(4, prevH)}px`, backgroundColor: '#94A3B8' }} />
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 800, color: '#0F766E' }}>{cp.cur}</span>
                            <div style={{ width: '26px', height: `${Math.max(4, curH)}px`, backgroundColor: '#0F766E' }} />
                          </div>
                        </div>
                        <PartyBadge party={cp.party} size={15} compact />
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, color: cp.diff > 0 ? '#15803D' : (cp.diff < 0 ? '#DC2626' : '#64748B') }}>
                          {cp.prev}→{cp.cur} ({cp.diff > 0 ? `+${cp.diff}` : cp.diff})
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {Array.isArray(relatedMun.wardHighlights) && relatedMun.wardHighlights.length > 0 && (
              <div style={{ borderTop: '1px solid var(--rule-hairline)', paddingTop: '14px', marginBottom: '14px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '8px' }}>
                  {relatedMun.wardHighlights.map((wh, i) => (
                    <div key={`${wh.ward}-${i}`} style={{ border: '1px solid #E2E8F0', backgroundColor: '#F8FAFC', padding: '8px 10px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', color: '#0F766E', fontWeight: 700 }}>{wh.ward}</span>
                        <PartyBadge party={wh.party} size={13} compact />
                      </div>
                      <div style={{ fontFamily: 'var(--font-serif)', fontSize: '13.5px', fontWeight: 800, color: '#0F172A', marginTop: '2px' }}>{wh.winner}</div>
                      <div style={{ fontFamily: 'var(--font-editorial)', fontSize: '12px', color: '#475569' }}>{wh.note}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-slate)' }}>
                TOTAL WARDS/SEATS: <strong style={{ color: '#0F172A' }}>{relatedMun.totalSeats}</strong> • DISTRICT: <strong style={{ color: '#0F172A' }}>{relatedMun.district}, {relatedMun.state}</strong>
              </span>
              <button
                type="button"
                onClick={() => navigateSPA('/elections/municipal')}
                className="btn-primary"
                style={{ height: '32px', fontSize: '10.5px', padding: '0 14px' }}
              >
                Open Full Municipal Corporations Page →
              </button>
            </div>
          </section>
        );
      })()}

      {/* UNIFIED CONSTITUENCY RETURN CARD (Kalyan Design Applied Across ALL LS & Vidhan Sabha Seats!) */}
      {(() => {
        const totalV = effectiveData.total_votes || computedTotalVotes || 0;
        const accountedPct = candidatesList.slice(0, 6).reduce((acc, c) => acc + (Number(c.percentage) || (totalV > 0 && c.votes ? (c.votes / totalV) * 100 : 0)), 0);
        const arcSegments = candidatesList.slice(0, 6).map(c => ({
          label: `${c.party}`,
          name: c.name,
          pct: Number(c.percentage) || (totalV > 0 && c.votes ? Number(((c.votes / totalV) * 100).toFixed(2)) : 0),
          votes: c.votes || 0,
          color: getVibrantPartyColor(c.party)
        }));
        if (totalV > 0 && accountedPct < 99.5) {
          arcSegments.push({
            label: 'Others',
            name: 'Other Candidates & NOTA',
            pct: Number((100 - accountedPct).toFixed(2)),
            votes: Math.max(0, totalV - candidatesList.reduce((acc, c) => acc + (c.votes || 0), 0)),
            color: '#94A3B8'
          });
        }
        const dotList = [];
        arcSegments.forEach(seg => {
          const n = Math.max(0, Math.round(seg.pct));
          for (let k = 0; k < n && dotList.length < 100; k++) dotList.push({ label: seg.label, color: seg.color });
        });
        while (dotList.length < 100) dotList.push({ label: 'Others', color: '#94A3B8' });
        const arcRows = [
          { r: 58, count: 14 },
          { r: 72, count: 18 },
          { r: 86, count: 21 },
          { r: 100, count: 23 },
          { r: 114, count: 24 }
        ];
        const arcDots = [];
        let di = 0;
        arcRows.forEach(({ r, count }) => {
          for (let i = 0; i < count && di < dotList.length; i++, di++) {
            const angle = Math.PI - (i / Math.max(1, count - 1)) * Math.PI;
            arcDots.push({
              x: Number((150 + r * Math.cos(angle)).toFixed(1)),
              y: Number((132 - r * Math.sin(angle)).toFixed(1)),
              color: dotList[di].color,
              label: dotList[di].label
            });
          }
        });
        const winnerLeaderId = isKalyanLs ? 'shrikant-eknath-shinde' : (matchedLeaders[0]?.id || null);

        return (
          <section
            className="gazette-card"
            style={{
              padding: '20px 22px',
              marginBottom: '18px',
              borderTop: `4px solid ${winnerAccent}`,
              backgroundColor: '#FFFFFF'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ backgroundColor: '#DC2626', color: '#FFFFFF', fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 800, padding: '2px 7px', letterSpacing: '0.08em' }}>
                  ● FINAL RESULT
                </span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 800, color: winnerAccent, letterSpacing: '0.08em' }}>
                  {electionLabel.toUpperCase()} • {data.state.toUpperCase()}
                  {effectiveData.constituencyType && effectiveData.constituencyType !== 'GEN' ? ` • (${effectiveData.constituencyType})` : ''}
                </span>
              </div>
              <span className="badge badge-official" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                {winner?.party || effectiveData.party} WON
                {effectiveData.margin ? ` • MARGIN: ${Number(effectiveData.margin).toLocaleString()}` : (effectiveData.uncontested ? ' • UNCONTESTED' : '')}
              </span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', marginBottom: '14px' }}>
              <div style={{ flex: '1 1 360px', minWidth: 0 }}>
                <h1 className="broadsheet-title" style={{ marginBottom: '6px', fontSize: '28px' }}>
                  {data.constituency} Election Return ({displayYear})
                </h1>
                <p style={{ fontFamily: 'var(--font-editorial)', fontSize: '14px', color: 'var(--ink-charcoal)', margin: 0, lineHeight: 1.55 }}>
                  {isKalyanLs
                    ? 'Dr. Shrikant Eknath Shinde (SHS) won the 2024 Lok Sabha election from KALYAN (Maharashtra) with 589,636 votes (56.38% vote share), defeating Vaishali Darekar-Rane (SS(UBT), 380,492 votes) by a margin of 209,144 votes.'
                    : (effectiveData.uncontested
                        ? `${winner?.name} (${winner?.party}) was elected uncontested from ${data.constituency} (${data.state}) in ${displayYear}.`
                        : insights.narrative)}
                </p>
              </div>

              <MiniIndiaLocator
                stateName={data.state}
                constituencyName={data.constituency}
                stateSlug={resolvedStateSlug}
                isAssembly={isAssembly}
                accentParty={winner?.party || effectiveData.party}
                onNavigate={navigateSPA}
              />
            </div>

            {/* KPI Strip */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '8px', marginBottom: '14px' }}>
              {winner && (() => {
                const inner = (
                  <>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#64748B', letterSpacing: '0.06em' }}>
                      WINNER ({isAssembly ? 'MLA' : 'MP'})
                    </div>
                    <div style={{ fontFamily: 'var(--font-serif)', fontSize: '14.5px', fontWeight: 800, color: '#0F172A', margin: '2px 0' }}>
                      {winner.name}{winnerLeaderId ? ' →' : ''}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <PartyBadge party={winner.party} size={15} compact labelStyle={{ color: winnerAccent }} />
                      {winner.votes > 0 && (
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 700, color: '#475569' }}>
                          · {winner.votes.toLocaleString()}
                        </span>
                      )}
                    </div>
                  </>
                );
                return winnerLeaderId ? (
                  <a
                    href={`/directory/${winnerLeaderId}`}
                    onClick={(e) => { e.preventDefault(); navigateSPA(`/directory/${winnerLeaderId}`); }}
                    style={{ border: `1px solid ${winnerAccent}`, backgroundColor: `${winnerAccent}10`, padding: '8px 10px', textDecoration: 'none', color: 'inherit', display: 'block' }}
                  >
                    {inner}
                  </a>
                ) : (
                  <div style={{ border: `1px solid ${winnerAccent}66`, backgroundColor: `${winnerAccent}0A`, padding: '8px 10px' }}>
                    {inner}
                  </div>
                );
              })()}
              {runnerUp && (
                <div style={{ border: '1px solid var(--rule-hairline)', backgroundColor: '#F8FAFC', padding: '8px 10px' }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#64748B', letterSpacing: '0.06em' }}>RUNNER-UP</div>
                  <div style={{ fontFamily: 'var(--font-serif)', fontSize: '14.5px', fontWeight: 800, color: '#0F172A', margin: '2px 0' }}>{runnerUp.name}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <PartyBadge party={runnerUp.party} size={15} compact labelStyle={{ color: getVibrantPartyColor(runnerUp.party) }} />
                    {runnerUp.votes > 0 && (
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 700, color: '#475569' }}>
                        · {runnerUp.votes.toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>
              )}
              <div style={{ border: '1px solid var(--rule-hairline)', backgroundColor: '#F8FAFC', padding: '8px 10px' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#64748B', letterSpacing: '0.06em' }}>VICTORY MARGIN</div>
                <div style={{ fontFamily: 'var(--font-serif)', fontSize: '18px', fontWeight: 900, color: '#0F172A' }}>
                  {effectiveData.uncontested
                    ? 'Uncontested'
                    : (typeof effectiveData.margin === 'number' ? effectiveData.margin.toLocaleString() : (effectiveData.margin || 'N/A'))}
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', color: '#64748B' }}>
                  {effectiveData.uncontested ? 'Elected unopposed' : 'VOTES'}
                </div>
              </div>
              <div style={{ border: '1px solid var(--rule-hairline)', backgroundColor: '#F8FAFC', padding: '8px 10px' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#64748B', letterSpacing: '0.06em' }}>TOTAL VALID VOTES</div>
                <div style={{ fontFamily: 'var(--font-serif)', fontSize: '18px', fontWeight: 900, color: '#0F172A' }}>
                  {totalV ? totalV.toLocaleString() : 'N/A'}
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', color: '#64748B' }}>
                  {effectiveData.turnout_percentage ? `TURNOUT: ${effectiveData.turnout_percentage}%` : `CYCLE ${displayYear}`}
                </div>
              </div>
            </div>

            {/* Stacked Vote Share Bar */}
            {!effectiveData.uncontested && arcSegments.length > 0 && (
              <>
                <div style={{ display: 'flex', height: '14px', width: '100%', overflow: 'hidden', border: '1px solid #0F172A', marginBottom: '14px' }}>
                  {arcSegments.map(seg => (
                    <div
                      key={seg.label}
                      title={`${seg.label}: ${seg.pct}%`}
                      style={{ width: `${seg.pct}%`, backgroundColor: seg.color }}
                    />
                  ))}
                </div>

                {/* Semicircular Vote-Share Dot Arc */}
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '24px', padding: '14px 12px', marginBottom: '16px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                  <svg viewBox="0 0 300 148" style={{ width: '100%', maxWidth: '340px', height: 'auto', display: 'block' }} aria-label={`${data.constituency} ${displayYear} Vote Share Arc`}>
                    {arcDots.map((d, idx) => (
                      <circle key={idx} cx={d.x} cy={d.y} r="4.6" fill={d.color}>
                        <title>{d.label}</title>
                      </circle>
                    ))}
                    <text x="150" y="114" textAnchor="middle" fontFamily="var(--font-serif)" fontSize="24" fontWeight="900" fill="#0F172A">
                      {winner?.percentage ? `${winner.percentage}%` : displayYear}
                    </text>
                    <text x="150" y="130" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9.5" fontWeight="700" fill="#475569" letterSpacing="1">
                      {winner?.party || effectiveData.party} VOTE SHARE
                    </text>
                  </svg>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '220px', fontFamily: 'var(--font-mono)', fontSize: '11.5px' }}>
                    {arcSegments.map(seg => (
                      <div key={seg.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', borderBottom: '1px dashed #CBD5E1', paddingBottom: '3px' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <i style={{ display: 'inline-block', width: 8, height: 8, backgroundColor: seg.color, flexShrink: 0 }} />
                          {seg.label === 'Others'
                            ? <span style={{ fontWeight: 700, color: '#475569', fontSize: '10.5px' }}>Others &amp; NOTA</span>
                            : <PartyBadge party={seg.label} size={15} compact />}
                        </span>
                        <strong style={{ color: '#0F172A' }}>{seg.pct}%</strong>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* Candidate-Wise Electoral Roll Table with Real Party Symbols */}
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: 'var(--font-mono)', fontSize: '12px' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #0F172A', textAlign: 'left', fontSize: '10px', color: 'var(--ink-slate)', letterSpacing: '0.06em' }}>
                    <th style={{ padding: '7px 10px' }}>STANDING</th>
                    <th style={{ padding: '7px 10px' }}>CANDIDATE</th>
                    <th style={{ padding: '7px 10px' }}>PARTY</th>
                    <th style={{ padding: '7px 10px', textAlign: 'right' }}>VOTES POLLED</th>
                    <th style={{ padding: '7px 10px', textAlign: 'right' }}>SHARE</th>
                    <th style={{ padding: '7px 10px' }}>VISUAL</th>
                  </tr>
                </thead>
                <tbody>
                  {candidatesList.map((c, idx) => {
                    const barColor = getVibrantPartyColor(c.party);
                    const share = c.percentage !== null && c.percentage !== undefined ? Number(c.percentage) : 0;
                    return (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--rule-light)' }}>
                        <td style={{ padding: '9px 10px', fontWeight: c.position === 1 ? 800 : 500, color: '#0F172A', whiteSpace: 'nowrap' }}>
                          {c.position === 1 ? 'I. ELECTED' : `#${c.position}`}
                        </td>
                        <td style={{ padding: '9px 10px', fontFamily: 'var(--font-serif)', fontSize: '14.5px', fontWeight: c.position === 1 ? 800 : 600, color: '#0F172A' }}>
                          {c.name}
                        </td>
                        <td style={{ padding: '9px 10px' }}>
                          <PartyBadge party={c.party} size={18} compact />
                        </td>
                        <td style={{ padding: '9px 10px', textAlign: 'right', fontWeight: 700 }}>
                          {c.votes ? c.votes.toLocaleString() : '—'}
                        </td>
                        <td style={{ padding: '9px 10px', textAlign: 'right', color: 'var(--ink-slate)', fontWeight: 700 }}>
                          {c.percentage !== null && c.percentage !== undefined ? `${c.percentage}%` : '—'}
                        </td>
                        <td style={{ padding: '9px 10px', width: '24%' }}>
                          <div style={{ height: '8px', width: '100%', backgroundColor: '#E2E8F0' }}>
                            <div style={{ height: '100%', width: `${Math.min(100, share)}%`, backgroundColor: barColor }} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Integrated MP/MLA Performance Poll Footer */}
            <div style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid #E2E8F0' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 700, color: '#64748B', letterSpacing: '0.07em' }}>
                    CITIZEN RATING • {data.constituency.toUpperCase()} {isAssembly ? 'MLA' : 'MP'}
                  </div>
                  <div style={{ fontFamily: 'var(--font-serif)', fontSize: '14.5px', fontWeight: 800, color: '#0F172A' }}>
                    How is {winner?.name || data.constituency} performing?
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '7px' }}>
                  {[
                    { key: 'satisfied', mark: '✓', label: 'Satisfied', count: pulse?.satisfied || 0, color: '#15803D', soft: '#ECFDF5', border: '#86EFAC' },
                    { key: 'neutral', mark: '•', label: 'Average', count: pulse?.neutral || 0, color: '#B45309', soft: '#FFFBEB', border: '#FCD34D' },
                    { key: 'dissatisfied', mark: '✕', label: 'Needs Change', count: pulse?.dissatisfied || 0, color: '#DC2626', soft: '#FEF2F2', border: '#FCA5A5' }
                  ].map(opt => {
                    const active = userVote.rating === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={savingPulse}
                        onClick={() => handleSeatPulse({ rating: opt.key })}
                        style={{
                          height: '32px',
                          padding: '0 11px',
                          fontFamily: 'var(--font-mono)',
                          fontSize: '10.5px',
                          fontWeight: 800,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          border: `1.5px solid ${active ? opt.color : opt.border}`,
                          backgroundColor: active ? opt.color : opt.soft,
                          color: active ? '#FFFFFF' : opt.color
                        }}
                      >
                        <span>{opt.mark} {opt.label}</span>
                        <span style={{ backgroundColor: active ? 'rgba(255,255,255,0.22)' : '#FFFFFF', padding: '1px 5px', fontSize: '10px', color: active ? '#FFFFFF' : '#0F172A' }}>
                          {opt.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
              {totalSeatRatings > 0 && (
                <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ flex: 1, height: '5px', backgroundColor: '#E2E8F0', display: 'flex', overflow: 'hidden' }}>
                    <div style={{ width: `${((pulse?.satisfied || 0) / totalSeatRatings) * 100}%`, backgroundColor: '#15803D' }} />
                    <div style={{ width: `${((pulse?.neutral || 0) / totalSeatRatings) * 100}%`, backgroundColor: '#D97706' }} />
                    <div style={{ width: `${((pulse?.dissatisfied || 0) / totalSeatRatings) * 100}%`, backgroundColor: '#DC2626' }} />
                  </div>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 700, color: '#475569', whiteSpace: 'nowrap' }}>
                    {satPct}% SATISFIED • {totalSeatRatings} VOTES
                  </span>
                </div>
              )}
            </div>
          </section>
        );
      })()}

      {/* Electors, Voting & Seat Context / Demographics (ALL Constituencies!) */}
      <ConstituencyInsightsPanel
        profile={isKalyanLs ? kalyanConstituencyProfile : null}
        liveData={effectiveData}
        onNavigate={navigateSPA}
      />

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
                style={{
                  padding: '14px 18px',
                  borderLeft: `4px solid ${getVibrantPartyColor(leader.party)}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  textDecoration: 'none',
                  color: 'inherit'
                }}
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
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '3px' }}>
                      <PartyBadge party={leader.party} size={14} compact />
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-slate)' }}>
                        · {leader.type === 'MP_LS' ? 'MP' : 'MLA'} Dossier
                      </span>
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

      {/* Universal Netflix-Style Historical Elections Carousel (ALL Constituencies!) */}
      {carouselCycles.length > 0 && (() => {
        const r = 38;
        const circ = 2 * Math.PI * r;
        const scrollByCard = (dir) => {
          if (!carouselRef.current) return;
          carouselRef.current.scrollBy({ left: dir * 324, behavior: 'smooth' });
        };
        const oldestYr = carouselCycles[carouselCycles.length - 1]?.year;
        const newestYr = carouselCycles[0]?.year;

        return (
          <section className="gazette-card" style={{ padding: '20px 22px', marginBottom: '28px', borderTop: '3px solid #0F172A' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
              <div>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, margin: 0 }}>
                  Historical Elections — {data.constituency} ({newestYr} → {oldestYr})
                </h2>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#64748B', marginTop: '2px' }}>
                  {carouselCycles.length} CYCLES • SWIPE OR USE ARROWS{isKalyanLs ? ' (PRE-2008: PARENT THANE PC)' : ''}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button type="button" onClick={() => scrollByCard(-1)} className="btn-secondary" style={{ width: '34px', height: '32px', padding: 0, fontSize: '15px', fontWeight: 800 }} title="Scroll Left">←</button>
                <button type="button" onClick={() => scrollByCard(1)} className="btn-secondary" style={{ width: '34px', height: '32px', padding: 0, fontSize: '15px', fontWeight: 800 }} title="Scroll Right">→</button>
              </div>
            </div>

            <div
              ref={carouselRef}
              style={{
                display: 'flex',
                gap: '16px',
                overflowX: 'auto',
                scrollSnapType: 'x mandatory',
                scrollBehavior: 'smooth',
                paddingBottom: '10px'
              }}
            >
              {carouselCycles.map((cyc, cycIdx) => {
                const isParentSeat = isKalyanLs && (String(cyc.label || '').includes('Thane PC') || cyc.year < 2009);
                const showDelimitationBreak = isKalyanLs && cycIdx > 0 && carouselCycles[cycIdx - 1].year >= 2009 && cyc.year < 2009;
                const usedPct = cyc.cands.reduce((s, c) => s + (Number(c.pct) || 0), 0);
                const segs = [...cyc.cands];
                if (usedPct < 99.5) {
                  segs.push({ name: 'Others', party: 'OTH', votes: Math.max(0, (cyc.totalVotes || 0) - cyc.cands.reduce((s, c) => s + (c.votes || 0), 0)), pct: Number((100 - usedPct).toFixed(2)) });
                }
                const leadColor = getVibrantPartyColor(cyc.cands[0]?.party);
                const isCurrent = String(cyc.year) === String(displayYear);
                const cycleUrl = !isKalyanLs
                  ? (isAssembly
                      ? `/elections/state/${cyc.stateSlug}/${cyc.year}/${cyc.constituencySlug}`
                      : `/elections/lok-sabha/${cyc.year}/${cyc.stateSlug}/${cyc.constituencySlug}`)
                  : null;
                let offset = 0;

                return (
                  <React.Fragment key={`${cyc.label || cyc.year}-${cycIdx}`}>
                    {showDelimitationBreak && (
                      <>
                        <DelimitationSplitMapCard mode="post" stateName="Maharashtra" seats={['Thane', 'Kalyan', 'Bhiwandi']} onNavigate={navigateSPA} />
                        <div
                          style={{
                            flex: '0 0 185px',
                            scrollSnapAlign: 'start',
                            border: '1.5px dashed #D97706',
                            backgroundColor: '#FFFBEB',
                            padding: '14px 12px',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            gap: '10px'
                          }}
                        >
                          <div>
                            <div style={{ display: 'inline-block', backgroundColor: '#D97706', color: '#FFFFFF', fontFamily: 'var(--font-mono)', fontSize: '9px', fontWeight: 800, padding: '3px 7px', letterSpacing: '0.07em', marginBottom: '10px' }}>
                              ✂ 2008 DELIMITATION
                            </div>
                            <div style={{ fontFamily: 'var(--font-serif)', fontSize: '15px', fontWeight: 900, color: '#78350F', lineHeight: 1.25, marginBottom: '8px' }}>
                              Boundary Split
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontFamily: 'var(--font-mono)', fontSize: '9.5px', color: '#78350F', marginBottom: '10px' }}>
                              <div style={{ backgroundColor: '#FEF3C7', border: '1px solid #F59E0B', padding: '4px 6px', fontWeight: 800, textAlign: 'center' }}>THANE PC (PRE-2008)</div>
                              <div style={{ textAlign: 'center', fontWeight: 900, color: '#B45309' }}>↓ SPLIT INTO ↓</div>
                              <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #0F766E', padding: '3px 6px', fontWeight: 800, color: '#0F766E', textAlign: 'center' }}>KALYAN PC (NEW)</div>
                              <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #FCD34D', padding: '3px 6px', textAlign: 'center' }}>Thane PC</div>
                              <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #FCD34D', padding: '3px 6px', textAlign: 'center' }}>Bhiwandi PC</div>
                            </div>
                            <p style={{ fontFamily: 'var(--font-editorial)', fontSize: '11.5px', color: '#78350F', lineHeight: 1.45, margin: 0 }}>
                              Pre-2009 cards show parent <strong>Thane PC</strong> — that is why total votes jump from 545k to 1.31M.
                            </p>
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <a href="/elections/lok-sabha/2024/maharashtra/thane" onClick={(e) => { e.preventDefault(); navigateSPA('/elections/lok-sabha/2024/maharashtra/thane'); }} style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', fontWeight: 700, color: '#92400E', backgroundColor: '#FFFFFF', border: '1px solid #F59E0B', padding: '4px 6px', textDecoration: 'none', textAlign: 'center' }}>Thane PC →</a>
                            <a href="/elections/lok-sabha/2024/maharashtra/bhiwandi" onClick={(e) => { e.preventDefault(); navigateSPA('/elections/lok-sabha/2024/maharashtra/bhiwandi'); }} style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', fontWeight: 700, color: '#92400E', backgroundColor: '#FFFFFF', border: '1px solid #F59E0B', padding: '4px 6px', textDecoration: 'none', textAlign: 'center' }}>Bhiwandi PC →</a>
                          </div>
                        </div>
                        <DelimitationSplitMapCard mode="pre" stateName="Maharashtra" seats={['Thane', 'Kalyan', 'Bhiwandi']} onNavigate={navigateSPA} />
                      </>
                    )}
                    <div
                      onClick={() => cycleUrl && !isCurrent && navigateSPA(cycleUrl)}
                      style={{
                        flex: '0 0 305px',
                        scrollSnapAlign: 'start',
                        border: isParentSeat ? '1px solid #F59E0B' : (isCurrent ? `1.5px solid ${leadColor}` : '1px solid #CBD5E1'),
                        borderTop: isParentSeat ? '3px dashed #D97706' : `3px solid ${leadColor}`,
                        backgroundColor: isParentSeat ? '#FFFDF7' : '#F8FAFC',
                        padding: '14px',
                        cursor: cycleUrl && !isCurrent ? 'pointer' : 'default'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', borderBottom: '1px solid #E2E8F0', paddingBottom: '6px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          <span style={{ fontFamily: 'var(--font-serif)', fontSize: '17px', fontWeight: 900, color: '#0F172A' }}>
                            {cyc.label || cyc.year}{isCurrent ? ' •' : ''}
                          </span>
                          {isParentSeat && (
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '8px', fontWeight: 800, color: '#B45309', letterSpacing: '0.06em' }}>
                              PARENT SEAT (PRE-DELIMITATION)
                            </span>
                          )}
                        </div>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 700, color: '#64748B' }}>
                          {Number(cyc.totalVotes || 0).toLocaleString()} VOTES
                        </span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '10px' }}>
                        <svg width="110" height="110" viewBox="0 0 110 110">
                          {segs.map((seg, idx) => {
                            const len = ((Number(seg.pct) || 0) / 100) * circ;
                            const dash = `${len} ${circ - len}`;
                            const curOff = -offset;
                            offset += len;
                            return (
                              <circle
                                key={`${cyc.year}-${idx}`}
                                cx="55"
                                cy="55"
                                r={r}
                                fill="none"
                                stroke={seg.party === 'OTH' ? '#CBD5E1' : getVibrantPartyColor(seg.party)}
                                strokeWidth="18"
                                strokeDasharray={dash}
                                strokeDashoffset={curOff}
                                transform="rotate(-90 55 55)"
                              >
                                <title>{seg.name} ({seg.party}): {seg.pct}%</title>
                              </circle>
                            );
                          })}
                          <text x="55" y="53" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="11" fontWeight="800" fill="#0F172A">
                            {cyc.cands[0]?.pct}%
                          </text>
                          <text x="55" y="65" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8" fontWeight="700" fill="#475569">
                            {cyc.cands[0]?.party}
                          </text>
                        </svg>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontFamily: 'var(--font-mono)', fontSize: '10px' }}>
                        {cyc.cands.map((c, idx) => (
                          <div key={`${cyc.year}-row-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', borderBottom: '1px dashed #E2E8F0', paddingBottom: '3px' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#0F172A', fontWeight: idx === 0 ? 800 : 500 }}>
                              <PartyBadge party={c.party} size={13} showLabel={false} />
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</span>
                            </span>
                            <span style={{ fontWeight: 700, color: '#0F172A', flexShrink: 0 }}>{c.pct}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          </section>
        );
      })()}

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
            Neighboring {data.state} Constituencies ({displayYear})
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
            {adjacentSeats.map(adj => {
              const adjUrl = isAssembly
                ? `/elections/state/${adj.stateSlug || resolvedStateSlug}/${adj.year}/${adj.constituencySlug}`
                : `/elections/lok-sabha/${adj.year}/${adj.stateSlug || resolvedStateSlug}/${adj.constituencySlug}`;
              const adjColor = getVibrantPartyColor(adj.party);
              return (
                <a
                  key={adj.constituencySlug}
                  href={adjUrl}
                  onClick={(e) => { e.preventDefault(); navigateSPA(adjUrl); }}
                  style={{
                    display: 'block',
                    padding: '12px 14px',
                    backgroundColor: '#FFFFFF',
                    border: '1px solid var(--rule-hairline)',
                    borderLeft: `4px solid ${adjColor}`,
                    textDecoration: 'none',
                    color: 'inherit'
                  }}
                >
                  <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 800, fontSize: '14.5px', color: 'var(--ink-black)', marginBottom: '4px' }}>{adj.constituency}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <PartyBadge party={adj.party || 'IND'} size={14} compact />
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-slate)' }}>
                      · {adj.winner || 'Declared'}
                    </span>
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
