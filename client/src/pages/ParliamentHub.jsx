import { Helmet } from 'react-helmet-async';
import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../api/client';
import { getVibrantPartyColor } from '../utils/party_utils';
import PartyBadge from '../components/PartyBadge';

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

  const [activeTab, setActiveTab] = useState(initialTab);
  const [data, setData] = useState({ bills: [], speeches: [], mlcCouncils: [] });
  const [loading, setLoading] = useState(true);
  const [houseFilter, setHouseFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [userVotes, setUserVotes] = useState({});
  const [savingBill, setSavingBill] = useState(null);

  useEffect(() => {
    const syncTab = () => {
      const nextTab = window.location.pathname.includes('mlc')
        ? 'mlc'
        : new URLSearchParams(window.location.search).get('tab') || 'bills';
      setActiveTab(nextTab);
    };
    window.addEventListener('popstate', syncTab);
    return () => window.removeEventListener('popstate', syncTab);
  }, []);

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
    <div className="container page-main-container" style={{ padding: '28px 28px 56px' }}>
      <Helmet>
        <title>Parliament &amp; State Assembly Bills, Speeches &amp; MLCs | The Opinar Gazette</title>
        <meta name="description" content="Track key Indian Parliament & State Assembly Bills, plain-language citizen summaries, notable MP speeches, and Bicameral Vidhan Parishad (MLC) council structures on Opinar." />
        <meta name="keywords" content="Parliament bills India, Lok Sabha bills, Rajya Sabha debates, State Assembly bills, Vidhan Parishad MLC seats, Indian legislative tracker" />
        <link rel="canonical" href="https://www.opinar.in/parliament" />
        <meta property="og:title" content="Parliament & State Assembly Bills Tracker | The Opinar Gazette" />
        <meta property="og:url" content="https://www.opinar.in/parliament" />
      </Helmet>

      {/* BROADSHEET PAGE HEADER */}
      <header className="broadsheet-page-header">
        <div className="broadsheet-kicker">
          SECTION III • PARLIAMENTARY HANSARD &amp; LEGISLATIVE DOCKET • संसद एवं विधानसभा
        </div>
        <h1 className="broadsheet-title">
          Parliament &amp; Assembly Bills, Floor Speeches &amp; MLC Councils
        </h1>
        <p className="broadsheet-deck" style={{ marginBottom: '12px' }}>
          Plain-language digests of Union and State legislation, landmark parliamentary debate interventions, and citizen referendum tallies.
        </p>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-slate)', marginBottom: '16px' }}>
          Independent civic tracker (not affiliated with any government entity) • Official legislative source:{' '}
          <a href="https://sansad.in/" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--ink-black)', textDecoration: 'underline' }}>https://sansad.in/</a>
        </div>

        {/* Legislative Section Tabs */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '16px', borderTop: '1px solid var(--rule-light)' }}>
          {[
            { id: 'bills', label: `I. Bills & Citizen Referendum (${data.bills.length})` },
            { id: 'speeches', label: `II. Notable Floor Speeches (${data.speeches.length})` },
            { id: 'mlc', label: `III. Vidhan Parishad / MLCs (${data.mlcCouncils.length} States)` }
          ].map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`broadsheet-tab ${activeTab === t.id ? 'active' : ''}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      {/* Search & Chamber Filter Ledger */}
      {activeTab !== 'mlc' && (
        <div className="gazette-card" style={{ padding: '14px 18px', marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={activeTab === 'bills' ? 'Search legislative docket by title, state, or ministry...' : 'Search speaker, party, or floor debate subject...'}
            style={{ flex: '1 1 280px', maxWidth: '460px' }}
          />
          {activeTab === 'bills' && (
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {[
                { id: 'ALL', label: 'All Chambers' },
                { id: 'CENTRAL', label: 'Union Parliament' },
                { id: 'STATE', label: 'State Assemblies' }
              ].map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setHouseFilter(f.id)}
                  className={`broadsheet-tab ${houseFilter === f.id ? 'active' : ''}`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--ink-pewter)', padding: '32px 0', letterSpacing: '0.08em' }}>
          TYPESETTING LEGISLATIVE HANSARD...
        </div>
      ) : activeTab === 'bills' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {filteredBills.map((bill) => {
            const p = bill.pulse || { support: 0, review: 0, oppose: 0, totalVotes: 0, supportPct: 0 };
            const picked = userVotes[bill.id];
            return (
              <article key={bill.id} className="gazette-card" style={{ padding: '24px 26px', borderTop: '2px solid var(--ink-black)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <span className="badge badge-official">{bill.house}</span>
                    <span className="badge badge-featured">{bill.state}</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-pewter)' }}>
                      {bill.category} • {bill.year}
                    </span>
                  </div>
                  <span className="badge badge-published">{bill.status}</span>
                </div>

                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '23px', fontWeight: 800, margin: '4px 0 6px 0', color: 'var(--ink-black)' }}>
                  {bill.title}
                </h2>
                {bill.hiTitle && (
                  <div style={{ fontFamily: 'var(--font-editorial)', fontStyle: 'italic', fontSize: '14px', color: 'var(--ink-slate)', marginBottom: '14px' }}>
                    {bill.hiTitle} — {bill.ministry}
                  </div>
                )}

                <ul style={{ margin: '0 0 16px 20px', padding: 0, fontFamily: 'var(--font-editorial)', color: 'var(--ink-charcoal)', fontSize: '15px', lineHeight: 1.65 }}>
                  {(bill.summaryBullets || []).map((pt, i) => (
                    <li key={i} style={{ marginBottom: '6px' }}>{pt}</li>
                  ))}
                </ul>

                {bill.keyDebate && (
                  <div style={{ backgroundColor: 'var(--paper-tint)', borderLeft: '3px solid var(--ink-black)', padding: '12px 14px', fontFamily: 'var(--font-editorial)', fontSize: '14px', color: 'var(--ink-graphite)', marginBottom: '18px' }}>
                    <strong style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ink-black)', marginRight: '6px' }}>
                      Floor Debate Note:
                    </strong>
                    {bill.keyDebate}
                  </div>
                )}

                {/* Citizen Referendum Strip */}
                <div style={{ borderTop: '1px solid var(--rule-hairline)', paddingTop: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px', fontWeight: 700, color: 'var(--ink-black)', letterSpacing: '0.04em' }}>
                    PUBLIC REFERENDUM ({p.totalVotes} BALLOTS RECORDED):
                  </span>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {[
                      { key: 'support', mark: '✓', label: 'Support', count: p.support },
                      { key: 'review', mark: '•', label: 'Needs Review', count: p.review },
                      { key: 'oppose', mark: '✕', label: 'Oppose', count: p.oppose }
                    ].map(btn => {
                      const active = picked === btn.key;
                      return (
                        <button
                          key={btn.key}
                          type="button"
                          disabled={Boolean(savingBill)}
                          onClick={() => handleBillVote(bill.id, btn.key)}
                          className={`broadsheet-tab ${active ? 'active' : ''}`}
                          style={{ padding: '6px 12px', fontSize: '11px' }}
                        >
                          <span>[{btn.mark}] {btn.label} ({btn.count})</span>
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
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '18px' }}>
          {filteredSpeeches.map((sp) => {
            return (
              <article key={sp.id} className="gazette-card" style={{ padding: '22px', borderTop: `3px solid ${getVibrantPartyColor(sp.party)}`, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '14px' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
                    <span className="badge badge-verified">{sp.house} • {sp.date}</span>
                    <PartyBadge party={sp.party} size={15} boxed compact />
                  </div>
                  <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '19px', fontWeight: 800, margin: '0 0 6px 0', color: 'var(--ink-black)' }}>{sp.topic}</h3>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px', fontWeight: 700, color: 'var(--ink-slate)', marginBottom: '10px', letterSpacing: '0.04em' }}>
                    ORATOR: {sp.speaker.toUpperCase()}
                  </div>
                  <p style={{ fontFamily: 'var(--font-editorial)', fontSize: '14.5px', color: 'var(--ink-charcoal)', margin: 0, lineHeight: 1.6 }}>
                    “{sp.summary}”
                  </p>
                </div>
                {sp.leaderId && (
                  <button
                    type="button"
                    onClick={() => navigateClient(`/directory/${sp.leaderId}`)}
                    className="btn-secondary"
                    style={{ width: '100%' }}
                  >
                    Inspect {sp.speaker} Dossier →
                  </button>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div>
          <div className="gazette-card" style={{ padding: '22px 24px', marginBottom: '20px', backgroundColor: 'var(--paper-tint)', borderLeft: '4px solid var(--ink-black)' }}>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '21px', fontWeight: 800, margin: '0 0 6px 0' }}>
              Bicameral State Legislative Councils (Vidhan Parishad — MLC)
            </h2>
            <p style={{ fontFamily: 'var(--font-editorial)', fontSize: '14.5px', color: 'var(--ink-graphite)', margin: 0, lineHeight: 1.6 }}>
              Under Articles 169 &amp; 171 of the Constitution of India, six states maintain an Upper Chamber (Vidhan Parishad) constituted across five electoral colleges: Legislative Assembly Members (1/3rd), Local Authorities (1/3rd), Graduates (1/12th), Teachers (1/12th), and Gubernatorial Nominations (1/6th).
            </p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '18px' }}>
            {(data.mlcCouncils || []).map((mlc) => (
              <div key={mlc.slug} className="gazette-card" style={{ padding: '22px', borderTop: '2px solid var(--ink-black)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, margin: 0 }}>{mlc.state}</h3>
                  <span className="badge badge-official">{mlc.totalSeats} MLC SEATS</span>
                </div>
                <div style={{ fontFamily: 'var(--font-editorial)', fontStyle: 'italic', fontSize: '13.5px', color: 'var(--ink-slate)', marginBottom: '14px' }}>
                  {mlc.houseName}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontFamily: 'var(--font-mono)', fontSize: '11.5px', marginBottom: '16px' }}>
                  <div style={{ backgroundColor: 'var(--paper-tint)', border: '1px solid var(--rule-light)', padding: '8px 10px' }}>MLAs Quota: <strong>{mlc.quotas.mlaElected}</strong></div>
                  <div style={{ backgroundColor: 'var(--paper-tint)', border: '1px solid var(--rule-light)', padding: '8px 10px' }}>Local Bodies: <strong>{mlc.quotas.localAuthorities}</strong></div>
                  <div style={{ backgroundColor: 'var(--paper-tint)', border: '1px solid var(--rule-light)', padding: '8px 10px' }}>Graduates: <strong>{mlc.quotas.graduates}</strong></div>
                  <div style={{ backgroundColor: 'var(--paper-tint)', border: '1px solid var(--rule-light)', padding: '8px 10px' }}>Teachers: <strong>{mlc.quotas.teachers}</strong></div>
                  <div style={{ backgroundColor: 'var(--paper-tint)', border: '1px solid var(--rule-light)', padding: '8px 10px', gridColumn: '1 / -1' }}>Governor Nominated: <strong>{mlc.quotas.nominated}</strong></div>
                </div>
                <button
                  type="button"
                  onClick={() => navigateClient(`/elections/state/${mlc.slug}`)}
                  className="btn-primary"
                  style={{ width: '100%' }}
                >
                  Open {mlc.state} Assembly Archive →
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
