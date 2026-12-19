import React from 'react';
import { Helmet } from 'react-helmet-async';

export default function PrivacyPolicy() {
  return (
    <div className="container page-main-container" style={{ padding: '28px 28px 56px', maxWidth: '920px' }}>
      <Helmet>
        <title>Privacy Policy &amp; Terms of Service | The Opinar Gazette</title>
        <meta name="description" content="Learn how Opinar protects citizen privacy, secures public open questions, ensures anonymous civic voting, and transparently processes Indian election data." />
        <meta name="keywords" content="Opinar privacy policy, civic platform terms, voter data privacy India, public voice platform privacy, citizen data protection India" />
        <link rel="canonical" href="https://www.opinar.in/privacy-policy" />
      </Helmet>

      <header className="broadsheet-page-header">
        <div className="broadsheet-kicker">
          GAZETTE COLOPHON &amp; STATUTORY IMPRINT
        </div>
        <h1 className="broadsheet-title">
          Privacy Policy &amp; Terms of Public Service
        </h1>
        <p className="broadsheet-deck">
          Effective October 20, 2026 — Governing citizen privacy, anonymous ballot aggregation, and public archival records across The Opinar Gazette.
        </p>
      </header>

      <article className="gazette-card" style={{ padding: '32px 36px', fontFamily: 'var(--font-editorial)', fontSize: '16px', lineHeight: 1.75, color: 'var(--ink-charcoal)' }}>
        <p className="newspaper-dropcap" style={{ marginBottom: '18px' }}>
          This Privacy Policy sets forth how <strong>The Opinar Gazette</strong> (“Opinar,” “the Platform,” “we,” “us,” or “our”) processes reader and citizen information when accessing <strong>https://www.opinar.in</strong>, our mobile editions, and public archival services.
        </p>

        <p style={{ marginBottom: '26px' }}>
          Opinar is an independent civic chronicle and public voice platform dedicated to parliamentary transparency, democratic engagement, and electoral record preservation across the Republic of India. We uphold strict personal privacy while enabling verified citizen participation.
        </p>

        <div className="broadsheet-section-header">
          <h2 className="broadsheet-section-title">I. Information We Collect</h2>
        </div>
        <p style={{ marginBottom: '12px' }}>When participating in the Gazette, we collect only the minimum records necessary to operate verified civic features:</p>
        <ul style={{ paddingLeft: '22px', marginBottom: '26px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <li><strong>Account Authentication:</strong> When you register via Google Sign-In, telephone verification, or email, we receive your display name, verified email address, and chosen engraving avatar to maintain session authentication.</li>
          <li><strong>Public Open Questions &amp; Letters:</strong> Inquiries, letters, and commentary filed publicly on representative dossiers or front-page forums form part of the public civic discourse.</li>
          <li><strong>Anonymous Civic Ballots:</strong> When you cast a ballot in official election polls, representative scorecards, or community issue surveys, your vote is aggregated anonymously to preserve polling integrity and prevent duplicate balloting.</li>
        </ul>

        <div className="broadsheet-section-header">
          <h2 className="broadsheet-section-title">II. Public Electoral &amp; Representative Records</h2>
        </div>
        <p style={{ marginBottom: '26px' }}>
          Constituency returns, historical candidate rolls, victory margins, and legislative portfolios indexed in The Opinar Gazette are compiled from public records published by the Election Commission of India (ECI), State Election Commissions (SECs), and official parliamentary gazettes.
        </p>

        <div className="broadsheet-section-header">
          <h2 className="broadsheet-section-title">III. Data Stewardship &amp; Security</h2>
        </div>
        <ul style={{ paddingLeft: '22px', marginBottom: '26px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <li>We <strong>never sell or broker</strong> citizen data to third-party data merchants or political advertisers.</li>
          <li>All authentication and database operations execute over encrypted HTTPS channels and isolated Cloud Firestore collections with server-enforced authorization rules.</li>
        </ul>

        <div className="broadsheet-section-header">
          <h2 className="broadsheet-section-title">IV. Citizen Rights &amp; Record Removal</h2>
        </div>
        <p style={{ margin: 0 }}>
          Citizens retain full control over their public dossier. You may remove your filed public letters at any time or request complete account erasure by addressing the Editorial &amp; Data Desk at <strong>support@opinar.in</strong>.
        </p>
      </article>
    </div>
  );
}
