import { useState } from 'react';
import { blogPosts, blogCategories } from '../content/blog';
import BreadcrumbList from '../components/BreadcrumbList';
import './pages.css';

const PAGE_URL = 'https://rokarpos.co.uk/blog';
const PAGE_TITLE = 'Blog — Rokar POS';
const PAGE_DESC =
  'Practical guides for Pakistani shopkeepers on POS software, inventory, udhaar khata, barcode hardware and business growth.';

export default function Blog() {
  const [filter, setFilter] = useState('All');

  const filtered = filter === 'All'
    ? blogPosts
    : blogPosts.filter((p) => p.category === filter);

  const breadcrumbData = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://rokarpos.co.uk/' },
      { '@type': 'ListItem', position: 2, name: 'Blog', item: PAGE_URL },
    ],
  };

  const collectionData = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'Rokar POS Blog',
    url: PAGE_URL,
    description: PAGE_DESC,
    hasPart: blogPosts.map((post) => ({
      '@type': 'BlogPosting',
      headline: post.title,
      url: `https://rokarpos.co.uk/blog/${post.slug}`,
      datePublished: post.publishedAt,
      dateModified: post.updatedAt,
    })),
  };

  return (
    <section className="blog-page" aria-labelledby="blog-heading">
      <title>{PAGE_TITLE}</title>
      <meta name="description" content={PAGE_DESC} />
      <link rel="canonical" href={PAGE_URL} />
      <meta property="og:type" content="website" />
      <meta property="og:title" content={PAGE_TITLE} />
      <meta property="og:description" content={PAGE_DESC} />
      <meta property="og:url" content={PAGE_URL} />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbData) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionData) }}
      />
      <div className="container">
        <BreadcrumbList items={[{ label: 'Home', href: '/' }, { label: 'Blog', href: '/blog' }]} />
        <header className="blog-header">
          <h1 id="blog-heading">Rokar POS Blog</h1>
          <p className="muted">
            Practical guides for Pakistani shopkeepers on POS, inventory, udhaar, hardware, and business growth.
          </p>
        </header>

        <div className="blog-filter" role="group" aria-label="Filter articles by category">
          {blogCategories.map((cat) => (
            <button
              key={cat}
              className={`filter-btn ${filter === cat ? 'active' : ''}`}
              onClick={() => setFilter(cat)}
              aria-pressed={filter === cat}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="blog-grid" role="list">
          {filtered.map((post) => (
            <article key={post.slug} className="blog-card" role="listitem">
              <div className="blog-meta">
                <span className="blog-category">{post.category}</span>
                <time dateTime={post.publishedAt} className="blog-date">
                  {new Date(post.publishedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                </time>
              </div>
              <h2>
                <a href={`/blog/${post.slug}`}>{post.title}</a>
              </h2>
              <p className="blog-excerpt">{post.excerpt}</p>
              <div className="blog-footer">
                <span className="blog-read-time">{post.readTime} read</span>
                <a href={`/blog/${post.slug}`} className="btn btn-ghost-dark btn-sm">
                  Read Article
                </a>
              </div>
            </article>
          ))}
        </div>

        {filtered.length === 0 && (
          <p className="muted text-center" style={{ marginTop: 40 }}>
            No articles in this category yet.
          </p>
        )}
      </div>
    </section>
  );
}
