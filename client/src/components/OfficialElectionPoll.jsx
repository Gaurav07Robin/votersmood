import React, { useState, useEffect, useRef } from 'react';
import SearchableSelect from './SearchableSelect';
import SharePollModal from './SharePollModal';
import { STATES } from '../../../server/data/states';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from './Toast';

export default function OfficialElectionPoll({ election, openRegisterModal }) {
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();

  const isSurvey = election?.candidates?.[0]?.party === 'Survey Option';
  const [step, setStep] = useState(isSurvey ? 4 : 1);
  const [isResident, setIsResident] = useState(true);
  const [selectedState, setSelectedState] = useState(election?.state || 'MH');
  const [selectedConstituency, setSelectedConstituency] = useState(election?.constituencies?.[0] || 'Mumbai South');
  const [selectedCandidateId, setSelectedCandidateId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [voteErrorMsg, setVoteErrorMsg] = useState('');
  const [justVoted, setJustVoted] = useState(false);
  const [hasVotedBefore, setHasVotedBefore] = useState(false);
  const [activePoll, setActivePoll] = useState(election);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isHighlighted, setIsHighlighted] = useState(false);

  const cardRef = useRef(null);

  useEffect(() => {
    if (!activePoll?.id) return;

    const urlParams = new URLSearchParams(window.location.search);
    const targetPollId = urlParams.get('poll');
    const hashId = window.location.hash.replace('#poll-', '');

    if (targetPollId === activePoll.id || hashId === activePoll.id) {
      setIsHighlighted(true);
      setTimeout(() => {
        if (cardRef.current) {
          cardRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 300);

      const timer = setTimeout(() => setIsHighlighted(false), 4000);
      return () => clearTimeout(timer);
    }
  }, [activePoll?.id]);

  useEffect(() => {
    if (election) {
      setActivePoll(election);

      const localReceipt = localStorage.getItem(`janmat_vote_${election.id}`);
      if (localReceipt) {
        try {
          const parsed = JSON.parse(localReceipt);
          setSelectedCandidateId(parsed.candidateId);
          setIsResident(parsed.isResident !== false);
          setHasVotedBefore(true);
          setStep(6);
        } catch {}
      }

      if (user) {
        api.getUserVotes().then(res => {
          if (res && res.userVotes && res.userVotes[election.id]) {
            const vote = res.userVotes[election.id];
            setSelectedCandidateId(vote.candidateId);
            setIsResident(vote.isResident !== false);
            setHasVotedBefore(true);
            setStep(6);
            localStorage.setItem(`janmat_vote_${election.id}`, JSON.stringify(vote));
          }
        }).catch(() => {});
      }
    }
  }, [election, user]);

  const refreshLiveResults = async () => {
    if (!activePoll?.id) return;
    try {
      const data = await api.getOfficialElections();
      const updated = data.find(e => e.id === activePoll.id);
      if (updated) setActivePoll(updated);
    } catch {}
  };

  const availableStates = (election?.states || ['MH']).map(code => {
    const found = STATES.find(s => s.code === code);
    return { value: code, label: found ? found.name.toUpperCase() : code };
  });

  const availableConstituencies = (election?.constituencies || ['Mumbai South']).map(c => ({
    value: c,
    label: c
  }));

  const selectedCandidateObj = activePoll?.candidates?.find(c => c.id === selectedCandidateId);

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

  const handleStep1Eligible = (eligible) => {
    setIsResident(eligible);
    setStep(eligible ? 2 : 4);
  };

  const handleStep2State = (stateCode) => {
    setSelectedState(stateCode);
    if (activePoll?.category === 'state' || activePoll?.category === 'byelection') {
      setStep(3);
    } else {
      setStep(4);
    }
  };

  const handleStep3Constituency = (constituencyName) => {
    setSelectedConstituency(constituencyName);
    setStep(4);
  };

  const handleStep4Candidate = (candidateId) => {
    setSelectedCandidateId(candidateId);
    if (isSurvey) {
      handleConfirmVoteSubmit(candidateId);
    } else {
      setStep(5);
    }
  };

  const handleConfirmVoteSubmit = async (overrideCandId = null) => {
    const finalCandId = overrideCandId && typeof overrideCandId === 'string' ? overrideCandId : selectedCandidateId;
    if (!finalCandId || isSubmitting) return;

    setIsSubmitting(true);
    setVoteErrorMsg('');
    try {
      const response = await api.voteOfficialElection({
        electionId: activePoll?.id || 'election-mh-2026',
        candidateId: finalCandId,
        isResident,
        state: selectedState,
        constituency: selectedConstituency,
        voterToken: user ? undefined : getGuestToken()
      });

      if (response && response.election) {
        setActivePoll(response.election);
      }

      const voteRecord = { candidateId: finalCandId, isResident, electionId: activePoll.id };
      localStorage.setItem(`janmat_vote_${activePoll.id}`, JSON.stringify(voteRecord));

      setJustVoted(true);
      setHasVotedBefore(true);
      showSuccess('Official Ballot Confirmed & Recorded.');

      await refreshLiveResults();
      setStep(6);
    } catch (err) {
      const serverErr = err.response?.data?.error;
      if (serverErr) {
        setVoteErrorMsg(serverErr);
        showError(serverErr);
      } else {
        setVoteErrorMsg('Ballot submission error. Displaying latest ledger totals.');
      }
      await refreshLiveResults();
      setStep(6);
    } finally {
      setIsSubmitting(false);
    }
  };

  const residentTotal = Object.values(activePoll?.residentVotes || {}).reduce((a, b) => a + b, 0);
  const observerTotal = Object.values(activePoll?.observerVotes || {}).reduce((a, b) => a + b, 0);

  if (isSurvey) {
    const totalVotes = activePoll?.totalVotes || (residentTotal + observerTotal) || 0;

    return (
      <div
        id={`poll-${activePoll.id}`}
        ref={cardRef}
        className={`gazette-card ${justVoted ? 'animate-vote-success' : ''}`}
        style={{
          borderTop: '2px solid var(--ink-black)',
          padding: '20px 22px',
          marginBottom: '24px'
        }}
      >
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 700, color: 'var(--ink-pewter)', letterSpacing: '0.08em', marginBottom: '6px' }}>
          § PUBLIC REFERENDUM SURVEY
        </div>
        <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '19px', fontWeight: 800, margin: '0 0 16px 0', color: 'var(--ink-black)', lineHeight: 1.35 }}>
          {activePoll?.title}
        </h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '18px' }}>
          {activePoll?.candidates?.map(cand => {
            const votes = (activePoll?.residentVotes?.[cand.id] || 0) + (activePoll?.observerVotes?.[cand.id] || 0);
            const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
            const isYourCandidate = selectedCandidateId === cand.id;

            return (
              <div
                key={cand.id}
                onClick={() => !hasVotedBefore && handleStep4Candidate(cand.id)}
                style={{
                  backgroundColor: isYourCandidate ? 'var(--paper-tint)' : 'var(--paper-canvas)',
                  border: isYourCandidate ? '2px solid var(--ink-black)' : '1px solid var(--rule-hairline)',
                  padding: '10px 12px',
                  cursor: hasVotedBefore ? 'default' : 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-editorial)', fontSize: '14.5px', color: 'var(--ink-black)', fontWeight: isYourCandidate ? 700 : 500 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {isYourCandidate && <strong>✓</strong>}
                    {cand.name}
                    {isYourCandidate && <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 700 }}>[YOUR BALLOT]</span>}
                  </span>
                  {(hasVotedBefore || step === 6) && (
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px', fontWeight: 700 }}>{pct}%</span>
                  )}
                </div>
                {(hasVotedBefore || step === 6) && (
                  <div style={{ height: '5px', backgroundColor: 'var(--paper-deep)' }}>
                    <div style={{ height: '100%', width: `${pct}%`, backgroundColor: isYourCandidate ? 'var(--ink-black)' : 'var(--ink-slate)', transition: 'width 300ms ease' }} />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--rule-light)', paddingTop: '10px', fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-pewter)' }}>
          <span>TOTAL RECORDED BALLOTS: {totalVotes}</span>
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        id={`poll-${activePoll.id}`}
        ref={cardRef}
        className={`gazette-card ${justVoted ? 'animate-vote-success' : ''}`}
        style={{
          borderTop: '3px solid var(--ink-black)',
          outline: isHighlighted ? '2px solid var(--ink-black)' : 'none',
          padding: '24px 26px',
          marginBottom: '28px'
        }}
      >
        {/* Top Ballot Folio Row */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span className="badge badge-official">
              § OFFICIAL ELECTION BALLOT
            </span>
            {hasVotedBefore ? (
              <span className="badge badge-verified">
                ✓ BALLOT RECORDED IN LEDGER
              </span>
            ) : (
              <span className="badge badge-published">
                STATUS: {activePoll?.status?.toUpperCase() || 'OPEN'}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-pewter)' }}>
              {activePoll?.category?.toUpperCase() || 'NATIONAL'} JURISDICTION
            </span>
            <button
              type="button"
              onClick={() => setIsShareOpen(true)}
              className="btn-secondary"
              style={{ height: '28px', padding: '0 10px', fontSize: '10px' }}
            >
              SHARE BALLOT
            </button>
          </div>
        </div>

        {/* Ballot Headline & Deck */}
        <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '26px', fontWeight: 900, color: 'var(--ink-black)', margin: '0 0 8px 0', lineHeight: 1.2 }}>
          {activePoll?.title}
        </h2>

        <p style={{ fontFamily: 'var(--font-editorial)', fontSize: '15.5px', color: 'var(--ink-graphite)', margin: '0 0 20px 0', lineHeight: 1.55 }}>
          {activePoll?.description}
        </p>

        {justVoted && (
          <div style={{ backgroundColor: 'var(--paper-tint)', border: '2px solid var(--ink-black)', color: 'var(--ink-black)', padding: '14px 16px', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ width: '28px', height: '28px', backgroundColor: 'var(--ink-black)', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-mono)', fontSize: '14px', fontWeight: 700, flexShrink: 0 }}>
              ✓
            </div>
            <div>
              <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '11.5px', letterSpacing: '0.06em' }}>
                OFFICIAL BALLOT RECORDED
              </div>
              <div style={{ fontFamily: 'var(--font-editorial)', fontSize: '14px', marginTop: '2px' }}>
                Your selection for <strong>{selectedCandidateObj?.name || 'Candidate'} ({selectedCandidateObj?.party || ''})</strong> has been entered into the public ledger.
              </div>
            </div>
          </div>
        )}

        {voteErrorMsg && (
          <div style={{ backgroundColor: 'var(--paper-tint)', borderLeft: '3px solid var(--ink-black)', color: 'var(--ink-black)', padding: '10px 14px', fontFamily: 'var(--font-mono)', fontSize: '12px', marginBottom: '16px' }}>
            NOTE: {voteErrorMsg}
          </div>
        )}

        {/* 5-STEP GUIDED BALLOT */}
        {step === 1 && !hasVotedBefore && (
          <div style={{ backgroundColor: 'var(--paper-tint)', border: '1px solid var(--rule-hairline)', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px', fontWeight: 700, color: 'var(--ink-black)', letterSpacing: '0.05em' }}>
              STEP I OF V — VOTER RESIDENCY DECLARATION
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button type="button" onClick={() => handleStep1Eligible(true)} className="btn-primary">
                ✓ ELIGIBLE LOCAL CONSTITUENT
              </button>
              <button type="button" onClick={() => handleStep1Eligible(false)} className="btn-secondary">
                OUTSIDE OBSERVER BALLOT
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div style={{ backgroundColor: 'var(--paper-tint)', border: '1px solid var(--rule-hairline)', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px', fontWeight: 700, color: 'var(--ink-black)', letterSpacing: '0.05em' }}>
              STEP II OF V — REGISTERED STATE / UNION TERRITORY
            </div>
            <SearchableSelect
              options={availableStates}
              value={selectedState}
              onChange={(st) => handleStep2State(st)}
              placeholder="Select registered state..."
            />
            <button type="button" onClick={() => setStep(1)} className="btn-ghost" style={{ alignSelf: 'flex-start' }}>
              ← Return to Step I
            </button>
          </div>
        )}

        {step === 3 && (
          <div style={{ backgroundColor: 'var(--paper-tint)', border: '1px solid var(--rule-hairline)', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px', fontWeight: 700, color: 'var(--ink-black)', letterSpacing: '0.05em' }}>
              STEP III OF V — REGISTERED CONSTITUENCY
            </div>
            <SearchableSelect
              options={availableConstituencies}
              value={selectedConstituency}
              onChange={(consti) => handleStep3Constituency(consti)}
              placeholder="Select registered constituency..."
            />
            <button type="button" onClick={() => setStep(2)} className="btn-ghost" style={{ alignSelf: 'flex-start' }}>
              ← Return to Step II
            </button>
          </div>
        )}

        {step === 4 && (
          <div style={{ backgroundColor: 'var(--paper-tint)', border: '1px solid var(--rule-hairline)', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px', fontWeight: 700, color: 'var(--ink-black)', letterSpacing: '0.05em' }}>
              STEP IV OF V — MARK PREFERRED CANDIDATE / PARTY
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
              {activePoll?.candidates?.map((cand, idx) => (
                <div
                  key={cand.id}
                  onClick={() => handleStep4Candidate(cand.id)}
                  style={{
                    backgroundColor: 'var(--paper-sheet)',
                    border: selectedCandidateId === cand.id ? '2px solid var(--ink-black)' : '1px solid var(--rule-hairline)',
                    padding: '12px 14px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px'
                  }}
                >
                  <div style={{ width: '20px', height: '20px', border: '1px solid var(--ink-black)', backgroundColor: selectedCandidateId === cand.id ? 'var(--ink-black)' : 'transparent', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, flexShrink: 0 }}>
                    {selectedCandidateId === cand.id ? '✓' : idx + 1}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <span style={{ fontFamily: 'var(--font-serif)', fontSize: '15.5px', fontWeight: 800 }}>{cand.name}</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-slate)' }}>{cand.party}</span>
                  </div>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setStep(isResident ? 3 : 1)} className="btn-ghost" style={{ alignSelf: 'flex-start' }}>
              ← Back
            </button>
          </div>
        )}

        {step === 5 && (
          <div style={{ backgroundColor: 'var(--paper-tint)', border: '2px solid var(--ink-black)', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px', fontWeight: 700, color: 'var(--ink-black)', letterSpacing: '0.06em' }}>
              STEP V OF V — CONFIRM OFFICIAL BALLOT ENTRY
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px', fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--ink-black)' }}>
              <div>ROLL: <strong>{isResident ? 'LOCAL CONSTITUENT' : 'OUTSIDE OBSERVER'}</strong></div>
              <div>STATE: <strong>{selectedState}</strong></div>
              <div>CONSTITUENCY: <strong>{selectedConstituency}</strong></div>
              <div>SELECTION: <strong>{selectedCandidateObj?.name} ({selectedCandidateObj?.party})</strong></div>
            </div>

            <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
              <button type="button" onClick={handleConfirmVoteSubmit} disabled={isSubmitting} className="btn-primary">
                {isSubmitting ? 'FILING BALLOT...' : 'CONFIRM & FILE BALLOT'}
              </button>
              <button type="button" onClick={() => setStep(4)} className="btn-secondary">
                AMEND SELECTION
              </button>
            </div>
          </div>
        )}

        {/* SEGREGATED BALLOT RETURNS */}
        {(step === 6 || activePoll?.totalVotes > 0 || hasVotedBefore) && (
          <div style={{ marginTop: '22px', borderTop: '2px solid var(--ink-black)', paddingTop: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', fontWeight: 700, color: 'var(--ink-black)', letterSpacing: '0.05em' }}>
                AGGREGATED BALLOT LEDGER — TOTAL VOTES: {activePoll?.totalVotes || residentTotal + observerTotal}
              </span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" onClick={refreshLiveResults} className="btn-secondary" style={{ height: '28px', fontSize: '10px', padding: '0 10px' }}>
                  REFRESH TALLY
                </button>
                {!hasVotedBefore && (
                  <button type="button" onClick={() => { setStep(1); setVoteErrorMsg(''); setJustVoted(false); }} className="btn-primary" style={{ height: '28px', fontSize: '10px', padding: '0 10px' }}>
                    CAST BALLOT
                  </button>
                )}
              </div>
            </div>

            <div className="two-column-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
              {/* Column A: Resident Votes */}
              <div style={{ backgroundColor: 'var(--paper-canvas)', border: '1px solid var(--rule-hairline)', padding: '16px' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, color: 'var(--ink-black)', marginBottom: '12px', borderBottom: '1px solid var(--rule-hairline)', paddingBottom: '6px', letterSpacing: '0.05em' }}>
                  I. LOCAL CONSTITUENT BALLOTS ({residentTotal})
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {activePoll?.candidates?.map(cand => {
                    const votes = activePoll?.residentVotes?.[cand.id] || 0;
                    const pct = residentTotal > 0 ? Math.round((votes / residentTotal) * 100) : 0;
                    const isYourCandidate = selectedCandidateId === cand.id;

                    return (
                      <div key={cand.id} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-serif)', fontSize: '13.5px', fontWeight: isYourCandidate ? 800 : 600 }}>
                          <span>
                            {isYourCandidate && '✓ '}
                            {cand.name} ({cand.party})
                            {isYourCandidate && ' [YOUR VOTE]'}
                          </span>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px' }}>{pct}% ({votes})</span>
                        </div>
                        <div style={{ height: '7px', backgroundColor: 'var(--paper-deep)', border: '1px solid var(--rule-hairline)' }}>
                          <div style={{ height: '100%', width: `${pct}%`, backgroundColor: 'var(--ink-black)', transition: 'width 400ms ease' }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Column B: Observer Votes */}
              <div style={{ backgroundColor: 'var(--paper-canvas)', border: '1px solid var(--rule-hairline)', padding: '16px' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, color: 'var(--ink-slate)', marginBottom: '12px', borderBottom: '1px solid var(--rule-hairline)', paddingBottom: '6px', letterSpacing: '0.05em' }}>
                  II. NATIONAL OBSERVER BALLOTS ({observerTotal})
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {activePoll?.candidates?.map(cand => {
                    const votes = activePoll?.observerVotes?.[cand.id] || 0;
                    const pct = observerTotal > 0 ? Math.round((votes / observerTotal) * 100) : 0;

                    return (
                      <div key={cand.id} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-serif)', fontSize: '13.5px', fontWeight: 600, color: 'var(--ink-charcoal)' }}>
                          <span>{cand.name} ({cand.party})</span>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px' }}>{pct}% ({votes})</span>
                        </div>
                        <div style={{ height: '7px', backgroundColor: 'var(--paper-deep)', border: '1px solid var(--rule-hairline)' }}>
                          <div style={{ height: '100%', width: `${pct}%`, backgroundColor: 'var(--ink-pewter)', transition: 'width 400ms ease' }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <SharePollModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        poll={activePoll}
      />
    </>
  );
}
