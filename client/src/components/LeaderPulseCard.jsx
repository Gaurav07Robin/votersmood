import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

const ISSUE_OPTIONS = [
  { key: 'roads', label: 'Roads', hi: 'सड़कें', icon: '🛣️' },
  { key: 'water', label: 'Water', hi: 'पानी', icon: '💧' },
  { key: 'electricity', label: 'Electricity', hi: 'बिजली', icon: '⚡' },
  { key: 'healthSchools', label: 'Health & Schools', hi: 'अस्पताल/स्कूल', icon: '🏥' },
  { key: 'jobsSafety', label: 'Jobs & Safety', hi: 'रोजगार/सुरक्षा', icon: '💼' }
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
      setFeedbackToast(user ? 'Verified citizen voice recorded' : 'Citizen mood recorded');
      setTimeout(() => setFeedbackToast(''), 2500);
    } catch {
      setFeedbackToast('Could not sync right now. Please try again.');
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
        backgroundColor: '#FFFFFF',
        border: '1px solid var(--border-main)',
        borderRadius: 'var(--radius-card)',
        padding: '22px 24px',
        marginBottom: '24px',
        boxShadow: '0 4px 16px rgba(15, 23, 42, 0.04)'
      }}
    >
      {/* Header Row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span className="live-pulse-dot" />
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, color: '#0369A1', letterSpacing: '0.06em' }}>
              CITIZEN PERFORMANCE SCORECARD • जनमत सर्वे
            </span>
          </div>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
            How is {leader.name} performing? (काम कैसा रहा?)
          </h2>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {totalRatings > 0 && (
            <div style={{ backgroundColor: satPct >= 50 ? '#ECFDF5' : '#FEF3C7', color: satPct >= 50 ? '#047857' : '#92400E', border: `1px solid ${satPct >= 50 ? '#A7F3D0' : '#FDE68A'}`, borderRadius: '8px', padding: '6px 12px', textAlign: 'right' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '16px', fontWeight: 800, lineHeight: 1.1 }}>{satPct}%</div>
              <div style={{ fontSize: '10px', fontWeight: 600 }}>Satisfied ({totalRatings})</div>
            </div>
          )}
          {feedbackToast && (
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, color: '#059669', backgroundColor: '#ECFDF5', padding: '5px 10px', borderRadius: '99px' }}>
              ✓ {feedbackToast}
            </span>
          )}
        </div>
      </div>

      {/* 1. Three-Tap Bilingual Mood Meter */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px', marginBottom: '14px' }}>
        {[
          { key: 'satisfied', emoji: '👍', title: 'Satisfied', hi: 'संतुष्ट', count: pulse.satisfied || 0, pct: satPct, activeBg: '#ECFDF5', activeBorder: '#059669', activeText: '#065F46' },
          { key: 'neutral', emoji: '😐', title: 'Average', hi: 'ठीक-ठाक', count: pulse.neutral || 0, pct: neuPct, activeBg: '#FFFBEB', activeBorder: '#D97706', activeText: '#92400E' },
          { key: 'dissatisfied', emoji: '👎', title: 'Dissatisfied', hi: 'असंतुष्ट', count: pulse.dissatisfied || 0, pct: disPct, activeBg: '#FEF2F2', activeBorder: '#DC2626', activeText: '#991B1B' }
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
                borderRadius: '10px',
                border: isSelected ? `2px solid ${opt.activeBorder}` : '1px solid #E2E8F0',
                backgroundColor: isSelected ? opt.activeBg : '#F8FAFC',
                cursor: savingKey ? 'wait' : 'pointer',
                transition: 'all 150ms ease',
                textAlign: 'left'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span style={{ fontSize: '22px' }}>{opt.emoji}</span>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: isSelected ? opt.activeText : 'var(--text-primary)' }}>{opt.title}</div>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>{opt.hi}</div>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '14px', fontWeight: 800, color: isSelected ? opt.activeText : 'var(--text-primary)' }}>
                  {totalRatings > 0 ? `${opt.pct}%` : opt.count}
                </div>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{opt.count} votes</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Live Proportional Sentiment Bar */}
      {totalRatings > 0 && (
        <div style={{ width: '100%', height: '8px', borderRadius: '99px', overflow: 'hidden', display: 'flex', backgroundColor: '#E2E8F0', marginBottom: '20px' }}>
          {satPct > 0 && <div style={{ width: `${satPct}%`, backgroundColor: '#10B981', transition: 'width 300ms ease' }} />}
          {neuPct > 0 && <div style={{ width: `${neuPct}%`, backgroundColor: '#F59E0B', transition: 'width 300ms ease' }} />}
          {disPct > 0 && <div style={{ width: `${disPct}%`, backgroundColor: '#EF4444', transition: 'width 300ms ease' }} />}
        </div>
      )}

      {/* 2. Casual / Upcoming Standing Poll + 3. Local Civic Issue Priorities */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px', paddingTop: '14px', borderTop: '1px solid #F1F5F9' }}>
        {/* Casual Backing Poll */}
        <div style={{ backgroundColor: '#F8FAFC', borderRadius: '10px', padding: '14px' }}>
          <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
            🗳️ Would you back {leader.name} in the next election?
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: '10px' }}>
            क्या अगले चुनाव में इनका समर्थन करेंगे? ({totalBack} votes)
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {[
              { key: 'yes', label: 'Yes / हां', pct: yesPct, color: '#047857', bg: '#ECFDF5', border: '#10B981' },
              { key: 'undecided', label: 'Maybe / कह नहीं सकते', pct: undPct, color: '#92400E', bg: '#FFFBEB', border: '#F59E0B' },
              { key: 'no', label: 'No / नहीं', pct: noPct, color: '#991B1B', bg: '#FEF2F2', border: '#EF4444' }
            ].map(btn => {
              const active = userVote.backAgain === btn.key;
              return (
                <button
                  key={btn.key}
                  type="button"
                  disabled={Boolean(savingKey)}
                  onClick={() => submitPulseAction({ backAgain: btn.key }, `back-${btn.key}`)}
                  style={{
                    flex: '1 1 auto',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    border: active ? `2px solid ${btn.border}` : '1px solid #CBD5E1',
                    backgroundColor: active ? btn.bg : '#FFFFFF',
                    color: active ? btn.color : 'var(--text-primary)',
                    fontWeight: 700,
                    fontSize: '12px',
                    cursor: 'pointer'
                  }}
                >
                  {btn.label} {totalBack > 0 ? `(${btn.pct}%)` : ''}
                </button>
              );
            })}
          </div>
        </div>

        {/* 5 Civic Issue Priority Chips */}
        <div style={{ backgroundColor: '#F8FAFC', borderRadius: '10px', padding: '14px' }}>
          <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
            📌 Top Priority Issue in {leader.constituency || 'Constituency'}
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: '10px' }}>
            Tap issues that need urgent work (कोई भी मुद्दा चुनें)
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
            {ISSUE_OPTIONS.map(iss => {
              const active = (userVote.issues || []).includes(iss.key);
              const count = pulse.issues?.[iss.key] || 0;
              return (
                <button
                  key={iss.key}
                  type="button"
                  disabled={Boolean(savingKey)}
                  onClick={() => submitPulseAction({ issueKey: iss.key }, `issue-${iss.key}`)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: '99px',
                    border: active ? '1.5px solid #0284C7' : '1px solid #CBD5E1',
                    backgroundColor: active ? '#E0F2FE' : '#FFFFFF',
                    color: active ? '#0369A1' : 'var(--text-primary)',
                    fontSize: '11.5px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px'
                  }}
                >
                  <span>{iss.icon}</span>
                  <span>{iss.label}</span>
                  {count > 0 && (
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', backgroundColor: active ? '#BAE6FD' : '#F1F5F9', padding: '0 5px', borderRadius: '99px' }}>
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Safe Civic Disclaimer */}
      <div style={{ marginTop: '12px', fontSize: '11px', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
        <span>ℹ️ Opinar Citizen Sentiment Pulse — Informal civic performance feedback, not an official Election Commission poll.</span>
        {user && <span style={{ color: '#059669', fontWeight: 600 }}>✓ Signed in as Verified Citizen</span>}
      </div>
    </section>
  );
}
