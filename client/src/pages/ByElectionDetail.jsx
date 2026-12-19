import React from 'react';
import { Helmet } from 'react-helmet-async';
import { getByElectionBySlugs, BY_ELECTIONS_DATA } from '../data/by_elections_data';
import { getPartySymbol, getPartyFlag } from '../utils/party_utils';
import ArrowLeft from 'lucide-react/dist/esm/icons/arrow-left';
import Share2 from 'lucide-react/dist/esm/icons/share-2';

export default function ByElectionDetail({ stateSlug, constituencySlug, onBack }) {
  const item = getByElectionBySlugs(stateSlug, constituencySlug) || BY_ELECTIONS_DATA[0];

  const canonicalUrl = `https://www.opinar.in/by-elections/${item.stateSlug}/${item.constituencySlug}`;
  const isResult = item.status === 'RESULT' && item.result;
  const partySymbol = isResult ? getPartySymbol(item.result.party) : '';

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: item.seo?.title || `${item.constituency} By-Election Result`,
        text: item.seo?.description || `Inspect ${item.constituency} by-election return on The Opinar Gazette`,
        url: window.location.href
      }).catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
    }
  };

  const faqSchema = item.seo?.faq ? {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": item.seo.faq.map(f => ({
      "@type": "Question",
      "name": f.q,
      "acceptedAnswer": { "@type": "Answer", "text": f.a }
    }))
  } : null;

  const eventSchema = {
    "@context": "https://schema.org",
    "@type": "Event",
    "name": `${item.constituency} ${item.level} By-Election`,
    "startDate": item.date || "2024-11-13",
    "eventStatus": isResult ? "https://schema.org/EventCompleted" : "https://schema.org/EventScheduled",
    "location": {
      "@type": "Place",
      "name": `${item.constituency} Constituency`,
      "address": {
        "@type": "PostalAddress",
        "addressRegion": item.state,
        "addressCountry": "IN"
      }
    },
    "organizer": {
      "@type": "Organization",
      "name": "Election Commission of India",
      "url": "https://eci.gov.in"
    }
  };

  return (
    <div className="container page-main-container" style={{ padding: '28px 28px 56px', maxWidth: '940px' }}>
      <Helmet>
        <title>{item.seo?.title || `${item.constituency} By-Election Result | The Opinar Gazette`}</title>
        <meta name="description" content={item.seo?.description || `Track official ${item.constituency} by-election results, winner, margin and party stats.`} />
        <meta name="keywords" content={(item.seo?.keywords || []).join(', ')} />
        <link rel="canonical" href={canonicalUrl} />
        <meta property="og:title" content={item.seo?.title || `${item.constituency} By-Election Result`} />
        <meta property="og:description" content={item.seo?.description || `Explore ${item.constituency} by-election result and statistics.`} />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:type" content="article" />
        {faqSchema && <script type="application/ld+json">{JSON.stringify(faqSchema)}</script>}
        <script type="application/ld+json">{JSON.stringify(eventSchema)}</script>
      </Helmet>

      {/* TOP RETURN & SHARE BAR */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', paddingBottom: '10px', borderBottom: '1px solid var(--rule-hairline)' }}>
        <button onClick={onBack} className="btn-secondary" style={{ height: '30px', fontSize: '10.5px', padding: '0 12px' }}>
          <ArrowLeft size={13} /> RETURN TO BY-ELECTIONS CHRONICLE
        </button>

        <button onClick={handleShare} className="btn-secondary" style={{ height: '30px', fontSize: '10.5px', padding: '0 12px' }}>
          <Share2 size={13} /> COPY DISPATCH LINK
        </button>
      </div>

      {/* BROADSHEET HEADER */}
      <header className="broadsheet-page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
          <div className="broadsheet-kicker" style={{ marginBottom: 0 }}>
            SPECIAL BY-ELECTION RETURN • {(item.level || 'CONSTITUENCY').toUpperCase()}
          </div>
          <span className={isResult ? 'badge badge-official' : 'badge badge-verified'}>
            {isResult ? '✓ OFFICIAL ECI RETURN DECLARED' : 'SCHEDULED BYPOLL'}
          </span>
        </div>

        <h1 className="broadsheet-title">
          {item.constituency} By-Election Return ({item.state})
        </h1>

        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--ink-slate)', flexWrap: 'wrap', marginTop: '8px' }}>
          <span>STATE: <strong style={{ color: 'var(--ink-black)' }}>{item.state}</strong></span>
          <span>•</span>
          <span>POLLING DATE: <strong style={{ color: 'var(--ink-black)' }}>{item.date}</strong></span>
          {item.turnout && (
            <>
              <span>•</span>
              <span>TURNOUT: <strong style={{ color: 'var(--ink-black)' }}>{item.turnout}</strong></span>
            </>
          )}
        </div>

        {item.reason && (
          <div style={{ marginTop: '16px', fontFamily: 'var(--font-editorial)', fontSize: '14.5px', color: 'var(--ink-charcoal)', backgroundColor: 'var(--paper-tint)', padding: '12px 16px', borderLeft: '3px solid var(--ink-black)' }}>
            <strong>Constitutional Vacancy Note:</strong> {item.reason}
          </div>
        )}
      </header>

      {/* WINNER & RUNNER-UP TWO-COLUMN LEDGER */}
      {isResult && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '18px', marginBottom: '28px' }}>
          <div className="gazette-card" style={{ padding: '22px 24px', borderTop: '3px solid var(--ink-black)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, letterSpacing: '0.1em', color: 'var(--ink-black)' }}>
                I. DECLARED WINNER
              </span>
              <span className="badge badge-official" style={{ gap: '5px' }}>
                {getPartyFlag(item.result.party) ? (
                  <img src={getPartyFlag(item.result.party)} alt="" style={{ width: '13px', height: '13px', objectFit: 'contain', backgroundColor: '#FFFFFF', padding: '1px' }} />
                ) : (
                  <span>{partySymbol}</span>
                )}
                <span>{item.result.party}</span>
              </span>
            </div>

            <div style={{ fontFamily: 'var(--font-serif)', fontSize: '24px', fontWeight: 900, color: 'var(--ink-black)', marginBottom: '6px' }}>
              {item.result.winner}
            </div>

            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '12.5px', fontWeight: 700, color: 'var(--ink-charcoal)' }}>
              VICTORY MARGIN: {item.result.margin}
            </div>

            {item.result.votes && (
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px', color: 'var(--ink-slate)', marginTop: '6px' }}>
                TOTAL VOTES POLLED: <strong>{item.result.votes}</strong>
              </div>
            )}
          </div>

          {item.result.runnerUp && (
            <div className="gazette-card" style={{ padding: '22px 24px', borderTop: '1px solid var(--rule-hairline)', backgroundColor: 'var(--paper-canvas)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, letterSpacing: '0.1em', color: 'var(--ink-slate)' }}>
                  II. PRINCIPAL RUNNER-UP
                </span>
                <span className="badge badge-verified">
                  {item.result.runnerUpParty}
                </span>
              </div>

              <div style={{ fontFamily: 'var(--font-serif)', fontSize: '22px', fontWeight: 800, color: 'var(--ink-charcoal)', marginBottom: '6px' }}>
                {item.result.runnerUp}
              </div>

              {item.result.runnerUpVotes && (
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px', color: 'var(--ink-slate)', marginTop: '6px' }}>
                  TOTAL VOTES POLLED: <strong>{item.result.runnerUpVotes}</strong>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* REFERENCE FAQ SECTION */}
      {item.seo?.faq && item.seo.faq.length > 0 && (
        <div className="gazette-card" style={{ padding: '24px 26px', marginBottom: '24px', borderTop: '2px solid var(--ink-black)' }}>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, color: 'var(--ink-black)', margin: '0 0 16px 0' }}>
            Archival Notes — {item.constituency} By-Election
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {item.seo.faq.map((f, i) => (
              <div key={i} style={{ backgroundColor: 'var(--paper-tint)', padding: '14px 16px', border: '1px solid var(--rule-hairline)' }}>
                <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '15.5px', fontWeight: 800, color: 'var(--ink-black)', margin: '0 0 6px 0' }}>
                  {f.q}
                </h3>
                <p style={{ fontFamily: 'var(--font-editorial)', fontSize: '14.5px', color: 'var(--ink-graphite)', margin: 0, lineHeight: 1.6 }}>
                  {f.a}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUBJECT INDEX TAGS */}
      {item.seo?.tags && (
        <div style={{ padding: '16px 0', borderTop: '1px solid var(--rule-hairline)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-pewter)', fontWeight: 700 }}>INDEX SUBJECTS:</span>
          {item.seo.tags.map((t, idx) => (
            <span key={idx} className="badge badge-featured">
              {t}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
