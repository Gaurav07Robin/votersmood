import { Helmet } from 'react-helmet-async';
import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { db } from '../firebase';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';

const normAlpha = (text) => String(text || '')
  .replace(/\s*\((sc|st|gen|bl)\)\s*/gi, '')
  .replace(/&/g, 'and')
  .toLowerCase()
  .replace(/[^a-z0-9]/g, '');

export default function ConstituencyResult({ year, stateSlug, constituencySlug, isLS = true, docId = null, onBack }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function fetchResult() {
      setLoading(true);
      setData(null);
      let resolved = null;

      // 1. Primary lookup: Express API backed by complete GE + AE TCPD candidate archives (0 Firestore reads, full Top-8 candidates)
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

      // 2. Fallback to Firestore direct lookup (for 2024 LS / 2024-2026 Assembly seats or if backend offline)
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
        setLoading(false);
      }
    }

    fetchResult();
    return () => { active = false; };
  }, [year, stateSlug, constituencySlug, isLS, docId]);

  if (loading) {
    return <div className="container" style={{ padding: '40px 24px', color: 'var(--text-muted)' }}>Loading constituency results...</div>;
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

  // Synthesize safe fallback candidate rows if a Firestore record only stored winner/party/votes/margin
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

  // Fill percentage if missing while computedTotalVotes > 0
  candidatesList = candidatesList.map((c, idx) => {
    const v = parseInt(c.votes, 10) || 0;
    const pct = c.percentage !== undefined && c.percentage !== null
      ? c.percentage
      : (computedTotalVotes > 0 && v > 0 ? parseFloat(((v / computedTotalVotes) * 100).toFixed(2)) : null);
    return {
      ...c,
      position: c.position || idx + 1,
      votes: v,
      percentage: pct
    };
  });

  const winner = candidatesList[0];
  const runnerUp = candidatesList[1];
  const isAssembly = data.electionType === 'ASSEMBLY' || !isLS;
  const electionLabel = isAssembly ? `State Assembly ${year}` : `Lok Sabha ${year}`;
  const canonicalUrl = isAssembly
    ? `https://www.opinar.in/elections/state/${stateSlug}/${year}/${constituencySlug}`
    : `https://www.opinar.in/elections/lok-sabha/${year}/${stateSlug}/${constituencySlug}`;

  const seoTitle = `${data.constituency} Election Result ${year} (${data.state}): ${winner ? winner.name + ' (' + winner.party + ')' : 'Winner'}, Margin & Vote Share | Opinar`;
  const seoDescription = `${winner ? winner.name + ' (' + winner.party + ')' : 'Candidate'} won the ${data.constituency} (${data.state}) election in ${year} by ${data.margin ? data.margin.toLocaleString() : 'declared'} votes${runnerUp && runnerUp.name !== 'Runner-Up' ? ` against ${runnerUp.name} (${runnerUp.party})` : ''}. Complete candidate returns and vote breakdown on Opinar.`;

  const constituencyFaqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": `Who won the ${data.constituency} election in ${year}?`,
        "acceptedAnswer": {
          "@type": "Answer",
          "text": `${winner ? winner.name : 'The winning candidate'} representing ${winner ? winner.party : 'their party'} won ${data.constituency} in the ${year} election with ${winner?.votes ? winner.votes.toLocaleString() : 'declared'} votes${winner?.percentage ? ` (${winner.percentage}% vote share)` : ''}.`
        }
      },
      {
        "@type": "Question",
        "name": `What was the victory margin in ${data.constituency} in ${year}?`,
        "acceptedAnswer": {
          "@type": "Answer",
          "text": `The victory margin in ${data.constituency} was ${data.margin ? data.margin.toLocaleString() + ' votes' : 'declared by the returning officer'}${runnerUp && runnerUp.name !== 'Runner-Up' ? ` against runner-up ${runnerUp.name} (${runnerUp.party})` : ''}.`
        }
      },
      {
        "@type": "Question",
        "name": `How many total votes were polled in ${data.constituency} in ${year}?`,
        "acceptedAnswer": {
          "@type": "Answer",
          "text": `A total of ${computedTotalVotes ? computedTotalVotes.toLocaleString() : 'thousands of'} valid votes were cast across contesting candidates in ${data.constituency}.`
        }
      }
    ]
  };

  return (
    <div className="container" style={{ padding: '40px 24px', maxWidth: '1100px' }}>

      <Helmet>
        <title>{seoTitle}</title>
        <meta name="description" content={seoDescription} />
        <meta name="keywords" content={`${data.constituency} election result ${year}, who won ${data.constituency}, ${winner?.name || ''} margin, ${data.constituency} ${isAssembly ? 'mla' : 'mp'} election, ${data.state} election results, ${winner?.party || ''} vs ${runnerUp?.party || ''}`} />
        <link rel="canonical" href={canonicalUrl} />

        <meta property="og:title" content={seoTitle} />
        <meta property="og:description" content={seoDescription} />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:type" content="article" />

        <script type="application/ld+json">
          {JSON.stringify(constituencyFaqSchema)}
        </script>
      </Helmet>

      <button 
        onClick={onBack}
        style={{ background: 'transparent', border: 'none', color: 'var(--accent-primary)', cursor: 'pointer', marginBottom: '24px', fontSize: '16px', display: 'flex', alignItems: 'center', gap: '8px', padding: 0 }}
      >
        ← Back to {year} Results
      </button>

      <div style={{ marginBottom: '32px' }}>
        <div style={{ color: 'var(--text-muted)', fontSize: '14px', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '8px' }}>
          {electionLabel} • {data.state}
        </div>
        <h1 style={{ fontSize: '36px', margin: '0 0 16px 0', color: 'var(--text-primary)' }}>
          {data.constituency}
        </h1>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '24px', color: 'var(--text-muted)', fontSize: '16px' }}>
          <div>Total Votes: <strong style={{ color: 'var(--text-primary)' }}>{computedTotalVotes ? computedTotalVotes.toLocaleString() : 'N/A'}</strong></div>
          <div>Winning Margin: <strong style={{ color: 'var(--text-primary)' }}>{typeof data.margin === 'number' ? data.margin.toLocaleString() : (data.margin || 'N/A')}</strong></div>
          {data.turnout_percentage ? (
            <div>Turnout: <strong style={{ color: 'var(--text-primary)' }}>{data.turnout_percentage}%</strong></div>
          ) : null}
        </div>
      </div>

      <div className="card" style={{ padding: '0', borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--border-color)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead style={{ backgroundColor: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)' }}>
            <tr>
              <th style={{ padding: '16px 24px', color: 'var(--text-muted)', fontWeight: '600' }}>Position</th>
              <th style={{ padding: '16px 24px', color: 'var(--text-muted)', fontWeight: '600' }}>Candidate</th>
              <th style={{ padding: '16px 24px', color: 'var(--text-muted)', fontWeight: '600' }}>Party</th>
              <th style={{ padding: '16px 24px', color: 'var(--text-muted)', fontWeight: '600', textAlign: 'right' }}>Votes</th>
              <th style={{ padding: '16px 24px', color: 'var(--text-muted)', fontWeight: '600', textAlign: 'right' }}>Vote Share</th>
            </tr>
          </thead>
          <tbody>
            {candidatesList.map((c, idx) => (
              <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                <td style={{ padding: '16px 24px', color: c.position === 1 ? 'var(--accent-primary)' : 'var(--text-primary)', fontWeight: c.position === 1 ? 'bold' : 'normal' }}>
                  {c.position === 1 ? '🏆 1st (Winner)' : `${c.position}${c.position === 2 ? 'nd' : c.position === 3 ? 'rd' : 'th'}`}
                </td>
                <td style={{ padding: '16px 24px', color: 'var(--text-primary)', fontWeight: c.position === 1 ? 'bold' : 'normal' }}>
                  {c.name}
                </td>
                <td style={{ padding: '16px 24px', color: 'var(--text-muted)' }}>{c.party}</td>
                <td style={{ padding: '16px 24px', color: 'var(--text-primary)', textAlign: 'right' }}>
                  {c.votes ? c.votes.toLocaleString() : '—'}
                </td>
                <td style={{ padding: '16px 24px', color: 'var(--text-primary)', textAlign: 'right' }}>
                  {c.percentage !== null && c.percentage !== undefined ? (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px' }}>
                      <span>{c.percentage}%</span>
                      <div style={{ width: '60px', height: '6px', background: 'var(--bg-secondary)', borderRadius: '3px', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${Math.min(100, c.percentage)}%`, background: c.position === 1 ? 'var(--accent-primary)' : '#888' }} />
                      </div>
                    </div>
                  ) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
