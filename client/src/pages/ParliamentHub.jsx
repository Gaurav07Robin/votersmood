import { Helmet } from 'react-helmet-async';
import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../api/client';
import { getPartyFlag, getPartySymbol } from '../utils/party_utils';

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

const navigateClient = (url) => {
  window.history.pushState({}, '', url);
  window.dispatchEvent(new Event('popstate'));
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

export default function ParliamentHub() {
  const initialTab = typeof window !== 'undefined' && window.location.pathname.includes('mlc')
    ? 'mlc'
    : (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('tab')) || 'bills';

  const [activeTab, setActiveTab] = useState(initialTab); // 'bills' | 'speeches' | 'mlc'
  const [data, setData] = useState({ bills: [], speeches: [], mlcCouncils: [] });
  const [loading, setLoading] = useState(true);
  const [houseFilter, setHouseFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [userVotes, setUserVotes] = useState({});
  const [savingBill, setSavingBill] = useState(null);

  useEffect(() => {
    let active = true;
    api.getParliamentData()
      .then((res) => {
        if (!active) return;
        setData({
          bills: Array.isArray(res?.bills) ? res.bills : [],
          speeches: Array.isArray(res?.speeches) ? res.speeches : [],
          mlcCouncils: Array.isArray(res?.mlcCouncils) ? res.mlcCouncils : []
        });
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    try {
      const saved = localStorage.getItem('opinar_bill_votes');
      if (saved) setUserVotes(JSON.parse(saved));
    } catch {}

    return () => { active = false; };
  }, []);

  const handleBillVote = async (billId, choice) => {
    if (savingBill) return;
    setSavingBill(`${billId}:${choice}`);
    try {
      const res = await api.voteParliamentBillPulse(billId, { choice, voterToken: getVoterToken() });
      if (res?.pulse) {
        setData(prev => ({
          ...prev,
          bills: prev.bills.map(b => (b.id === billId ? { ...b, pulse: res.pulse } : b))
        }));
      }
      const nextVotes = { ...userVotes, [billId]: choice };
      setUserVotes(nextVotes);
      try {
        localStorage.setItem('opinar_bill_votes', JSON.stringify(nextVotes));
      } catch {}
    } catch {}
    setSavingBill(null);
  };

  const filteredBills = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return (data.bills || []).filter(b => {
      if (houseFilter === 'CENTRAL' && b.state !== 'Central') return false;
      if (houseFilter === 'STATE' && b.state === 'Central') return false;
      if (q) {
        const hay = `${b.title} ${b.hiTitle || ''} ${b.state} ${b.category} ${b.ministry}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.bills, houseFilter, searchQuery]);

  const filteredSpeeches = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return (data.speeches || []).filter(s => {
      if (!q) return true;
      return `${s.speaker} ${s.party} ${s.topic} ${s.summary}`.toLowerCase().includes(q);
    });
  }, [data.speeches, searchQuery]);

  return (
    <div className="container page-main-container" style={{ padding: '28px 24px 56px', maxWidth: '1120px' }}>
      <Helmet>
        <title>Parliament &amp; State Assembly Bills, Speeches &amp; MLCs | Opinar</title>
        <meta name="description" content="Track key Indian Parliament & State Assembly Bills, plain-language citizen summaries, notable MP speeches, and Bicameral Vidhan Parishad (MLC) council structures on Opinar." />
        <meta name="keywords" content="Parliament bills India, Lok Sabha bills, Rajya Sabha debates, State Assembly bills, Vidhan Parishad MLC seats, Indian legislative tracker" />
        <link rel="canonical" href="https://www.opinar.in/parliament" />
        <meta property="og:title" content="Parliament & State Assembly Bills Tracker | Opinar" />
        <meta property="og:url" content="https://www.opinar.in/parliament" />
      </Helmet>

      {/* Hero Header */}
      <header style={{ background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 100%)', color: '#FFFFFF', borderRadius: '16px', padding: '26px 28px', marginBottom: '24px' }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, color: '#38BDF8', letterSpacing: '0.06em', marginBottom: '6px' }}>
          LEGISLATIVE INTELLIGENCE • संसद एवं विधानसभा
        </div>
        <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: '30px', fontWeight: 800, margin: '0 0 8px 0', color: '#FFFFFF' }}>
          Parliament &amp; Assembly Bills, Speeches &amp; MLC Tracker
        </h1>
        <p style={{ margin: '0 0 18px 0', fontSize: '14.5px', color: '#CBD5E1', maxWidth: '760px' }}>
          Understand major Union &amp; State Bills in 3 plain points, read landmark Lok Sabha debate interventions, and cast your citizen vote on policy impact.
        </p>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {[
            { id: 'bills', label: `📜 Bills & Citizen Vote (${data.bills.length})` },
            { id: 'speeches', label: `🎤 Notable Speeches (${data.speeches.length})` },
            { id: 'mlc', label: `🏛️ Vidhan Parishad / MLCs (${data.mlcCouncils.length} States)` }
          ].map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              style={{
                padding: '8px 14px',
                borderRadius: '99px',
                border: activeTab === t.id ? '1px solid #38BDF8' : '1px solid rgba(255,255,255,0.2)',
                backgroundColor: activeTab === t.id ? '#38BDF8' : 'rgba(255,255,255,0.08)',
                color: activeTab === t.id ? '#0F172A' : '#F8FAFC',
                fontWeight: 700,
                fontSize: '13px',
                cursor: 'pointer'
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      {/* Search & Filter Row */}
      {activeTab !== 'mlc' && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '20px' }}>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={activeTab === 'bills' ? 'Search bills by topic, state, ministry...' : 'Search speaker, party or debate topic...'}
            style={{ flex: '1 1 280px', maxWidth: '460px' }}
          />
          {activeTab === 'bills' && (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {[
                { id: 'ALL', label: 'All Legislatures' },
                { id: 'CENTRAL', label: 'Parliament (Lok Sabha / RS)' },
                { id: 'STATE', label: 'State Assemblies' }
              ].map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setHouseFilter(f.id)}
                  style={{
                    padding: '7px 12px',
                    borderRadius: '99px',
                    border: houseFilter === f.id ? '1px solid #0F172A' : '1px solid var(--border-subtle)',
                    backgroundColor: houseFilter === f.id ? '#0F172A' : '#FFFFFF',
                    color: houseFilter === f.id ? '#FFFFFF' : 'var(--text-primary)',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div style={{ color: 'var(--text-muted)', padding: '32px 0' }}>Loading legislative data...</div>
      ) : activeTab === 'bills' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {filteredBills.map((bill) => {
            const p = bill.pulse || { support: 0, review: 0, oppose: 0, totalVotes: 0, supportPct: 0 };
            const picked = userVotes[bill.id];
            return (
              <article key={bill.id} className="gazette-card" style={{ padding: '22px 24px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <span className="badge badge-authority">{bill.house}</span>
                    <span className="badge badge-featured">{bill.state}</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--text-muted)' }}>
                      {bill.category} • {bill.year}
                    </span>
                  </div>
                  <span className="badge badge-published">{bill.status}</span>
                </div>

                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '21px', fontWeight: 800, margin: '4px 0 4px 0', color: 'var(--text-primary)' }}>
                  {bill.title}
                </h2>
                {bill.hiTitle && (
                  <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '12px' }}>
                    {bill.hiTitle} • {bill.ministry}
                  </div>
                )}

                <ul style={{ margin: '0 0 14px 18px', padding: 0, color: '#334155', fontSize: '14px', lineHeight: 1.6 }}>
                  {(bill.summaryBullets || []).map((pt, i) => (
                    <li key={i} style={{ marginBottom: '4px' }}>{pt}</li>
                  ))}
                </ul>

                {bill.keyDebate && (
                  <div style={{ backgroundColor: '#F8FAFC', borderLeft: '3px solid #0284C7', padding: '10px 12px', borderRadius: '6px', fontSize: '13px', color: '#475569', marginBottom: '16px' }}>
                    <strong>Debate Context:</strong> {bill.keyDebate}
                  </div>
                )}

                {/* Citizen Referendum Vote Strip */}
                <div style={{ borderTop: '1px solid #F1F5F9', paddingTop: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Citizen Poll: Do you support this legislation? ({p.totalVotes} votes)
                  </span>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {[
                      { key: 'support', label: '👍 Support', count: p.support, activeBg: '#ECFDF5', activeBorder: '#059669', activeCol: '#065F46' },
                      { key: 'review', label: '🤔 Needs Review', count: p.review, activeBg: '#FFFBEB', activeBorder: '#D97706', activeCol: '#92400E' },
                      { key: 'oppose', label: '👎 Oppose', count: p.oppose, activeBg: '#FEF2F2', activeBorder: '#DC2626', activeCol: '#991B1B' }
                    ].map(btn => {
                      const active = picked === btn.key;
                      return (
                        <button
                          key={btn.key}
                          type="button"
                          disabled={Boolean(savingBill)}
                          onClick={() => handleBillVote(bill.id, btn.key)}
                          style={{
                            padding: '6px 12px',
                            borderRadius: '8px',
                            border: active ? `2px solid ${btn.activeBorder}` : '1px solid #CBD5E1',
                            backgroundColor: active ? btn.activeBg : '#FFFFFF',
                            color: active ? btn.activeCol : 'var(--text-primary)',
                            fontSize: '12px',
                            fontWeight: 700,
                            cursor: 'pointer'
                          }}
                        >
                          {btn.label} ({btn.count})
                        </button>
                      );
                    })}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : activeTab === 'speeches' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '16px' }}>
          {filteredSpeeches.map((sp) => {
            const flagUrl = getPartyFlag(sp.party);
            return (
              <div key={sp.id} className="gazette-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span className="badge badge-authority">{sp.house} • {sp.date}</span>
                    <span className="badge badge-featured" style={{ gap: '5px' }}>
                      {flagUrl ? <img src={flagUrl} alt="" style={{ width: '14px', height: '14px', objectFit: 'contain' }} /> : getPartySymbol(sp.party)}
                      <span>{sp.party}</span>
                    </span>
                  </div>
                  <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '18px', fontWeight: 800, margin: '0 0 6px 0' }}>{sp.topic}</h3>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: '#0369A1', marginBottom: '8px' }}>
                    Speaker: {sp.speaker}
                  </div>
                  <p style={{ fontSize: '13.5px', color: '#475569', margin: 0, lineHeight: 1.55 }}>
                    {sp.summary}
                  </p>
                </div>
                {sp.leaderId && (
                  <button
                    type="button"
                    onClick={() => navigateClient(`/directory/${sp.leaderId}`)}
                    className="btn-secondary"
                    style={{ width: '100%' }}
                  >
                    Rate &amp; View {sp.speaker} Scorecard →
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* Vidhan Parishad / MLC Councils Tab */
        <div>
          <div className="gazette-card" style={{ padding: '20px', marginBottom: '18px', backgroundColor: '#F8FAFC' }}>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, margin: '0 0 6px 0' }}>
              Bicameral State Legislative Councils (Vidhan Parishad — MLC)
            </h2>
            <p style={{ fontSize: '13.5px', color: 'var(--text-muted)', margin: 0 }}>
              Under Article 169/171 of the Indian Constitution, 6 states maintain an Upper House (MLCs) elected across 5 electoral colleges: MLAs (1/3rd), Local Bodies / Municipalities &amp; Zilla Parishads (1/3rd), Graduates (1/12th), Teachers (1/12th), and Governor Nominations (1/6th).
            </p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
            {(data.mlcCouncils || []).map((mlc) => (
              <div key={mlc.slug} className="gazette-card" style={{ padding: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '19px', fontWeight: 800, margin: 0 }}>{mlc.state}</h3>
                  <span className="badge badge-official">{mlc.totalSeats} MLC Seats</span>
                </div>
                <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginBottom: '14px' }}>{mlc.houseName}</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '12.5px', marginBottom: '14px' }}>
                  <div style={{ backgroundColor: '#F8FAFC', padding: '8px 10px', borderRadius: '6px' }}>MLAs Quota: <strong>{mlc.quotas.mlaElected}</strong></div>
                  <div style={{ backgroundColor: '#F8FAFC', padding: '8px 10px', borderRadius: '6px' }}>Local Bodies: <strong>{mlc.quotas.localAuthorities}</strong></div>
                  <div style={{ backgroundColor: '#F8FAFC', padding: '8px 10px', borderRadius: '6px' }}>Graduates: <strong>{mlc.quotas.graduates}</strong></div>
                  <div style={{ backgroundColor: '#F8FAFC', padding: '8px 10px', borderRadius: '6px' }}>Teachers: <strong>{mlc.quotas.teachers}</strong></div>
                  <div style={{ backgroundColor: '#F8FAFC', padding: '8px 10px', borderRadius: '6px', gridColumn: '1 / -1' }}>Governor Nominated: <strong>{mlc.quotas.nominated}</strong></div>
                </div>
                <button
                  type="button"
                  onClick={() => navigateClient(`/elections/state/${mlc.slug}`)}
                  className="btn-primary"
                  style={{ width: '100%' }}
                >
                  Open {mlc.state} Election Hub →
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
