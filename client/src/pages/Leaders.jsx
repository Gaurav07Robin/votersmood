import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Helmet } from 'react-helmet-async';
import { api } from '../api/client';
import { STATES, PARTIES, LEADER_TYPES } from '../../../server/data/states';
import LeaderCard from '../components/LeaderCard';
import { LeaderSkeleton } from '../components/Skeleton';
import EmptyState from '../components/EmptyState';
import initialLeaders from '../data/initial_leaders.json';

export default function Leaders({ onSelectLeader }) {
  const [leaders, setLeaders] = useState(initialLeaders || []);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [stateFilter, setStateFilter] = useState(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('state') || '';
    }
    return '';
  });
  const [partyFilter, setPartyFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [totalCount, setTotalCount] = useState(initialLeaders?.length || 11);

  const observerTarget = useRef(null);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => clearTimeout(handler);
  }, [searchInput]);

  const fetchLeaders = useCallback(async (pageNum, isReset = false) => {
    const hasFilter = Boolean(debouncedSearch || stateFilter || partyFilter || typeFilter);
    if (pageNum === 1 && hasFilter) {
      setLoading(true);
    } else if (pageNum > 1) {
      setLoadingMore(true);
    }

    try {
      const data = await api.getLeaders({
        page: pageNum,
        limit: 12,
        search: debouncedSearch,
        state: stateFilter,
        party: partyFilter,
        type: typeFilter
      });

      const newLeaders = Array.isArray(data) ? data : (data.leaders || []);
      const moreAvailable = data.hasMore !== undefined ? data.hasMore : false;
      const count = data.total !== undefined ? data.total : newLeaders.length;

      if (isReset || pageNum === 1) {
        if (newLeaders.length > 0 || hasFilter) {
          setLeaders(newLeaders);
        }
      } else {
        setLeaders(prev => [...prev, ...newLeaders]);
      }

      setHasMore(moreAvailable);
      if (count > 0) setTotalCount(count);
    } catch (err) {
      console.warn('Error fetching leaders:', err);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [debouncedSearch, stateFilter, partyFilter, typeFilter]);

  useEffect(() => {
    setPage(1);
    fetchLeaders(1, true);
  }, [debouncedSearch, stateFilter, partyFilter, typeFilter, fetchLeaders]);

  useEffect(() => {
    const target = observerTarget.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading && !loadingMore) {
          setPage(prevPage => {
            const nextPage = prevPage + 1;
            fetchLeaders(nextPage, false);
            return nextPage;
          });
        }
      },
      { threshold: 0.2, rootMargin: '100px' }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, fetchLeaders]);

  return (
    <div className="container page-main-container" style={{ padding: '28px 28px 56px' }}>
      <Helmet>
        <title>Elected Representatives Directory: MPs, MLAs &amp; Local Leaders | The Opinar Gazette</title>
        <meta name="description" content="Search and ask open questions to 4,100+ verified Indian Members of Parliament (MPs) and Legislative Assembly (MLAs). Track performance, constituency issues, and election track records." />
        <meta name="keywords" content="politician directory, Indian MPs, Indian MLAs, elected representatives, search MP by constituency, contact MLA online, ask politicians open questions, India leader tracker" />
        <link rel="canonical" href="https://www.opinar.in/directory" />

        <meta property="og:title" content="Elected Representatives Directory: MPs, MLAs & Local Leaders | The Opinar Gazette" />
        <meta property="og:description" content="Search and ask open questions to 4,100+ verified Indian Members of Parliament (MPs) and Legislative Assembly (MLAs)." />
        <meta property="og:url" content="https://www.opinar.in/directory" />
        <meta property="og:type" content="website" />

        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
              {
                "@type": "Question",
                "name": "How can I ask a question to my MP or MLA on Opinar?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": "Navigate to the Elected Representatives Directory on Opinar, search for your leader by name or constituency, open their verified profile, and submit your public open question."
                }
              },
              {
                "@type": "Question",
                "name": "How many Indian politicians are tracked on Opinar?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": "Opinar indexes over 4,100 elected representatives across Lok Sabha, Rajya Sabha, Vidhan Sabha (State Assemblies), and Municipal Councils across India."
                }
              }
            ]
          })}
        </script>
      </Helmet>

      {/* BROADSHEET SECTION HEADER */}
      <header className="broadsheet-page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div className="broadsheet-kicker">
              SECTION IV • OFFICIAL CONSTITUENCY REGISTER
            </div>
            <h1 className="broadsheet-title">
              Elected Representatives &amp; Citizen Open Inquiries
            </h1>
            <p className="broadsheet-deck">
              Indexed dossiers, public satisfaction scorecards, and constituency accountability records across Union Parliament and State Assemblies.
            </p>
          </div>
          {totalCount > 0 && (
            <span className="badge badge-official" style={{ padding: '4px 10px', fontSize: '10.5px' }}>
              SHOWING {leaders.length} OF {totalCount.toLocaleString()} DOSSIERS
            </span>
          )}
        </div>
      </header>

      {/* REGISTER FILTER LEDGER */}
      <div className="gazette-card" style={{ padding: '16px 20px', marginBottom: '26px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 2, minWidth: '220px' }}>
          <input
            type="text"
            placeholder="Search register by representative name or constituency..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            style={{ width: '100%' }}
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => setSearchInput('')}
              style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', fontSize: '12px', color: 'var(--ink-slate)' }}
            >
              ✕
            </button>
          )}
        </div>

        <select value={stateFilter} onChange={(e) => setStateFilter(e.target.value)} style={{ flex: 1, minWidth: '150px' }}>
          <option value="">All States &amp; UTs</option>
          {STATES.map(s => (
            <option key={s.code} value={s.name}>{s.name.toUpperCase()}</option>
          ))}
        </select>

        <select value={partyFilter} onChange={(e) => setPartyFilter(e.target.value)} style={{ flex: 1, minWidth: '140px' }}>
          <option value="">All Political Parties</option>
          {Object.keys(PARTIES).map(p => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>

        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} style={{ flex: 1, minWidth: '140px' }}>
          <option value="">All Chambers</option>
          {Object.keys(LEADER_TYPES).map(t => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>

        {(searchInput || stateFilter || partyFilter || typeFilter) && (
          <button
            type="button"
            onClick={() => { setSearchInput(''); setDebouncedSearch(''); setStateFilter(''); setPartyFilter(''); setTypeFilter(''); }}
            className="btn-secondary"
          >
            Reset
          </button>
        )}
      </div>

      {/* DIRECTORY GRID */}
      {loading && leaders.length === 0 ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '20px' }}>
          <LeaderSkeleton />
          <LeaderSkeleton />
          <LeaderSkeleton />
        </div>
      ) : leaders.length === 0 ? (
        <EmptyState
          icon="§"
          title="No Dossiers Match Your Selection"
          description="Clear your search query, state, or party criteria to inspect the full register of elected representatives."
          actionLabel="Reset All Filters"
          onAction={() => { setSearchInput(''); setDebouncedSearch(''); setStateFilter(''); setPartyFilter(''); setTypeFilter(''); }}
        />
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '20px' }}>
            {leaders.map(leader => (
              <LeaderCard key={leader.id} leader={leader} onSelect={onSelectLeader} />
            ))}
          </div>

          <div ref={observerTarget} style={{ height: '48px', marginTop: '28px', display: 'flex', justifyContent: 'center', alignItems: 'center', borderTop: '1px solid var(--rule-hairline)' }}>
            {loadingMore && (
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', fontFamily: 'var(--font-mono)', fontSize: '11.5px', color: 'var(--ink-slate)', letterSpacing: '0.06em' }}>
                <span className="skeleton-box" style={{ width: '12px', height: '12px' }} />
                <span>TYPESETTING ADDITIONAL REPRESENTATIVE DOSSIERS...</span>
              </div>
            )}
            {!hasMore && leaders.length > 0 && (
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-pewter)', letterSpacing: '0.08em' }}>
                — END OF REGISTER ({totalCount.toLocaleString()} DOSSIERS INDEXED) —
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}
