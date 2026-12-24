import React from 'react';
import PartyBadge from './PartyBadge';

const rowStyle = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'baseline',
  gap: '12px',
  padding: '6px 0',
  borderBottom: '1px solid #F1F5F9',
  fontFamily: 'var(--font-mono)',
  fontSize: '11px'
};

const fmtCompact = (n) => {
  const num = Number(n) || 0;
  if (num >= 1000000) return `${(num / 1000000).toFixed(2)}M`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}k`;
  return num.toLocaleString();
};

export default function ConstituencyInsightsPanel({ profile = null, liveData = null, onNavigate }) {
  // Mode A: Rich verified profile (e.g., Kalyan LS)
  if (profile) {
    const {
      electors,
      demographics,
      mpScorecard,
      affidavitComparison = [],
      civicFootprint
    } = profile;

    const malePct = electors?.total ? ((electors.male / electors.total) * 100).toFixed(1) : '0.0';
    const femalePct = electors?.total ? ((electors.female / electors.total) * 100).toFixed(1) : '0.0';
    const tgPct = electors?.total ? ((electors.thirdGender / electors.total) * 100).toFixed(2) : '0.00';

    const winnerAff = affidavitComparison[0] || null;
    const runnerAff = affidavitComparison[1] || null;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', marginBottom: '24px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '16px' }}>
          {electors && (
            <section
              className="gazette-card"
              style={{ padding: '20px 22px', borderTop: '3px solid #0F766E', backgroundColor: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '14px' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 800, color: '#0F766E', letterSpacing: '0.08em' }}>
                  ELECTORS &amp; VOTING
                </span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', color: '#64748B' }}>
                  {profile.reservation || 'General'} Seat · {profile.cycleYear}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px', paddingBottom: '12px', borderBottom: '1px solid #E2E8F0' }}>
                <div>
                  <div style={{ fontFamily: 'var(--font-serif)', fontSize: '23px', fontWeight: 900, color: '#0F172A', lineHeight: 1.1 }}>
                    {fmtCompact(electors.total)}
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#64748B', marginTop: '3px' }}>
                    {electors.total.toLocaleString()} electors
                  </div>
                </div>
                <div>
                  <div style={{ fontFamily: 'var(--font-serif)', fontSize: '23px', fontWeight: 900, color: '#0F766E', lineHeight: 1.1 }}>
                    {electors.turnoutPct}%
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#64748B', marginTop: '3px' }}>
                    {electors.votesPolled.toLocaleString()} polled
                  </div>
                </div>
                <div>
                  <div style={{ fontFamily: 'var(--font-serif)', fontSize: '23px', fontWeight: 900, color: '#0F172A', lineHeight: 1.1 }}>
                    {electors.pollingStations.toLocaleString()}
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#64748B', marginTop: '3px' }}>
                    polling booths
                  </div>
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#0F172A', marginBottom: '5px' }}>
                  <span>Male <strong>{malePct}%</strong> <span style={{ color: '#64748B' }}>({electors.male.toLocaleString()})</span></span>
                  <span>Female <strong>{femalePct}%</strong> <span style={{ color: '#64748B' }}>({electors.female.toLocaleString()})</span></span>
                </div>
                <div style={{ display: 'flex', height: '8px', width: '100%', overflow: 'hidden' }}>
                  <div style={{ width: `${malePct}%`, backgroundColor: '#0284C7' }} />
                  <div style={{ width: `${femalePct}%`, backgroundColor: '#E11D48' }} />
                  <div style={{ width: `${Math.max(0.6, Number(tgPct))}%`, backgroundColor: '#7C3AED' }} />
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#64748B', marginTop: '4px' }}>
                  Third gender: <strong style={{ color: '#0F172A' }}>{electors.thirdGender}</strong>
                </div>
              </div>

              <div>
                <div style={rowStyle}>
                  <span style={{ color: '#64748B' }}>Turnout (M / F)</span>
                  <strong style={{ color: '#0F172A' }}>{electors.maleTurnoutPct}% / {electors.femaleTurnoutPct}%</strong>
                </div>
                <div style={rowStyle}>
                  <span style={{ color: '#64748B' }}>NOTA votes</span>
                  <strong style={{ color: '#0F172A' }}>{electors.notaVotes.toLocaleString()} ({electors.notaPct}%)</strong>
                </div>
                <div style={rowStyle}>
                  <span style={{ color: '#64748B' }}>Deposit forfeited</span>
                  <strong style={{ color: '#DC2626' }}>{electors.depositForfeited} of {electors.contestingCandidates}</strong>
                </div>
                <div style={{ ...rowStyle, borderBottom: 'none' }}>
                  <span style={{ color: '#64748B' }}>Polling date</span>
                  <strong style={{ color: '#0F172A' }}>{electors.pollingDate}</strong>
                </div>
              </div>

              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#94A3B8', marginTop: 'auto' }}>
                Source: {electors.source} · {electors.totalNominations} nominations filed, {electors.contestingCandidates} contested
              </div>
            </section>
          )}

          {demographics && (
            <section
              className="gazette-card"
              style={{ padding: '20px 22px', borderTop: '3px solid #D97706', backgroundColor: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '14px' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 800, color: '#B45309', letterSpacing: '0.08em' }}>
                  DEMOGRAPHICS
                </span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', color: '#92400E' }}>
                  Census 2011 Estimates
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px', paddingBottom: '12px', borderBottom: '1px solid #E2E8F0' }}>
                <div>
                  <div style={{ fontFamily: 'var(--font-serif)', fontSize: '23px', fontWeight: 900, color: '#0F172A', lineHeight: 1.1 }}>
                    {demographics.urbanPct}%
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#64748B', marginTop: '3px' }}>
                    urban · {demographics.ruralPct}% rural
                  </div>
                </div>
                <div>
                  <div style={{ fontFamily: 'var(--font-serif)', fontSize: '23px', fontWeight: 900, color: '#0F172A', lineHeight: 1.1 }}>
                    918
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#64748B', marginTop: '3px' }}>
                    sex ratio ({demographics.sexRatio})
                  </div>
                </div>
                <div>
                  <div style={{ fontFamily: 'var(--font-serif)', fontSize: '23px', fontWeight: 900, color: '#0F172A', lineHeight: 1.1 }}>
                    ~75%
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#64748B', marginTop: '3px' }}>
                    KDMC core 91–93%
                  </div>
                </div>
              </div>

              {Array.isArray(demographics.religion) && demographics.religion.length > 0 && (
                <div>
                  <div style={{ display: 'flex', height: '8px', width: '100%', overflow: 'hidden', marginBottom: '8px' }}>
                    {demographics.religion.map(r => (
                      <div key={r.label} style={{ width: `${r.pct}%`, backgroundColor: r.color }} title={`${r.label}: ${r.display}`} />
                    ))}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '4px 16px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#0F172A' }}>
                    {demographics.religion.map(r => (
                      <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: '#334155' }}>
                          <i style={{ display: 'inline-block', width: 7, height: 7, backgroundColor: r.color, flexShrink: 0 }} />
                          {r.label}
                        </span>
                        <strong>{r.display}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div style={rowStyle}>
                  <span style={{ color: '#64748B' }}>SC / ST share</span>
                  <strong style={{ color: '#0F172A' }}>SC {demographics.scPct} · ST {demographics.stPct}</strong>
                </div>
                <div style={{ ...rowStyle, borderBottom: 'none' }}>
                  <span style={{ color: '#64748B' }}>Languages</span>
                  <strong style={{ color: '#0F172A', textAlign: 'right' }}>{demographics.languages.join(' · ')}</strong>
                </div>
              </div>

              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#94A3B8', marginTop: 'auto', lineHeight: 1.45 }}>
                Source: {demographics.source} · {demographics.note}
              </div>
            </section>
          )}
        </div>

        <section className="gazette-card" style={{ padding: '20px 22px', borderTop: '3px solid #0F172A', backgroundColor: '#FFFFFF' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }}>
            <div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 800, color: '#EA580C', letterSpacing: '0.08em' }}>
                REPRESENTATIVE INSIGHTS
              </div>
              <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 900, margin: '2px 0 0 0', color: '#0F172A' }}>
                MP Scorecard &amp; Civic Footprint
              </h2>
            </div>
            {mpScorecard?.leaderId && (
              <a
                href={`/directory/${mpScorecard.leaderId}`}
                onClick={(e) => { e.preventDefault(); onNavigate?.(`/directory/${mpScorecard.leaderId}`); }}
                className="btn-secondary"
                style={{ height: '30px', fontSize: '10px', padding: '0 11px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
              >
                OPEN MP DOSSIER →
              </a>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '24px', borderTop: '1px solid #E2E8F0', paddingTop: '16px', marginBottom: '18px' }}>
            {mpScorecard && (
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 800, color: '#0F766E', letterSpacing: '0.07em', marginBottom: '8px' }}>
                  PARLIAMENTARY SCORECARD · {mpScorecard.name.toUpperCase()}
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                  <thead>
                    <tr style={{ borderBottom: '1.5px solid #0F172A', fontSize: '9px', color: '#64748B', textAlign: 'right' }}>
                      <th style={{ padding: '6px 4px', textAlign: 'left' }}>TERM</th>
                      <th style={{ padding: '6px 4px' }}>ATTEND.</th>
                      <th style={{ padding: '6px 4px' }}>QUEST.</th>
                      <th style={{ padding: '6px 4px' }}>DEBATES</th>
                      <th style={{ padding: '6px 4px' }}>BILLS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mpScorecard.terms.map(t => (
                      <tr key={t.label} style={{ borderBottom: '1px solid #F1F5F9', textAlign: 'right' }}>
                        <td style={{ padding: '8px 4px', textAlign: 'left', fontWeight: 700, color: '#0F172A' }}>
                          {t.label.replace(' (2024–Present)', '').replace(' (2014–2019)', '')}
                        </td>
                        <td style={{ padding: '8px 4px', fontWeight: 800, color: '#0F766E' }}>{t.attendance}</td>
                        <td style={{ padding: '8px 4px', fontWeight: 700, color: '#0F172A' }}>{t.questions}</td>
                        <td style={{ padding: '8px 4px', fontWeight: 700, color: '#0F172A' }}>{t.debates}</td>
                        <td style={{ padding: '8px 4px', fontWeight: 700, color: '#0F172A' }}>{t.bills}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div style={{ fontFamily: 'var(--font-editorial)', fontSize: '12.5px', color: '#475569', marginTop: '8px', lineHeight: 1.45 }}>
                  <strong style={{ color: '#0F172A' }}>Focus:</strong> {mpScorecard.focusAreas.join(' · ')}
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#94A3B8', marginTop: '5px' }}>
                  {mpScorecard.profession} · Source: {mpScorecard.source}
                </div>
              </div>
            )}

            {winnerAff && runnerAff && (
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 800, color: '#EA580C', letterSpacing: '0.07em', marginBottom: '8px' }}>
                  CANDIDATE AFFIDAVITS (ECI / ADR)
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: 'var(--font-mono)', fontSize: '10.5px' }}>
                  <thead>
                    <tr style={{ borderBottom: '1.5px solid #0F172A', fontSize: '9px', color: '#64748B', textAlign: 'left' }}>
                      <th style={{ padding: '6px 4px' }}>FIELD</th>
                      <th style={{ padding: '6px 4px' }}><PartyBadge party={winnerAff.party} size={14} compact /></th>
                      <th style={{ padding: '6px 4px' }}><PartyBadge party={runnerAff.party} size={14} compact /></th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ['Age', winnerAff.age, runnerAff.age],
                      ['Assets', winnerAff.assets, runnerAff.assets],
                      ['Liabilities', winnerAff.liabilities, runnerAff.liabilities],
                      ['Cases', winnerAff.cases, runnerAff.cases],
                      ['Education', winnerAff.education, runnerAff.education]
                    ].map(([label, a, b]) => (
                      <tr key={label} style={{ borderBottom: '1px solid #F1F5F9' }}>
                        <td style={{ padding: '7px 4px', color: '#64748B' }}>{label}</td>
                        <td style={{ padding: '7px 4px', fontWeight: 700, color: '#0F172A' }}>{a}</td>
                        <td style={{ padding: '7px 4px', fontWeight: 700, color: '#0F172A' }}>{b}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {civicFootprint && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '20px', borderTop: '1px solid #E2E8F0', paddingTop: '14px' }}>
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 800, color: '#475569', letterSpacing: '0.07em', marginBottom: '6px' }}>
                  CIVIC BODIES COVERED
                </div>
                <ul style={{ margin: 0, paddingLeft: '16px', fontFamily: 'var(--font-editorial)', fontSize: '13.5px', color: '#1E293B', lineHeight: 1.7 }}>
                  {civicFootprint.bodies.map(b => <li key={b}>{b}</li>)}
                </ul>
              </div>
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 800, color: '#475569', letterSpacing: '0.07em', marginBottom: '6px' }}>
                  KEY INFRASTRUCTURE &amp; TRANSIT
                </div>
                <ul style={{ margin: 0, paddingLeft: '16px', fontFamily: 'var(--font-editorial)', fontSize: '13.5px', color: '#1E293B', lineHeight: 1.7 }}>
                  {civicFootprint.projects.map(p => <li key={p}>{p}</li>)}
                </ul>
              </div>
            </div>
          )}
        </section>
      </div>
    );
  }

  // Mode B: Dynamic official ECI / TCPD stats for ANY other constituency (LS or Vidhan Sabha)
  if (!liveData) return null;
  const insights = liveData.insights || {};
  const wm = liveData.winnerMeta || null;
  const hasElectors = Boolean(liveData.electors || liveData.turnout_percentage || liveData.total_votes);
  const hasCycle = Boolean(insights.prevYear || liveData.district || wm?.age || wm?.edu || wm?.terms);
  if (!hasElectors && !hasCycle) return null;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '16px', marginBottom: '24px' }}>
      {/* Electors & Voting Breakdown */}
      <section
        className="gazette-card"
        style={{ padding: '20px 22px', borderTop: '3px solid #0F766E', backgroundColor: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '12px' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 800, color: '#0F766E', letterSpacing: '0.08em' }}>
            ELECTORS &amp; VOTING
          </span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', color: '#64748B' }}>
            {(liveData.constituencyType || 'GEN').toUpperCase()} Seat · {liveData.year}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px', paddingBottom: '12px', borderBottom: '1px solid #E2E8F0' }}>
          <div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: '22px', fontWeight: 900, color: '#0F172A', lineHeight: 1.1 }}>
              {liveData.electors ? fmtCompact(liveData.electors) : (liveData.total_votes ? fmtCompact(liveData.total_votes) : '—')}
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#64748B', marginTop: '3px' }}>
              {liveData.electors ? `${liveData.electors.toLocaleString()} electors` : 'valid votes'}
            </div>
          </div>
          <div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: '22px', fontWeight: 900, color: '#0F766E', lineHeight: 1.1 }}>
              {liveData.turnout_percentage ? `${liveData.turnout_percentage}%` : '—'}
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#64748B', marginTop: '3px' }}>
              {insights.stateAvgTurnout ? `state avg ${insights.stateAvgTurnout}%` : 'turnout'}
            </div>
          </div>
          <div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: '22px', fontWeight: 900, color: '#0F172A', lineHeight: 1.1 }}>
              {liveData.nCand || liveData.candidates?.length || '—'}
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#64748B', marginTop: '3px' }}>
              contenders
            </div>
          </div>
        </div>

        <div>
          <div style={rowStyle}>
            <span style={{ color: '#64748B' }}>Total valid votes</span>
            <strong style={{ color: '#0F172A' }}>{liveData.total_votes ? liveData.total_votes.toLocaleString() : '—'}</strong>
          </div>
          {(liveData.notaVotes > 0 || insights.notaVotes > 0) && (
            <div style={rowStyle}>
              <span style={{ color: '#64748B' }}>NOTA votes</span>
              <strong style={{ color: insights.notaExceededMargin ? '#DC2626' : '#0F172A' }}>
                {(liveData.notaVotes || insights.notaVotes).toLocaleString()}
                {(liveData.notaPct ?? insights.notaPct) !== null && (liveData.notaPct ?? insights.notaPct) !== undefined
                  ? ` (${liveData.notaPct ?? insights.notaPct}%)` : ''}
              </strong>
            </div>
          )}
          {liveData.depositLost > 0 && (
            <div style={rowStyle}>
              <span style={{ color: '#64748B' }}>Deposit forfeited</span>
              <strong style={{ color: '#DC2626' }}>{liveData.depositLost} of {liveData.nCand || liveData.candidates?.length}</strong>
            </div>
          )}
          {insights.turnoutVsState !== null && insights.turnoutVsState !== undefined && (
            <div style={{ ...rowStyle, borderBottom: 'none' }}>
              <span style={{ color: '#64748B' }}>Turnout vs {liveData.state} avg</span>
              <strong style={{ color: insights.turnoutVsState >= 0 ? '#15803D' : '#B45309' }}>
                {insights.turnoutVsState >= 0 ? `+${insights.turnoutVsState}%` : `${insights.turnoutVsState}%`}
              </strong>
            </div>
          )}
        </div>

        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#94A3B8', marginTop: 'auto' }}>
          Source: ECI / TCPD statistical return archive ({liveData.year})
        </div>
      </section>

      {/* Seat Context & Winner Profile */}
      <section
        className="gazette-card"
        style={{ padding: '20px 22px', borderTop: '3px solid #D97706', backgroundColor: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '12px' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 800, color: '#B45309', letterSpacing: '0.08em' }}>
            SEAT CONTEXT &amp; WINNER PROFILE
          </span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', color: '#92400E' }}>
            {liveData.constituencyNo ? `Seat #${liveData.constituencyNo}` : liveData.state}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px', paddingBottom: '12px', borderBottom: '1px solid #E2E8F0' }}>
          <div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 900, color: insights.flipped ? '#DC2626' : '#0F766E', lineHeight: 1.15 }}>
              {insights.prevYear ? (insights.flipped ? 'FLIPPED' : 'RETAINED') : 'FIRST'}
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#64748B', marginTop: '3px' }}>
              {insights.prevYear ? `vs ${insights.prevYear} (${insights.prevParty})` : 'in archive'}
            </div>
          </div>
          <div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 900, color: '#0F172A', lineHeight: 1.15 }}>
              {insights.incumbencyStreak > 0 ? `${insights.incumbencyStreak}×` : '—'}
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#64748B', marginTop: '3px' }}>
              party streak
            </div>
          </div>
          <div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 900, color: insights.closeContest ? '#DC2626' : '#0F172A', lineHeight: 1.15 }}>
              {liveData.margin && liveData.total_votes
                ? `${((liveData.margin / liveData.total_votes) * 100).toFixed(1)}%`
                : '—'}
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#64748B', marginTop: '3px' }}>
              {insights.closeContest ? 'close race' : 'margin share'}
            </div>
          </div>
        </div>

        <div>
          {liveData.district && (
            <div style={rowStyle}>
              <span style={{ color: '#64748B' }}>District</span>
              <strong style={{ color: '#0F172A' }}>{liveData.district}</strong>
            </div>
          )}
          {wm?.sex && (
            <div style={rowStyle}>
              <span style={{ color: '#64748B' }}>Winner profile</span>
              <strong style={{ color: '#0F172A' }}>
                {wm.sex}{wm.age ? ` · Age ${wm.age}` : ''}{wm.terms ? ` · Term #${wm.terms}` : ''}
              </strong>
            </div>
          )}
          {wm?.edu && (
            <div style={rowStyle}>
              <span style={{ color: '#64748B' }}>Declared education</span>
              <strong style={{ color: '#0F172A', textAlign: 'right' }}>{wm.edu}</strong>
            </div>
          )}
          {insights.prevWinner && (
            <div style={{ ...rowStyle, borderBottom: 'none' }}>
              <span style={{ color: '#64748B' }}>Previous winner ({insights.prevYear})</span>
              <strong style={{ color: '#0F172A', textAlign: 'right' }}>
                {insights.prevWinner} ({insights.prevParty})
              </strong>
            </div>
          )}
        </div>

        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#94A3B8', marginTop: 'auto', lineHeight: 1.45 }}>
          {insights.notaExceededMargin
            ? 'NOTA votes exceeded the victory margin in this seat.'
            : `Cycle summary for ${liveData.constituency} (${liveData.state}).`}
        </div>
      </section>
    </div>
  );
}
