import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';

const QUESTION_CATEGORIES = [
  'Education',
  'Healthcare',
  'Employment',
  'Roads',
  'Infrastructure',
  'Electricity',
  'Water Supply',
  'Law & Order',
  'Corruption',
  'Agriculture',
  'Economy',
  'Environment',
  'Public Transport',
  'Women Safety',
  'Other'
];

const TARGET_SCOPES = [
  { value: 'mh2024', label: 'Maharashtra 2024 Assembly Elections', rawName: 'MH 2024 Election' },
  { value: 'delhi2025', label: 'Delhi 2025 Assembly Elections', rawName: 'Delhi 2025 Election' },
  { value: 'bihar2025', label: 'Bihar 2025 Assembly Elections', rawName: 'Bihar 2025 Election' },
  { value: 'wb2026', label: 'West Bengal 2026 Assembly Elections', rawName: 'WB 2026 Election' },
  { value: 'up2027', label: 'Uttar Pradesh 2027 Assembly Elections', rawName: 'UP 2027 Election' },
  { value: 'central', label: 'Central Government Administration', rawName: 'Central Govt' }
];

export default function PostComposer({ onPostCreated, openRegisterModal, presetLeader = null }) {
  const { user } = useAuth();
  const [content, setContent] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [isOpenQuestion, setIsOpenQuestion] = useState(Boolean(presetLeader));
  const [targetScopeId, setTargetScopeId] = useState(presetLeader?.id || TARGET_SCOPES[0].value);
  const [targetScopeName, setTargetScopeName] = useState(presetLeader ? `${presetLeader.name} (${presetLeader.constituency || presetLeader.state || 'Representative'})` : TARGET_SCOPES[0].rawName);
  const [questionCategory, setQuestionCategory] = useState('Water Supply');

  useEffect(() => {
    if (presetLeader?.id) {
      setIsOpenQuestion(true);
      setTargetScopeId(presetLeader.id);
      setTargetScopeName(`${presetLeader.name} (${presetLeader.constituency || presetLeader.state || 'Representative'})`);
    }
  }, [presetLeader?.id, presetLeader?.name, presetLeader?.constituency, presetLeader?.state]);

  const handleTextareaInput = (e) => {
    setContent(e.target.value.slice(0, 500));
    e.target.style.height = 'auto';
    e.target.style.height = Math.max(54, e.target.scrollHeight) + 'px';
  };

  const getGuestToken = () => {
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim() || content.length > 500) return;

    setIsSubmitting(true);
    try {
      const hashtagsMatch = content.trim().match(/#[\w]+/g);
      const extractedTag = hashtagsMatch ? hashtagsMatch[0].replace('#', '').toUpperCase() : 'GENERAL';

      const created = await api.createPost({
        content: content.trim(),
        isOpenQuestion,
        targetLeaderId: isOpenQuestion ? targetScopeId : null,
        targetLeaderName: isOpenQuestion ? targetScopeName : null,
        questionCategory: isOpenQuestion ? questionCategory : null,
        leaderTag: isOpenQuestion ? targetScopeName.toUpperCase() : 'GENERAL FEEDBACK',
        topicTag: extractedTag,
        voterToken: user ? undefined : getGuestToken()
      });

      setContent('');
      setIsOpenQuestion(Boolean(presetLeader));
      if (onPostCreated) onPostCreated(created);
    } catch (error) {
      console.error('Post creation error:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="gazette-card"
      style={{
        borderTop: '2px solid var(--ink-black)',
        padding: '16px 18px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        marginBottom: '20px'
      }}
    >
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 700, color: 'var(--ink-pewter)', letterSpacing: '0.1em' }}>
        § CORRESPONDENCE DESK — FILE A PUBLIC LETTER OR CONSTITUENCY INQUIRY
      </div>

      <textarea
        className="borderless-input"
        value={content}
        onChange={handleTextareaInput}
        placeholder={presetLeader ? `Address a public inquiry or constituency note to ${presetLeader.name} (max 500 characters)...` : 'Compose your public letter, civic observation, or open inquiry — no login required (max 500 characters)...'}
        disabled={isSubmitting}
        maxLength={500}
        rows={2}
        style={{
          width: '100%',
          fontFamily: 'var(--font-editorial)',
          fontSize: '15.5px',
          lineHeight: 1.55,
          color: 'var(--ink-black)',
          cursor: 'text',
          padding: '4px 0',
          minHeight: '48px'
        }}
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingTop: '4px' }}>
        <input
          type="checkbox"
          id="openQuestionCheck"
          checked={isOpenQuestion}
          onChange={(e) => setIsOpenQuestion(e.target.checked)}
          style={{ width: '15px', height: '15px', accentColor: '#0A0A0A', cursor: 'pointer' }}
        />
        <label htmlFor="openQuestionCheck" style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, color: 'var(--ink-black)', cursor: 'pointer', letterSpacing: '0.04em' }}>
          CLASSIFY AS FORMAL PUBLIC INQUIRY
        </label>
        {!user && (
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', color: '#64748B', marginLeft: 'auto' }}>
            POSTING ANONYMOUSLY
          </span>
        )}
      </div>

      {isOpenQuestion && (
        <div style={{ backgroundColor: 'var(--paper-tint)', border: '1px solid var(--rule-hairline)', padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700, color: 'var(--ink-black)' }}>
                ADDRESSED JURISDICTION
              </label>
              {presetLeader ? (
                <div style={{ fontFamily: 'var(--font-serif)', fontSize: '13.5px', fontWeight: 700, padding: '8px 10px', backgroundColor: 'var(--paper-sheet)', border: '1px solid var(--rule-hairline)' }}>
                  {targetScopeName}
                </div>
              ) : (
                <select
                  value={targetScopeId}
                  onChange={(e) => {
                    setTargetScopeId(e.target.value);
                    const found = TARGET_SCOPES.find(s => s.value === e.target.value);
                    if (found) setTargetScopeName(found.rawName);
                  }}
                >
                  {TARGET_SCOPES.map(scope => (
                    <option key={scope.value} value={scope.value}>{scope.label}</option>
                  ))}
                </select>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700, color: 'var(--ink-black)' }}>
                SUBJECT CLASSIFICATION
              </label>
              <select
                value={questionCategory}
                onChange={(e) => setQuestionCategory(e.target.value)}
              >
                {QUESTION_CATEGORIES.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '10px', borderTop: '1px solid var(--rule-light)' }}>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-pewter)' }}>
          {content.length}/500 CHARACTERS
        </span>

        <button
          type="submit"
          disabled={isSubmitting || !content.trim()}
          className="btn-primary"
        >
          {isSubmitting ? 'FILING...' : isOpenQuestion ? 'FILE PUBLIC INQUIRY →' : 'PUBLISH LETTER →'}
        </button>
      </div>
    </form>
  );
}
