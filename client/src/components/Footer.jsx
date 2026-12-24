import React from 'react';

const SECTIONS = [
  {
    heading: 'I. Front Page & Public Voice',
    links: [
      { label: 'National Civic Pulse', path: '/' },
      { label: 'Public Sentiment Polls', path: '/polls' },
      { label: 'Representative Approval Standings', path: '/polls?view=leaderboard' },
      { label: 'Political Dispatches & Briefs', path: '/insights' }
    ]
  },
  {
    heading: 'II. Electoral Archives (1952–2026)',
    links: [
      { label: 'Cartographic Electoral Atlas', path: '/elections/map' },
      { label: 'Lok Sabha General Elections', path: '/elections/lok-sabha' },
      { label: 'State Vidhan Sabha Assemblies', path: '/elections/state' },
      { label: 'By-Elections Chronicle', path: '/elections/by-elections' }
    ]
  },
  {
    heading: 'III. Legislature & Local Tiers',
    links: [
      { label: 'Parliament & Assembly Bills', path: '/parliament' },
      { label: 'Notable Floor Speeches', path: '/parliament?tab=speeches' },
      { label: 'Vidhan Parishad (MLC Councils)', path: '/parliament?tab=mlc' },
      { label: 'Municipal Corporations & Wards', path: '/elections/municipal' },
      { label: 'Panchayati Raj & Zilla Parishads', path: '/elections/panchayats' }
    ]
  },
  {
    heading: 'IV. Directory & Colophon',
    links: [
      { label: 'Elected Representatives (4,111+)', path: '/directory' },
      { label: 'Uttar Pradesh Assembly Register', path: '/elections/state/uttar-pradesh' },
      { label: 'Maharashtra Assembly Register', path: '/elections/state/maharashtra' },
      { label: 'Privacy Policy & Terms of Service', path: '/privacy-policy' }
    ]
  }
];

export default function Footer({ onNavigatePath }) {
  const go = (e, path) => {
    if (path === '/privacy-policy') return; // Full page or SPA route
    e.preventDefault();
    if (onNavigatePath) {
      onNavigatePath(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new Event('popstate'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const year = new Date().getFullYear();

  return (
    <footer
      style={{
        backgroundColor: 'var(--paper-sheet)',
        borderTop: '4px double var(--ink-black)',
        marginTop: '56px',
        color: 'var(--ink-black)'
      }}
    >
      <div className="container" style={{ padding: '36px 28px 28px' }}>
        {/* Top Masthead Colophon Row */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            flexWrap: 'wrap',
            gap: '16px',
            paddingBottom: '20px',
            borderBottom: '1px solid var(--rule-hairline)',
            marginBottom: '24px'
          }}
        >
          <div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: '26px', fontWeight: 900, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
              THE OPINAR GAZETTE
            </div>
            <div style={{ fontFamily: 'var(--font-editorial)', fontStyle: 'italic', fontSize: '14px', color: 'var(--ink-slate)', marginTop: '4px' }}>
              An Independent Public Voice Chronicle &amp; Archival Electoral Register for the Republic of India
            </div>
          </div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-pewter)', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
            जनमत गज़ट • EST. PUBLIC ARCHIVE 1952–{year}
          </div>
        </div>

        {/* 4-Column Broadsheet Section Index */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '24px',
            paddingBottom: '24px',
            borderBottom: '1px solid var(--rule-hairline)'
          }}
        >
          {SECTIONS.map((sec) => (
            <div key={sec.heading}>
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10.5px',
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: 'var(--ink-black)',
                  marginBottom: '10px',
                  paddingBottom: '6px',
                  borderBottom: '1px solid var(--rule-light)'
                }}
              >
                {sec.heading}
              </div>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '7px' }}>
                {sec.links.map((lnk) => (
                  <li key={lnk.path}>
                    <a
                      href={lnk.path}
                      onClick={(e) => go(e, lnk.path)}
                      style={{
                        fontFamily: 'var(--font-editorial)',
                        fontSize: '14px',
                        color: 'var(--ink-graphite)',
                        textDecoration: 'none'
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--ink-black)'; e.currentTarget.style.textDecoration = 'underline'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--ink-graphite)'; e.currentTarget.style.textDecoration = 'none'; }}
                    >
                      {lnk.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Official Government Sources & Non-Affiliation Disclaimer (Google Play Misleading Claims Compliance) */}
        <div
          style={{
            paddingTop: '14px',
            paddingBottom: '12px',
            borderBottom: '1px solid var(--rule-light)',
            fontFamily: 'var(--font-mono)',
            fontSize: '10.5px',
            color: 'var(--ink-charcoal)',
            lineHeight: 1.6
          }}
        >
          <div style={{ marginBottom: '4px' }}>
            <strong>DISCLAIMER:</strong> Opinar is an independent civic information platform and <strong>does not represent any government entity</strong>, nor is it affiliated with the Election Commission of India or Parliament of India.
          </div>
          <div style={{ color: 'var(--ink-slate)' }}>
            <strong>OFFICIAL PUBLIC SOURCES:</strong>{' '}
            <a href="https://www.eci.gov.in/" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--ink-black)', textDecoration: 'underline' }}>eci.gov.in</a>
            {' · '}
            <a href="https://results.eci.gov.in/" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--ink-black)', textDecoration: 'underline' }}>results.eci.gov.in</a>
            {' · '}
            <a href="https://sansad.in/" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--ink-black)', textDecoration: 'underline' }}>sansad.in</a>
            {' · '}
            <a href="https://lgdirectory.gov.in/" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--ink-black)', textDecoration: 'underline' }}>lgdirectory.gov.in</a>
            {' · '}
            <a href="https://www.mohua.gov.in/" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--ink-black)', textDecoration: 'underline' }}>mohua.gov.in</a>
            {' · '}
            <a href="https://www.india.gov.in/" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--ink-black)', textDecoration: 'underline' }}>india.gov.in</a>
          </div>
        </div>

        {/* Bottom Imprint */}
        <div
          style={{
            paddingTop: '14px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
            fontFamily: 'var(--font-mono)',
            fontSize: '10.5px',
            color: 'var(--ink-pewter)',
            letterSpacing: '0.04em'
          }}
        >
          <span>© {year} OPINAR GAZETTE • INDEPENDENT CIVIC ARCHIVE (NOT A GOVERNMENT WEBSITE OR APP)</span>
          <span>PRINTED DIGITAL EDITION • MONOCHROME BROADSHEET SERIES</span>
        </div>
      </div>
    </footer>
  );
}
