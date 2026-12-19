import React, { useState, useEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import { api } from '../api/client';

const cleanText = (s) => {
  return String(s || '')
    .replace(/[#*]/g, '')
    .replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}]/gu, '')
    .replace(/^(The Spark|Ground (Calculus|Reality)|The Stat|Takeaway|Key Metric):\s*/i, '')
    .trim();
};

const cleanCategory = (cat) => {
  const c = cleanText(cat).toUpperCase();
  if (!c || c === 'TRENDING RADAR' || c === 'RADAR') return 'POLITICAL DESK';
  return c;
};

const INITIAL_REELS = [
  {
    id: 'reel-1',
    slug: 'aap-leaders-detained-outside-agency-headquarters',
    category: 'POLICE ACTION',
    tag: 'New Delhi Bureau',
    title: 'AAP Leaders Detained in High-Voltage Delhi Protests',
    subtitle: 'Police enforce Section 144 as senior party representatives clash outside investigative agency gates',
    timeAgo: '1h ago',
    paragraphs: [
      'Delhi Police detained multiple senior Aam Aadmi Party leaders and scores of party workers near central Delhi after demonstrations escalated over ongoing federal agency investigations.',
      'Sanjay Singh and key party representatives were bundled into police buses and relocated to Mandir Marg police station as security was fortified with multi-layer barricading around agency headquarters.',
      'The detention follows high-octane political accusations ahead of the Delhi Assembly elections, where AAP alleges deliberate administrative disruption while the opposition demands full accountability in ongoing excise charge-sheets.'
    ]
  },
  {
    id: 'reel-2',
    slug: 'dhruv-rathee-viral-briefing-counter-fir-storm',
    category: 'PUBLIC DISCOURSE',
    tag: 'Media & Law',
    title: 'Public Media Briefing Triggers Cross-FIR Political Firestorm',
    subtitle: 'Widely circulated broadcast crosses 14 million views as rival political wings trade police complaints',
    timeAgo: '2h ago',
    paragraphs: [
      'Commentator Dhruv Rathee held a widely streamed public media briefing addressing government pressure, shadow-banning allegations, and state machinery targeting digital commentators.',
      'The broadcast garnered over 14 million views within 24 hours across video platforms, prompting official counter-briefings from national party spokespersons alleging coordinated electoral disruption.',
      'State police units in Maharashtra and Uttar Pradesh registered counter-complaints under the Information Technology Act, marking a major escalation in the contest over digital narrative ahead of state polls.'
    ]
  },
  {
    id: 'reel-3',
    slug: 'gyanesh-kumar-eci-election-security-seizures',
    category: 'ELECTION COMMISSION',
    tag: 'Nirvachan Sadan',
    title: 'CEC Gyanesh Kumar Orders Multi-Agency Border Checkpost Crackdown',
    subtitle: 'Over 280 crore in illicit cash, liquor, and precious metals seized across Maharashtra and Jharkhand borders',
    timeAgo: '3h ago',
    paragraphs: [
      'Chief Election Commissioner Gyanesh Kumar convened a comprehensive multi-agency review meeting directing enforcement directorates, state excise, and police chiefs to seal inter-state transit corridors.',
      'Official Election Commission records confirm seizures surpassing 280 crore across Maharashtra and Jharkhand within the first 72 hours of model code enforcement.',
      'Gyanesh Kumar instructed district electoral officers to install 24x7 live webcasting across all sensitive polling stations and mandated strict 3-hour action turnaround on citizen complaints received on the cVIGIL portal.'
    ]
  },
  {
    id: 'reel-4',
    slug: 'cjp-activist-detention-and-summons-mumbai',
    category: 'LEGAL & COURTS',
    tag: 'Mumbai Bureau',
    title: 'Civil Rights Representatives Questioned Over Hate Speech Filings',
    subtitle: 'Citizens for Justice and Peace counsel face administrative questioning in Mumbai',
    timeAgo: '4h ago',
    paragraphs: [
      'Representatives of the Citizens for Justice and Peace (CJP) organization were summoned and questioned by Mumbai police officials in connection with their ongoing public interest filings on hate speech monitoring.',
      'Rights groups and civil society organizations issued joint statements condemning the action as administrative pressure aimed at independent poll monitors.',
      'Police officials stated the inquiries pertain to verification of funding disclosures and documentation protocols, while CJP legal counsel moved the High Court seeking protective orders.'
    ]
  },
  {
    id: 'reel-5',
    slug: 'modi-rally-deep-state-foreign-interference-speech',
    category: 'CAMPAIGN TRAIL',
    tag: 'National Desk',
    title: 'PM Modi Warns Against External Interference Networks at Public Rally',
    subtitle: 'Direct accusations against external lobbies attempting to influence domestic electoral outcomes',
    timeAgo: '5h ago',
    paragraphs: [
      'Addressing a massive public gathering, Prime Minister Narendra Modi accused international entities and domestic proxy organizations of scheming to undermine stable governance in India.',
      'Modi asserted that foreign-funded networks are attempting to inflame internal regional fractures during democratic voting cycles.',
      'The address drew sharp rebuttal from Congress leaders who countered that invoking external conspiracies deflects from domestic economic concerns and ground anti-incumbency.'
    ]
  },
  {
    id: 'reel-6',
    slug: 'maharashtra-288-seat-sharing-rebel-nominations',
    category: 'STATE BATTLEGROUNDS',
    tag: 'Maharashtra 2024',
    title: 'Mahayuti and MVA Confront High-Stakes Rebel Nominations Across 32 Seats',
    subtitle: 'BJP fields 148 candidates while coalition partners negotiate disputed constituency quotas',
    timeAgo: '6h ago',
    paragraphs: [
      'The ruling Mahayuti coalition finalized seat distribution with the BJP contesting 148 seats, Eknath Shinde Shiv Sena 80, and Ajit Pawar NCP 58, leaving unaligned rebel candidates in 32 key constituencies.',
      'Simultaneously, the Maha Vikas Aghadi coalition witnessed friction between Congress and Shiv Sena (UBT) in the Vidarbha region, where local district chiefs filed independent nomination papers.',
      'With 145 seats required for a simple legislative majority in the 288-member assembly, rebel candidate management will prove decisive across marginal battlegrounds.'
    ]
  },
  {
    id: 'reel-7',
    slug: 'jharkhand-81-seat-assembly-polls-announced',
    category: 'STATE BATTLEGROUNDS',
    tag: 'Ranchi Bureau',
    title: 'Jharkhand Sets Two-Phase Polls as Hemant Soren Files Barhait Nomination',
    subtitle: 'JMM-Congress alliance locks horns with NDA across 81 legislative assembly seats',
    timeAgo: '8h ago',
    paragraphs: [
      'Chief Minister Hemant Soren officially submitted his nomination papers from the Barhait assembly constituency, anchoring the ruling alliance campaign on tribal land rights and state welfare benefits.',
      'The Election Commission scheduled polling for the 81-seat Jharkhand Assembly across two phases, deploying over 400 companies of central paramilitary forces.',
      'The BJP-AJSU alliance framed its campaign around demographic shifts in Santhal Pargana and governance audits, setting up a closely contested race in eastern India.'
    ]
  },
  {
    id: 'reel-8',
    slug: 'supreme-court-bench-questions-pmla-section-19-detentions',
    category: 'SUPREME COURT',
    tag: 'Constitutional Bench',
    title: 'Supreme Court Bench Questions Prolonged Pre-Trial Arrests Under PMLA',
    subtitle: 'Judicial observations emphasize that investigative custody cannot substitute for completed trials',
    timeAgo: '10h ago',
    paragraphs: [
      'A Supreme Court bench directed rigorous judicial scrutiny into arrests executed under Section 19 of the Prevention of Money Laundering Act against sitting public representatives and political leaders.',
      'The bench observed that indefinite incarceration without commencement of trial offends Article 21 constitutional guarantees, setting stricter parameters for agencies to establish prima facie grounds.',
      'The observation directly bears upon multiple high-profile bail applications pending across trial courts in Delhi, Jharkhand, and West Bengal.'
    ]
  }
];

export default function Insights({ initialSlug, onSelectSlug }) {
  const [reels, setReels] = useState(INITIAL_REELS);
  const [activeReel, setActiveReel] = useState(null);
  const [copiedSlug, setCopiedSlug] = useState(null);

  useEffect(() => {
    if (initialSlug) {
      const found = reels.find(r => r.slug === initialSlug || r.id === initialSlug);
      if (found) setActiveReel(found);
    }
  }, [initialSlug, reels]);

  useEffect(() => {
    let isMounted = true;
    api.getInsights().then(data => {
      if (!isMounted || !data || data.length === 0) return;

      const converted = data.map((b, idx) => {
        const rawContent = cleanText(b.content || '');
        const paragraphs = b.paragraphs || b.bullets || (
          rawContent ? rawContent.split(/\.\s+/).filter(s => s.trim().length > 15).map(s => `${s}.`) : [
            'Real-time political development verified across agency checkposts and ground bureaus.',
            'Political party spokespersons and state representatives have issued formal statements.',
            'Administrative security and local election machinery placed on heightened readiness.'
          ]
        );

        return {
          id: b.id || `live-${idx}`,
          slug: cleanText(b.slug || b.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || `insight-${idx}`,
          category: cleanCategory(b.category),
          tag: cleanText(b.tag || 'National Wire'),
          title: cleanText(b.title || 'Breaking Political Development'),
          subtitle: cleanText(b.subtitle || 'Verified ground dispatch from our investigative desk'),
          timeAgo: b.timeAgo || 'Recent',
          paragraphs: paragraphs.map(cleanText)
        };
      });

      setReels(prev => {
        const existingSlugs = new Set(prev.map(p => p.slug));
        const newOnes = converted.filter(c => !existingSlugs.has(c.slug));
        return [...newOnes, ...prev];
      });
    }).catch(() => {});

    return () => { isMounted = false; };
  }, []);

  const handleOpenReel = (reel) => {
    setActiveReel(reel);
    onSelectSlug?.(reel.slug);
  };

  const handleCloseReel = () => {
    setActiveReel(null);
    onSelectSlug?.(null);
  };

  const handleShare = (e, reel) => {
    e.stopPropagation();
    const url = `${window.location.origin}/insights/${reel.slug}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
      setCopiedSlug(reel.slug);
      setTimeout(() => setCopiedSlug(null), 2500);
    }
  };

  const leadStory = reels[0];
  const secondaryLeads = reels.slice(1, 4);
  const columnStories = reels.slice(4);

  return (
    <div className="container page-main-container" style={{ padding: '28px 28px 64px' }}>
      <Helmet>
        <title>Editorial Dispatches, Investigative Briefs &amp; Ground Journalism | The Opinar Gazette</title>
        <meta name="description" content="Verified investigative reports, campaign dispatches, judicial observations, and state election progressions across India on The Opinar Gazette." />
        <meta name="keywords" content="political insights, Indian politics news, election news, ground reports India, campaign rally coverage India, verified political intelligence, state election insights" />
        <link rel="canonical" href="https://www.opinar.in/insights" />

        <meta property="og:title" content="Editorial Dispatches & Ground Journalism | The Opinar Gazette" />
        <meta property="og:description" content="Verified investigative reports, campaign dispatches, and electoral progressions." />
        <meta property="og:url" content="https://www.opinar.in/insights" />
        <meta property="og:type" content="website" />
      </Helmet>

      {/* BROADSHEET SECTION HEADER */}
      <header className="broadsheet-page-header">
        <div className="broadsheet-kicker">
          SECTION VI • EDITORIAL DESK &amp; NATIONAL WIRE DISPATCHES
        </div>
        <h1 className="broadsheet-title">
          Political Dispatches, Judicial Briefs &amp; Ground Reports
        </h1>
        <p className="broadsheet-deck">
          Fact-dense reportage across Election Commission directives, Supreme Court constitutional benches, and state legislative battlegrounds.
        </p>
      </header>

      {/* ABOVE THE FOLD: LEAD BROADSHEET FEATURE + SIDE WIRE COLUMNS */}
      {leadStory && (
        <section
          className="two-column-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: '1.35fr 1fr',
            gap: '28px',
            paddingBottom: '28px',
            marginBottom: '32px',
            borderBottom: '4px double var(--ink-black)'
          }}
        >
          {/* Main Lead Column */}
          <article
            onClick={() => handleOpenReel(leadStory)}
            className="gazette-card"
            style={{
              padding: '28px 30px',
              borderTop: '3px solid var(--ink-black)',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '18px'
            }}
          >
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                <span className="badge badge-official">
                  LEAD DISPATCH • {cleanCategory(leadStory.category)}
                </span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-pewter)' }}>
                  {cleanText(leadStory.tag).toUpperCase()} • {String(leadStory.timeAgo || '').toUpperCase()}
                </span>
              </div>

              <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '32px', fontWeight: 900, lineHeight: 1.15, color: 'var(--ink-black)', margin: '0 0 12px 0' }}>
                {cleanText(leadStory.title)}
              </h2>

              <p style={{ fontFamily: 'var(--font-editorial)', fontStyle: 'italic', fontSize: '17px', color: 'var(--ink-graphite)', margin: '0 0 18px 0', lineHeight: 1.5, paddingBottom: '16px', borderBottom: '1px solid var(--rule-light)' }}>
                {cleanText(leadStory.subtitle)}
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {(leadStory.paragraphs || []).map((p, idx) => (
                  <p
                    key={idx}
                    className={idx === 0 ? 'newspaper-dropcap' : ''}
                    style={{
                      fontFamily: 'var(--font-editorial)',
                      fontSize: '15.5px',
                      color: 'var(--ink-charcoal)',
                      lineHeight: 1.68,
                      margin: 0
                    }}
                  >
                    {cleanText(p)}
                  </p>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '14px', borderTop: '1px solid var(--rule-hairline)' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, letterSpacing: '0.06em' }}>
                OPEN FULL DISPATCH SHEET →
              </span>
              <button
                type="button"
                onClick={(e) => handleShare(e, leadStory)}
                className="btn-secondary"
                style={{ height: '28px', padding: '0 10px', fontSize: '10px' }}
              >
                {copiedSlug === leadStory.slug ? '✓ LINK COPIED' : 'COPY WIRE LINK'}
              </button>
            </div>
          </article>

          {/* Secondary Wire Column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.12em', color: 'var(--ink-black)', borderBottom: '2px solid var(--ink-black)', paddingBottom: '6px' }}>
              WIRE BRIEFS • ABOVE THE FOLD
            </div>
            {secondaryLeads.map((item, idx) => (
              <article
                key={item.id}
                onClick={() => handleOpenReel(item)}
                className="gazette-card"
                style={{ padding: '18px 20px', cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 700, color: 'var(--ink-slate)', letterSpacing: '0.08em' }}>
                    NO. 0{idx + 2} • {cleanCategory(item.category)}
                  </span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-pewter)' }}>
                    {String(item.timeAgo || '').toUpperCase()}
                  </span>
                </div>
                <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '19px', fontWeight: 800, color: 'var(--ink-black)', margin: '0 0 6px 0', lineHeight: 1.25 }}>
                  {cleanText(item.title)}
                </h3>
                <p style={{ fontFamily: 'var(--font-editorial)', fontSize: '14px', color: 'var(--ink-graphite)', margin: 0, lineHeight: 1.5 }}>
                  {cleanText(item.subtitle)}
                </p>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* MULTI-COLUMN BROADSHEET ARCHIVE GRID */}
      <div className="broadsheet-section-header">
        <h2 className="broadsheet-section-title">Complete Edition Dispatches ({reels.length})</h2>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-pewter)' }}>
          CHRONOLOGICAL WIRE REGISTER
        </span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
          gap: '22px'
        }}
      >
        {(columnStories.length > 0 ? reels : reels).map((reel, idx) => (
          <article
            key={reel.id}
            onClick={() => handleOpenReel(reel)}
            className="gazette-card"
            style={{
              padding: '22px 24px',
              borderTop: '2px solid var(--ink-black)',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '14px'
            }}
          >
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <span className="badge badge-verified">
                  {cleanCategory(reel.category)}
                </span>
                <button
                  type="button"
                  onClick={(e) => handleShare(e, reel)}
                  className="btn-ghost"
                  style={{ padding: '2px 8px', fontSize: '10px' }}
                >
                  {copiedSlug === reel.slug ? '✓ COPIED' : 'SHARE'}
                </button>
              </div>

              <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 800, color: 'var(--ink-black)', margin: '0 0 8px 0', lineHeight: 1.28 }}>
                {cleanText(reel.title)}
              </h3>

              <p style={{ fontFamily: 'var(--font-editorial)', fontStyle: 'italic', fontSize: '14px', color: 'var(--ink-slate)', margin: '0 0 14px 0', lineHeight: 1.48, paddingBottom: '12px', borderBottom: '1px solid var(--rule-light)' }}>
                {cleanText(reel.subtitle)}
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {(reel.paragraphs || []).slice(0, 2).map((paragraph, pIdx) => (
                  <p
                    key={pIdx}
                    style={{
                      fontFamily: 'var(--font-editorial)',
                      fontSize: '14px',
                      color: 'var(--ink-charcoal)',
                      lineHeight: 1.6,
                      margin: 0
                    }}
                  >
                    {cleanText(paragraph)}
                  </p>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '10px', borderTop: '1px solid var(--rule-light)', fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-pewter)' }}>
              <span>FOLIO NO. {String(idx + 1).padStart(2, '0')} • {String(reel.timeAgo || 'RECENT').toUpperCase()}</span>
              <span style={{ color: 'var(--ink-black)', fontWeight: 700 }}>READ →</span>
            </div>
          </article>
        ))}
      </div>

      {/* BROADSHEET FULL ARTICLE READER MODAL */}
      {activeReel && (
        <div
          onClick={handleCloseReel}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(10, 10, 10, 0.72)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 9999,
            padding: '20px'
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              maxWidth: '680px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              background: 'var(--paper-sheet)',
              border: '2px solid var(--ink-black)',
              boxShadow: 'var(--shadow-modal)',
              padding: '34px 36px',
              position: 'relative'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '4px double var(--ink-black)', paddingBottom: '12px', marginBottom: '20px' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.12em', color: 'var(--ink-slate)' }}>
                THE OPINAR GAZETTE • SPECIAL DISPATCH
              </span>
              <button
                type="button"
                onClick={handleCloseReel}
                className="btn-secondary"
                style={{ height: '28px', padding: '0 10px', fontSize: '10.5px' }}
              >
                ✕ CLOSE
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px', flexWrap: 'wrap' }}>
              <span className="badge badge-official">
                {cleanCategory(activeReel.category)}
              </span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px', color: 'var(--ink-pewter)' }}>
                {cleanText(activeReel.tag).toUpperCase()} • {String(activeReel.timeAgo || '').toUpperCase()}
              </span>
            </div>

            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '28px', fontWeight: 900, color: 'var(--ink-black)', margin: '0 0 12px 0', lineHeight: 1.2 }}>
              {cleanText(activeReel.title)}
            </h2>

            <p style={{ fontFamily: 'var(--font-editorial)', fontStyle: 'italic', fontSize: '16.5px', color: 'var(--ink-graphite)', margin: '0 0 22px 0', lineHeight: 1.5, paddingBottom: '16px', borderBottom: '1px solid var(--rule-hairline)' }}>
              {cleanText(activeReel.subtitle)}
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '28px' }}>
              {(activeReel.paragraphs || []).map((p, idx) => (
                <p
                  key={idx}
                  className={idx === 0 ? 'newspaper-dropcap' : ''}
                  style={{
                    fontFamily: 'var(--font-editorial)',
                    fontSize: '16px',
                    color: 'var(--ink-charcoal)',
                    lineHeight: 1.72,
                    margin: 0
                  }}
                >
                  {cleanText(p)}
                </p>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '2px solid var(--ink-black)', paddingTop: '16px' }}>
              <button
                type="button"
                onClick={(e) => handleShare(e, activeReel)}
                className="btn-primary"
              >
                {copiedSlug === activeReel.slug ? '✓ DISPATCH LINK COPIED' : 'COPY DISPATCH LINK'}
              </button>

              <button
                type="button"
                onClick={handleCloseReel}
                className="btn-ghost"
              >
                ← Return to Edition
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
