import React, { useState, useEffect, useRef } from 'react';
import { api } from '../api/client';
import SharePollModal from './SharePollModal';

export default function PollCard({ poll }) {
  const [hasVoted, setHasVoted] = useState(false);
  const [votedOption, setVotedOption] = useState(null);
  const [isResident, setIsResident] = useState(true);
  const [pollState, setPollState] = useState(poll);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isHighlighted, setIsHighlighted] = useState(false);

  const cardRef = useRef(null);

  const totalVotes = pollState.totalVotes || 1470;
  const isElectionPoll = pollState.type === 'election' || pollState.isElectionPoll || pollState.authorRole === 'admin';

  useEffect(() => {
    if (!pollState?.id) return;

    const urlParams = new URLSearchParams(window.location.search);
    const targetPollId = urlParams.get('poll');
    const hashId = window.location.hash.replace('#poll-', '');

    if (targetPollId === pollState.id || hashId === pollState.id) {
      setIsHighlighted(true);
      setTimeout(() => {
        if (cardRef.current) {
          cardRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 300);

      const timer = setTimeout(() => setIsHighlighted(false), 4000);
      return () => clearTimeout(timer);
    }
  }, [pollState?.id]);

  const handleVote = async (optId) => {
    if (hasVoted) return;
    try {
      setHasVoted(true);
      setVotedOption(optId);

      const updatedOptions = pollState.options.map(opt => {
        if (opt.id === optId) return { ...opt, votes: (opt.votes || 0) + 1 };
        return opt;
      });

      setPollState(prev => ({
        ...prev,
        options: updatedOptions,
        totalVotes: (prev.totalVotes || 0) + 1,
        residentVotes: isResident ? (prev.residentVotes || 0) + 1 : (prev.residentVotes || 0),
        nonResidentVotes: !isResident ? (prev.nonResidentVotes || 0) + 1 : (prev.nonResidentVotes || 0)
      }));

      await api.votePoll(pollState.id, { optionId: optId, isResident });
    } catch {}
  };

  return (
    <>
      <div
        id={`poll-${pollState.id}`}
        ref={cardRef}
        className="gazette-card"
        style={{
          marginBottom: '20px',
          borderLeft: isElectionPoll ? '4px solid var(--ink-black)' : '1px solid var(--rule-hairline)',
          outline: isHighlighted ? '2px solid var(--ink-black)' : 'none'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-slate)', textTransform: 'uppercase' }}>
              {pollState.authorName || 'Official Gazette Ballot'}
            </span>
            {pollState.authorRole === 'admin' && (
              <span className="badge badge-official">OFFICIAL</span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {isElectionPoll && (
              <span className="badge badge-published">OPEN BALLOT</span>
            )}
            <button
              type="button"
              onClick={() => setIsShareOpen(true)}
              className="btn-secondary"
              style={{ height: '26px', padding: '0 8px', fontSize: '10px' }}
            >
              SHARE
            </button>
          </div>
        </div>

        <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, color: 'var(--ink-black)', marginBottom: '14px', lineHeight: 1.3 }}>
          {pollState.question || pollState.title}
        </h3>

        {isElectionPoll && !hasVoted && (
          <div style={{ backgroundColor: 'var(--paper-tint)', border: '1px solid var(--rule-hairline)', padding: '12px 14px', marginBottom: '14px' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, color: 'var(--ink-black)', marginBottom: '6px' }}>
              § RESIDENCY DECLARATION
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontFamily: 'var(--font-mono)', fontSize: '11.5px', color: 'var(--ink-charcoal)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={isResident}
                onChange={(e) => setIsResident(e.target.checked)}
                style={{ width: '15px', height: '15px', accentColor: '#0A0A0A' }}
              />
              I am a registered voter in {pollState.constituency || 'this constituency'} ({pollState.state || 'MH'})
            </label>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' }}>
          {pollState.options && pollState.options.map((opt) => {
            const votes = opt.votes || 0;
            const percentage = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
            const isSelected = votedOption === opt.id;

            return (
              <div
                key={opt.id}
                onClick={() => handleVote(opt.id)}
                style={{
                  position: 'relative',
                  backgroundColor: 'var(--paper-canvas)',
                  border: isSelected ? '2px solid var(--ink-black)' : '1px solid var(--rule-hairline)',
                  overflow: 'hidden',
                  cursor: hasVoted ? 'default' : 'pointer'
                }}
              >
                {hasVoted && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      height: '100%',
                      width: `${percentage}%`,
                      backgroundColor: 'var(--paper-wash)',
                      zIndex: 1,
                      transition: 'width 400ms ease'
                    }}
                  />
                )}

                <div style={{ position: 'relative', zIndex: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '11px 14px', fontFamily: 'var(--font-editorial)', fontSize: '15px', color: 'var(--ink-black)', fontWeight: isSelected ? 700 : 500 }}>
                  <span>{isSelected ? `✓ ${opt.text}` : opt.text}</span>
                  {hasVoted && (
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', fontWeight: 700 }}>
                      {percentage}% ({votes})
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--rule-light)', paddingTop: '8px', fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-pewter)', flexWrap: 'wrap', gap: '8px' }}>
          <span>TOTAL VOTES: {totalVotes}</span>
          {isElectionPoll && (
            <span>
              CONSTITUENTS: <strong style={{ color: 'var(--ink-black)' }}>{pollState.residentVotes || 980}</strong>
            </span>
          )}
        </div>
      </div>

      <SharePollModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        poll={pollState}
      />
    </>
  );
}
