import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

const ISSUE_OPTIONS = [
  { key: 'roads', label: 'Roads', hi: 'सड़कें' },
  { key: 'water', label: 'Water', hi: 'पानी' },
  { key: 'electricity', label: 'Electricity', hi: 'बिजली' },
  { key: 'healthSchools', label: 'Health & Schools', hi: 'अस्पताल/स्कूल' },
  { key: 'jobsSafety', label: 'Employment & Safety', hi: 'रोजगार/सुरक्षा' }
];

const getOrCreateVoterToken = () => {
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

const readLocalLeaderVote = (leaderId) => {
  try {
    const raw = localStorage.getItem(`opinar_leader_pulse_${leaderId}`);
    return raw ? JSON.parse(raw) : { rating: null, backAgain: null, issues: [] };
  } catch {
    return { rating: null, backAgain: null, issues: [] };
  }
};

export default function LeaderPulseCard({ leader, onPulseUpdated }) {
  const { user } = useAuth();
  const leaderId = leader?.id;

  const [pulse, setPulse] = useState(leader?.pulse || {
    satisfied: 0, neutral: 0, dissatisfied: 0,
    backYes: 0, backNo: 0, backUndecided: 0,
    totalRatings: 0, totalBackingVotes: 0, approvalPct: 0,
    issues: { roads: 0, water: 0, electricity: 0, healthSchools: 0, jobsSafety: 0 }
  });
  const [userVote, setUserVote] = useState({ rating: null, backAgain: null, issues: [] });
  const [savingKey, setSavingKey] = useState(null);
  const [feedbackToast, setFeedbackToast] = useState('');

  useEffect(() => {
    if (leader?.pulse) setPulse(leader.pulse);
    if (leaderId) setUserVote(readLocalLeaderVote(leaderId));
  }, [leaderId, leader?.pulse]);

  if (!leaderId) return null;

  const submitPulseAction = async (payload, keyLabel) => {
    if (savingKey) return;
    setSavingKey(keyLabel);
    setFeedbackToast('');
    try {
      const voterToken = getOrCreateVoterToken();
      const res = await api.voteLeaderPulse(leaderId, { ...payload, voterToken });
      if (res?.pulse) {
        setPulse(res.pulse);
        onPulseUpdated?.(res.pulse);
      }
      if (res?.userVote) {
        setUserVote(res.userVote);
        try {
          localStorage.setItem(`opinar_leader_pulse_${leaderId}`, JSON.stringify(res.userVote));
        } catch {}
      }
      setFeedbackToast(user ? 'Verified citizen ballot recorded' : 'Public ballot recorded');
      setTimeout(() => setFeedbackToast(''), 2500);
    } catch {
      setFeedbackToast('Unable to record ballot right now.');
    } finally {
      setSavingKey(null);
    }
  };

  const totalRatings = pulse.totalRatings || 0;
  const satPct = totalRatings > 0 ? Math.round(((pulse.satisfied || 0) / totalRatings) * 100) : 0;
  const neuPct = totalRatings > 0 ? Math.round(((pulse.neutral || 0) / totalRatings) * 100) : 0;
  const disPct = totalRatings > 0 ? Math.max(0, 100 - satPct - neuPct) : 0;

  const totalBack = pulse.totalBackingVotes || 0;
  const yesPct = totalBack > 0 ? Math.round(((pulse.backYes || 0) / totalBack) * 100) : 0;
  const undPct = totalBack > 0 ? Math.round(((pulse.backUndecided || 0) / totalBack) * 100) : 0;
  const noPct = totalBack > 0 ? Math.max(0, 100 - yesPct - undPct) : 0;

  return (
    <section
      aria-label="Citizen Satisfaction Scorecard"
      style={{
        backgroundColor: 'var(--paper-canvas)',
        border: '1px solid var(--ink-black)',
        borderTop: '2px solid var(--ink-black)',
        padding: '22px 24px',
        marginBottom: '24px'
      }}
    >
      {/* Header Row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span className="live-pulse-dot" />
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700, color: 'var(--ink-slate)', letterSpacing: '0.1em' }}>
              CITIZEN PERFORMANCE SCORECARD • जनमत सर्वे
            </span>
          </div>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '21px', fontWeight: 800, margin: 0, color: 'var(--ink-black)' }}>
            Evaluate {leader.name}’s Constituency Performance (काम कैसा रहा?)
          </h2>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {totalRatings > 0 && (
            <div style={{ backgroundColor: 'var(--ink-black)', color: '#FFFFFF', padding: '6px 12px', textAlign: 'right' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '16px', fontWeight: 800, lineHeight: 1.1 }}>{satPct}%</div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', letterSpacing: '0.06em' }}>SATISFIED ({totalRatings})</div>
            </div>
          )}
          {feedbackToast && (
            <span className="badge badge-official">
              ✓ {feedbackToast}
            </span>
          )}
        </div>
      </div>

      {/* 1. Three-Option Monochrome Ballot */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px', marginBottom: '14px' }}>
        {[
          { key: 'satisfied', mark: 'I.', title: 'Satisfied', hi: 'संतुष्ट', count: pulse.satisfied || 0, pct: satPct },
          { key: 'neutral', mark: 'II.', title: 'Average', hi: 'ठीक-ठाक', count: pulse.neutral || 0, pct: neuPct },
          { key: 'dissatisfied', mark: 'III.', title: 'Dissatisfied', hi: 'असंतुष्ट', count: pulse.dissatisfied || 0, pct: disPct }
        ].map((opt) => {
          const isSelected = userVote.rating === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              disabled={Boolean(savingKey)}
              onClick={() => submitPulseAction({ rating: opt.key }, `rating-${opt.key}`)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 14px',
                border: isSelected ? '2px solid var(--ink-black)' : '1px solid var(--rule-hairline)',
                backgroundColor: isSelected ? 'var(--ink-black)' : 'var(--paper-sheet)',
                color: isSelected ? '#FFFFFF' : 'var(--ink-black)',
                cursor: savingKey ? 'wait' : 'pointer',
                textAlign: 'left'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
                <span style={{ fontFamily: 'var(--font-serif)', fontWeight: 800, fontSize: '14px' }}>{opt.mark}</span>
                <div>
                  <div style={{ fontFamily: 'var(--font-serif)', fontSize: '15px', fontWeight: 800 }}>{opt.title}</div>
                  <div style={{ fontFamily: 'var(--font-sans)', fontSize: '11px', opacity: 0.75 }}>{opt.hi}</div>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '14px', fontWeight: 700 }}>
                  {totalRatings > 0 ? `${opt.pct}%` : opt.count}
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', opacity: 0.75 }}>{opt.count} votes</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Monochrome Shaded Sentiment Bar */}
      {totalRatings > 0 && (
        <div style={{ width: '100%', height: '8px', overflow: 'hidden', display: 'flex', backgroundColor: 'var(--paper-deep)', border: '1px solid var(--ink-black)', marginBottom: '20px' }}>
          {satPct > 0 && <div style={{ width: `${satPct}%`, backgroundColor: '#0A0A0A', transition: 'width 300ms ease' }} title={`Satisfied: ${satPct}%`} />}
          {neuPct > 0 && <div style={{ width: `${neuPct}%`, backgroundColor: '#73736E', transition: 'width 300ms ease' }} title={`Average: ${neuPct}%`} />}
          {disPct > 0 && <div style={{ width: `${disPct}%`, backgroundColor: '#C8C8C2', transition: 'width 300ms ease' }} title={`Dissatisfied: ${disPct}%`} />}
        </div>
      )}

      {/* 2. Next Election Backing + 3. Priority Issues */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px', paddingTop: '14px', borderTop: '1px solid var(--rule-hairline)' }}>
        <div style={{ backgroundColor: 'var(--paper-sheet)', border: '1px solid var(--rule-hairline)', padding: '14px' }}>
          <div style={{ fontFamily: 'var(--font-serif)', fontSize: '14.5px', fontWeight: 800, color: 'var(--ink-black)', marginBottom: '3px' }}>
            Would you endorse {leader.name} in the next election?
          </div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-pewter)', marginBottom: '10px' }}>
            क्या अगले चुनाव में इनका समर्थन करेंगे? ({totalBack} BALLOTS)
          </div>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {[
              { key: 'yes', label: 'Yes / हां', pct: yesPct },
              { key: 'undecided', label: 'Undecided', pct: undPct },
              { key: 'no', label: 'No / नहीं', pct: noPct }
            ].map(btn => {
              const active = userVote.backAgain === btn.key;
              return (
                <button
                  key={btn.key}
                  type="button"
                  disabled={Boolean(savingKey)}
                  onClick={() => submitPulseAction({ backAgain: btn.key }, `back-${btn.key}`)}
                  className={`broadsheet-tab ${active ? 'active' : ''}`}
                  style={{ flex: '1 1 auto', justifyContent: 'center', padding: '7px 8px', fontSize: '10.5px' }}
                >
                  {btn.label} {totalBack > 0 ? `(${btn.pct}%)` : ''}
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ backgroundColor: 'var(--paper-sheet)', border: '1px solid var(--rule-hairline)', padding: '14px' }}>
          <div style={{ fontFamily: 'var(--font-serif)', fontSize: '14.5px', fontWeight: 800, color: 'var(--ink-black)', marginBottom: '3px' }}>
            Urgent Civic Priority in {leader.constituency || 'Constituency'}
          </div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-pewter)', marginBottom: '10px' }}>
            SELECT PRIORITY SUBJECTS (कोई भी मुद्दा चुनें)
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {ISSUE_OPTIONS.map(iss => {
              const active = (userVote.issues || []).includes(iss.key);
              const count = pulse.issues?.[iss.key] || 0;
              return (
                <button
                  key={iss.key}
                  type="button"
                  disabled={Boolean(savingKey)}
                  onClick={() => submitPulseAction({ issueKey: iss.key }, `issue-${iss.key}`)}
                  className={`broadsheet-tab ${active ? 'active' : ''}`}
                  style={{ padding: '5px 10px', fontSize: '10.5px' }}
                >
                  <span>{iss.label}</span>
                  {count > 0 && <span>({count})</span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div style={{ marginTop: '12px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-pewter)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
        <span>§ OPINAR CITIZEN SENTIMENT LEDGER — PUBLIC FEEDBACK REGISTER (NON-ECI BALLOT)</span>
        {user && <span style={{ color: 'var(--ink-black)', fontWeight: 700 }}>✓ VERIFIED CITIZEN SESSION</span>}
      </div>
    </section>
  );
}
