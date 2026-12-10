import { useEffect } from 'react';
import { CONTENT } from '../content';
import BreadcrumbList from '../components/BreadcrumbList';
import Icon from '../components/Icon';
import Reveal from '../components/Reveal';
import './pages.css';

const SITE = 'https://rokarpos.co.uk';

interface IndustryPageProps {
  id: string;
}

export default function IndustryPage({ id }: IndustryPageProps) {
  const industry = CONTENT.industries?.find((ind) => ind.id === id);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);

  if (!industry) {
    return (
      <section className="industry-page">
        <title>Industry not found — Rokar POS</title>
        <meta name="robots" content="noindex" />
        <div className="container">
          <BreadcrumbList items={[{ label: 'Home', href: '/' }, { label: 'Industries', href: '/#industries' }]} />
          <h1>Industry not found</h1>
          <p className="muted">
            Ye industry page maujood nahi hai. Home page par saari industries dekh sakte hain.
          </p>
          <a href="/#industries" className="btn btn-primary">
            ← Back to industries
          </a>
        </div>
      </section>
    );
  }

  const pageUrl = `${SITE}/industry/${industry.id}`;
  const others = (CONTENT.industries || []).filter((ind) => ind.id !== industry.id);

  const breadcrumbData = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: 'Industries', item: `${SITE}/#industries` },
      { '@type': 'ListItem', position: 3, name: industry.name, item: pageUrl },
    ],
  };

  return (
    <section className="industry-page" aria-labelledby="industry-heading">
      <title>{`${industry.name} POS — Rokar POS`}</title>
      <meta name="description" content={industry.desc} />
      <link rel="canonical" href={pageUrl} />
      <meta property="og:type" content="website" />
      <meta property="og:title" content={`${industry.name} POS — Rokar POS`} />
      <meta property="og:description" content={industry.desc} />
      <meta property="og:url" content={pageUrl} />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbData) }}
      />
      <div className="container">
        <BreadcrumbList items={[
          { label: 'Home', href: '/' },
          { label: 'Industries', href: '/#industries' },
          { label: industry.name, href: `/industry/${industry.id}` },
        ]} />
        <header className="industry-header">
          <span className="industry-icon" aria-hidden="true">
            <Icon name={industry.icon} size={42} />
          </span>
          <h1 id="industry-heading">{industry.name}</h1>
          <p className="industry-urdu">{industry.urdu}</p>
          <p className="industry-desc">{industry.desc}</p>
        </header>

        <div className="industry-features" role="list">
          {industry.points?.map((point, i) => (
            <Reveal key={i} delay={i * 0.05}>
              <div className="industry-feature" role="listitem">
                <span className="feature-bullet" aria-hidden="true">✓</span>
                <span>{point}</span>
              </div>
            </Reveal>
          ))}
        </div>

        <div className="industry-cta">
          <p className="industry-cta-text">Ready to streamline your {industry.name.toLowerCase()} business?</p>
          <a href="/#download" className="btn btn-primary btn-lg">
            Download Rokar POS
          </a>
        </div>

        {others.length > 0 && (
          <nav aria-label="Other industries" style={{ marginTop: 48 }}>
            <p className="muted" style={{ marginBottom: 12 }}>Rokar POS is also built for:</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              {others.map((ind) => (
                <a key={ind.id} href={`/industry/${ind.id}`} className="btn btn-ghost-dark btn-sm">
                  {ind.name}
                </a>
              ))}
            </div>
          </nav>
        )}
      </div>
    </section>
  );
}
