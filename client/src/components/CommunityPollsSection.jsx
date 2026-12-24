import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from './Toast';
import CreateCommunityPollModal from './CreateCommunityPollModal';

export default function CommunityPollsSection({ openRegisterModal }) {
  const { user, isAdmin } = useAuth();
  const { showSuccess, showError } = useToast();
  const [polls, setPolls] = useState([]);
  const [votedMap, setVotedMap] = useState({});
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    fetchCommunityPolls();
  }, []);

  useEffect(() => {
    const savedLocal = localStorage.getItem('janmat_community_votes');
    if (savedLocal) {
      try {
        setVotedMap(JSON.parse(savedLocal));
      } catch {}
    }

    if (user) {
      api.getUserVotes().then(res => {
        if (res && res.userVotes) {
          const mapFromDb = {};
          Object.entries(res.userVotes).forEach(([key, val]) => {
            if (val.optionId) mapFromDb[key] = val.optionId;
          });
          setVotedMap(prev => {
            const merged = { ...prev, ...mapFromDb };
            localStorage.setItem('janmat_community_votes', JSON.stringify(merged));
            return merged;
          });
        }
      }).catch(() => {});
    }
  }, [user]);

  const fetchCommunityPolls = () => {
    api.getCommunityPolls().then(data => {
      const pollsList = Array.isArray(data) ? data : (data?.polls || []);
      setPolls(pollsList);
    }).catch(() => {});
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

  const handleVoteCommunity = async (pollId, optionId) => {
    if (votedMap[pollId]) {
      showError('You have already filed a ballot in this community survey.');
      return;
    }

    try {
      const res = await api.voteCommunityPoll(pollId, { optionId, voterToken: user ? undefined : getGuestToken() });
      const newVotedMap = { ...votedMap, [pollId]: optionId };
      setVotedMap(newVotedMap);
      localStorage.setItem('janmat_community_votes', JSON.stringify(newVotedMap));

      showSuccess('Community Survey Ballot Recorded.');

      if (res && res.poll) {
        setPolls(prev => (Array.isArray(prev) ? prev : []).map(p => p.id === pollId ? res.poll : p));
      } else {
        fetchCommunityPolls();
      }
    } catch (e) {
      const serverErr = e.response?.data?.error;
      if (serverErr) {
        setVotedMap(prev => ({ ...prev, [pollId]: true }));
        showError(serverErr);
      }
      fetchCommunityPolls();
    }
  };

  const handleFeature = async (pollId) => {
    try {
      await api.featureCommunityPoll(pollId);
      fetchCommunityPolls();
    } catch {}
  };

  const handleDelete = async (pollId) => {
    if (!window.confirm('Remove this community survey?')) return;
    try {
      await api.deleteCommunityPoll(pollId);
      fetchCommunityPolls();
    } catch {}
  };

  const safePolls = Array.isArray(polls) ? polls : [];

  return (
    <div style={{ marginTop: '32px' }}>
      <div className="broadsheet-section-header">
        <h2 className="broadsheet-section-title">Citizen Issue Referendums</h2>
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="btn-primary"
          style={{ height: '32px', fontSize: '11px' }}
        >
          + FILE ISSUE SURVEY
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px', marginBottom: '32px' }}>
        {safePolls.map(poll => {
          const pollOptions = Array.isArray(poll.options) ? poll.options : [];
          const totalVotes = pollOptions.reduce((a, b) => a + (b.votes || 0), 0);
          const userVotedOpt = votedMap[poll.id];

          return (
            <article
              key={poll.id}
              className={`gazette-card ${userVotedOpt ? 'animate-vote-success' : ''}`}
              style={{
                borderTop: poll.isFeatured ? '3px solid var(--ink-black)' : '1px solid var(--rule-hairline)',
                padding: '20px 22px'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-pewter)', textTransform: 'uppercase' }}>
                  FILED BY {poll.authorName?.replace(' (Verified Citizen)', '') || 'CITIZEN'}
                </span>
                {poll.isFeatured && (
                  <span className="badge badge-official">★ FEATURED</span>
                )}
              </div>

              <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '18.5px', fontWeight: 800, margin: '0 0 14px 0', color: 'var(--ink-black)', lineHeight: 1.3 }}>
                {poll.question}
              </h3>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' }}>
                {pollOptions.map(opt => {
                  const pct = totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
                  const isSelected = userVotedOpt === opt.id;

                  return (
                    <div
                      key={opt.id}
                      onClick={() => handleVoteCommunity(poll.id, opt.id)}
                      style={{
                        backgroundColor: isSelected ? 'var(--paper-tint)' : 'var(--paper-canvas)',
                        border: isSelected ? '2px solid var(--ink-black)' : '1px solid var(--rule-hairline)',
                        padding: '9px 12px',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '5px'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-editorial)', fontSize: '14px', color: 'var(--ink-black)', fontWeight: isSelected ? 700 : 500 }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          {isSelected && <strong>✓</strong>}
                          {opt.text}
                        </span>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700 }}>{pct}%</span>
                      </div>
                      <div style={{ height: '5px', backgroundColor: 'var(--paper-deep)' }}>
                        <div style={{ height: '100%', width: `${pct}%`, backgroundColor: isSelected ? 'var(--ink-black)' : 'var(--ink-slate)', transition: 'width 300ms ease' }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--rule-light)', paddingTop: '8px', fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-pewter)' }}>
                <span>{totalVotes} BALLOTS RECORDED</span>

                {isAdmin && (
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button type="button" onClick={() => handleFeature(poll.id)} className="btn-ghost" style={{ fontSize: '10px', padding: '2px 6px' }}>
                      {poll.isFeatured ? 'Unfeature' : 'Feature'}
                    </button>
                    <button type="button" onClick={() => handleDelete(poll.id)} className="btn-ghost" style={{ fontSize: '10px', padding: '2px 6px' }}>
                      Remove
                    </button>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <CreateCommunityPollModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onCreated={(newPoll) => setPolls(prev => [newPoll, ...(Array.isArray(prev) ? prev : [])])}
      />
    </div>
  );
}
