import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import ConfirmModal from '../components/ConfirmModal';
import RepresentativeFormModal from '../components/RepresentativeFormModal';
import { api } from '../api/client';
import { STATES, PARTIES } from '../../../server/data/states';

export default function Admin() {
  const { isAdmin } = useAuth();
  const { showSuccess, showError } = useToast();
  const [adminTab, setAdminTab] = useState('leaders');

  const [confirmConfig, setConfirmConfig] = useState({ isOpen: false, title: '', message: '', onConfirm: () => {} });
  const [isRepModalOpen, setIsRepModalOpen] = useState(false);
  const [editingRepresentative, setEditingRepresentative] = useState(null);

  const [electionCategory, setElectionCategory] = useState('state');
  const [electionTitle, setElectionTitle] = useState('');
  const [electionDesc, setElectionDesc] = useState('');
  const [electionState, setElectionState] = useState('MH');
  const [electionConstituency, setElectionConstituency] = useState('Mumbai South');
  const [candidatesList, setCandidatesList] = useState([
    { name: '', party: 'BJP', color: '#0A0A0A' },
    { name: '', party: 'INC', color: '#52524E' }
  ]);
  const [pollType, setPollType] = useState('election');
  const [hasNota, setHasNota] = useState(true);
  const [officialElections, setOfficialElections] = useState([]);

  const [leaders, setLeaders] = useState([]);
  const [leaderSearch, setLeaderSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [posts, setPosts] = useState([]);

  useEffect(() => {
    if (isAdmin) {
      fetchOfficialElections();
      fetchLeaders();
      fetchPosts();
    }
  }, [isAdmin, leaderSearch, stateFilter, typeFilter]);

  const fetchOfficialElections = () => {
    api.getOfficialElections().then(setOfficialElections).catch(() => {});
  };

  const fetchLeaders = () => {
    api.getLeaders({ search: leaderSearch, state: stateFilter, type: typeFilter }).then(res => {
      const list = Array.isArray(res) ? res : (res.leaders || []);
      setLeaders(list);
    }).catch(() => {});
  };

  const fetchPosts = () => {
    api.getPosts().then(setPosts).catch(() => {});
  };

  const handleOpenAddRepModal = () => {
    setEditingRepresentative(null);
    setIsRepModalOpen(true);
  };

  const handleOpenEditRepModal = (rep) => {
    setEditingRepresentative(rep);
    setIsRepModalOpen(true);
  };

  const handleSaveRepresentative = async (payload) => {
    try {
      if (editingRepresentative) {
        await api.updateLeader(editingRepresentative.id, payload);
        showSuccess('Representative Dossier Updated.');
      } else {
        await api.createLeader(payload);
        showSuccess('New Elected Representative Indexed.');
      }
      setIsRepModalOpen(false);
      setEditingRepresentative(null);
      fetchLeaders();
    } catch (err) {
      showError(err.response?.data?.error || 'Failed to save representative record.');
    }
  };

  const handleDeleteLeaderClick = (id) => {
    setConfirmConfig({
      isOpen: true,
      title: 'Remove Representative Dossier',
      message: 'Confirm removal of this representative from the official constituency register?',
      onConfirm: async () => {
        try {
          await api.deleteLeader(id);
          showSuccess('Representative Dossier Removed.');
          fetchLeaders();
        } catch {
          showError('Delete leader error');
        } finally {
          setConfirmConfig({ isOpen: false, title: '', message: '', onConfirm: () => {} });
        }
      }
    });
  };

  const handleAddCandidateRow = () => {
    if (candidatesList.length < 8) {
      setCandidatesList([...candidatesList, { name: '', party: 'BJP', color: '#3A3A38' }]);
    }
  };

  const handleCandidateChange = (idx, field, val) => {
    const updated = [...candidatesList];
    updated[idx][field] = val;
    setCandidatesList(updated);
  };

  const handleCreateOfficialElection = async (e) => {
    e.preventDefault();
    if (!electionTitle.trim() || candidatesList.filter(c => c.name.trim()).length < 2) return;

    const finalCandidates = candidatesList.filter(c => c.name.trim()).map(c =>
      pollType === 'survey' ? { ...c, party: 'Survey Option', color: '#3A3A38' } : c
    );
    try {
      await api.createOfficialElection({
        title: electionTitle.trim(),
        category: electionCategory,
        description: electionDesc.trim() || `Official ${electionCategory.toUpperCase()} Election Poll`,
        state: electionState,
        constituencies: [electionConstituency],
        candidates: finalCandidates,
        hasNota
      });

      setElectionTitle('');
      setElectionDesc('');
      setCandidatesList([
        { name: '', party: 'BJP', color: '#0A0A0A' },
        { name: '', party: 'INC', color: '#52524E' }
      ]);
      showSuccess('Official Gazette Ballot Published.');
      fetchOfficialElections();
    } catch {
      showError('Failed to publish election ballot');
    }
  };

  const handleDeleteOfficialElection = (id) => {
    setConfirmConfig({
      isOpen: true,
      title: 'Remove Official Election Ballot',
      message: 'Confirm removal of this official ballot from the public ledger?',
      onConfirm: async () => {
        try {
          await api.deleteOfficialElection(id);
          showSuccess('Official Ballot Removed.');
          fetchOfficialElections();
        } catch {
          showError('Delete election error');
        } finally {
          setConfirmConfig({ isOpen: false, title: '', message: '', onConfirm: () => {} });
        }
      }
    });
  };

  const handleDeletePostClick = (id) => {
    setConfirmConfig({
      isOpen: true,
      title: 'Remove Citizen Letter',
      message: 'Confirm removal of this filed public letter?',
      onConfirm: async () => {
        try {
          await api.deletePost(id);
          showSuccess('Citizen Letter Removed.');
          fetchPosts();
        } catch {
          showError('Delete post error');
        } finally {
          setConfirmConfig({ isOpen: false, title: '', message: '', onConfirm: () => {} });
        }
      }
    });
  };

  if (!isAdmin) {
    return (
      <div className="container" style={{ padding: '64px 28px', textAlign: 'center' }}>
        <div className="gazette-card" style={{ maxWidth: '500px', margin: '0 auto', borderTop: '3px solid var(--ink-black)' }}>
          <div className="broadsheet-kicker" style={{ justifyContent: 'center' }}>RESTRICTED EDITORIAL DESK</div>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '24px', marginBottom: '10px' }}>Editorial Credentials Required</h2>
          <p style={{ fontFamily: 'var(--font-editorial)', color: 'var(--ink-graphite)' }}>
            Sign in with an authorized Desk Administrator account to manage the Representative Register and Official Ballots.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="container page-main-container" style={{ padding: '28px 28px 56px', maxWidth: '1140px' }}>
      <header className="broadsheet-page-header">
        <div className="broadsheet-kicker">
          EDITORIAL &amp; ARCHIVAL DESK • INTERNAL CONTROL LEDGER
        </div>
        <h1 className="broadsheet-title">
          Official Gazette Desk Administration
        </h1>
        <p className="broadsheet-deck" style={{ marginBottom: '20px' }}>
          Representative dossier management, official ballot publication, and public correspondence moderation.
        </p>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '16px', borderTop: '1px solid var(--rule-light)' }}>
          {[
            { id: 'leaders', label: 'I. Representative Register' },
            { id: 'polls', label: 'II. Official Ballot Desk' },
            { id: 'moderation', label: 'III. Letters Moderation' }
          ].map(t => (
            <button
              key={t.id}
              onClick={() => setAdminTab(t.id)}
              className={`broadsheet-tab ${adminTab === t.id ? 'active' : ''}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      {adminTab === 'leaders' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="gazette-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', margin: 0 }}>Elected Representatives Register ({leaders.length})</h3>
              <p style={{ fontFamily: 'var(--font-editorial)', fontSize: '14px', color: 'var(--ink-slate)', margin: '2px 0 0 0' }}>
                Manage MPs, MLAs, MLCs, ministerial portfolios, and committee assignments.
              </p>
            </div>
            <button onClick={handleOpenAddRepModal} className="btn-primary">
              + ADD REPRESENTATIVE
            </button>
          </div>

          <div className="gazette-card" style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', padding: '14px 18px' }}>
            <input
              type="text"
              placeholder="Search representative name, constituency, or portfolio..."
              value={leaderSearch}
              onChange={(e) => setLeaderSearch(e.target.value)}
              style={{ flex: 2, minWidth: '220px' }}
            />
            <select value={stateFilter} onChange={(e) => setStateFilter(e.target.value)} style={{ flex: 1, minWidth: '140px' }}>
              <option value="">All States</option>
              {STATES.map(s => (
                <option key={s.code} value={s.code}>{s.name.toUpperCase()}</option>
              ))}
            </select>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} style={{ flex: 1, minWidth: '140px' }}>
              <option value="">All Chambers</option>
              <option value="MP_LS">MP (Lok Sabha)</option>
              <option value="MP_RS">MP (Rajya Sabha)</option>
              <option value="MLA">MLA (Assembly)</option>
              <option value="MLC">MLC (Council)</option>
            </select>
          </div>

          <div className="gazette-card" style={{ padding: 0, overflow: 'hidden' }}>
            {leaders.map(l => (
              <div key={l.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 20px', borderBottom: '1px solid var(--rule-light)', flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontFamily: 'var(--font-serif)', fontSize: '18px', fontWeight: 800, color: 'var(--ink-black)' }}>{l.name}</span>
                    <span className="badge badge-official">{l.party}</span>
                    <span className="badge badge-verified">{l.type || l.repType}</span>
                    <span className={l.status === 'Active' ? 'badge badge-published' : 'badge badge-closed'}>{l.status || 'Active'}</span>
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px', color: 'var(--ink-slate)' }}>
                    {l.constituency}, {l.state} • {l.portfolios?.join(', ') || l.portfolio || 'Representative'}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button onClick={() => handleOpenEditRepModal(l)} className="btn-secondary" style={{ height: '30px', fontSize: '11px', padding: '0 12px' }}>
                    Edit Dossier
                  </button>
                  <button onClick={() => handleDeleteLeaderClick(l.id)} className="btn-danger" style={{ height: '30px', fontSize: '11px', padding: '0 12px' }}>
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {adminTab === 'polls' && (
        <div className="two-column-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: '24px' }}>
          <div className="gazette-card">
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', marginBottom: '16px' }}>Active Official Gazette Ballots</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {officialElections.map(e => (
                <div key={e.id} style={{ backgroundColor: 'var(--paper-tint)', border: '1px solid var(--rule-hairline)', padding: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <span className="badge badge-official" style={{ alignSelf: 'flex-start' }}>{e.category?.toUpperCase()} BALLOT</span>
                    <span style={{ fontFamily: 'var(--font-serif)', fontSize: '16.5px', fontWeight: 800 }}>{e.title}</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-slate)' }}>
                      OPTIONS: {e.candidates?.length || 0} • VOTES: {e.totalVotes || 0}
                    </span>
                  </div>
                  <button onClick={() => handleDeleteOfficialElection(e.id)} className="btn-danger">
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleCreateOfficialElection} className="gazette-card" style={{ display: 'flex', flexDirection: 'column', gap: '12px', height: 'fit-content', borderTop: '2px solid var(--ink-black)' }}>
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '19px', margin: 0 }}>Publish New Official Ballot</h3>

            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                onClick={() => setPollType('election')}
                className={`broadsheet-tab ${pollType === 'election' ? 'active' : ''}`}
                style={{ flex: 1, justifyContent: 'center', fontSize: '10.5px' }}
              >
                Candidate Ballot
              </button>
              <button
                type="button"
                onClick={() => setPollType('survey')}
                className={`broadsheet-tab ${pollType === 'survey' ? 'active' : ''}`}
                style={{ flex: 1, justifyContent: 'center', fontSize: '10.5px' }}
              >
                Issue Referendum
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700 }}>BALLOT JURISDICTION</label>
              <select value={electionCategory} onChange={(e) => setElectionCategory(e.target.value)}>
                <option value="national">National Election (Lok Sabha)</option>
                <option value="state">State Election (Vidhan Sabha)</option>
                <option value="byelection">By-Election (Single Constituency)</option>
              </select>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700 }}>BALLOT HEADLINE</label>
              <input type="text" value={electionTitle} onChange={(e) => setElectionTitle(e.target.value)} required placeholder="e.g. Maharashtra Assembly Election 2026" />
            </div>

            {electionCategory !== 'national' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700 }}>STATE</label>
                  <select value={electionState} onChange={(e) => setElectionState(e.target.value)}>
                    {STATES.map(s => (
                      <option key={s.code} value={s.code}>{s.name.toUpperCase()}</option>
                    ))}
                  </select>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700 }}>CONSTITUENCY</label>
                  <input type="text" value={electionConstituency} onChange={(e) => setElectionConstituency(e.target.value)} placeholder="e.g. Mumbai South" />
                </div>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700 }}>
                {pollType === 'election' ? 'CANDIDATES & PARTIES' : 'REFERENDUM OPTIONS'}
              </label>
              {candidatesList.map((cand, idx) => (
                <div key={idx} style={{ display: 'grid', gridTemplateColumns: pollType === 'election' ? '1fr 90px' : '1fr', gap: '6px' }}>
                  <input
                    type="text"
                    placeholder={`Option ${idx + 1}`}
                    value={cand.name}
                    onChange={(e) => handleCandidateChange(idx, 'name', e.target.value)}
                  />
                  {pollType === 'election' && (
                    <select
                      value={cand.party}
                      onChange={(e) => handleCandidateChange(idx, 'party', e.target.value)}
                    >
                      {Object.keys(PARTIES).map(p => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  )}
                </div>
              ))}
              <button type="button" onClick={handleAddCandidateRow} className="btn-ghost" style={{ alignSelf: 'flex-start', fontSize: '10.5px' }}>
                + Add Entry
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input type="checkbox" id="notaCheck" checked={hasNota} onChange={(e) => setHasNota(e.target.checked)} style={{ width: '16px', height: '16px', accentColor: '#0A0A0A' }} />
              <label htmlFor="notaCheck" style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700 }}>Include NOTA Option</label>
            </div>

            <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: '6px' }}>
              PUBLISH OFFICIAL BALLOT
            </button>
          </form>
        </div>
      )}

      {adminTab === 'moderation' && (
        <div className="gazette-card">
          <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', marginBottom: '16px' }}>Filed Citizen Letters &amp; Moderation</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {(Array.isArray(posts) ? posts : []).map(p => (
              <div key={p.id} style={{ backgroundColor: 'var(--paper-tint)', border: '1px solid var(--rule-hairline)', padding: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '14px' }}>
                <div style={{ fontFamily: 'var(--font-editorial)', fontSize: '14.5px' }}>{p.content}</div>
                <button onClick={() => handleDeletePostClick(p.id)} className="btn-danger">
                  Remove
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <RepresentativeFormModal
        isOpen={isRepModalOpen}
        onClose={() => { setIsRepModalOpen(false); setEditingRepresentative(null); }}
        onSave={handleSaveRepresentative}
        editingRepresentative={editingRepresentative}
      />

      <ConfirmModal
        isOpen={confirmConfig.isOpen}
        title={confirmConfig.title}
        message={confirmConfig.message}
        onConfirm={confirmConfig.onConfirm}
        onClose={() => setConfirmConfig({ isOpen: false, title: '', message: '', onConfirm: () => {} })}
      />
    </div>
  );
}
