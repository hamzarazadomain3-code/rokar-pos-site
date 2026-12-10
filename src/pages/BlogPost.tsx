import { blogPosts } from '../content/blog';
import BreadcrumbList from '../components/BreadcrumbList';
import { usePageMeta } from '../hooks/usePageMeta';
import './pages.css';

const SITE = 'https://rokarpos.co.uk';

interface BlogPostProps {
  slug: string;
}

export default function BlogPost({ slug }: BlogPostProps) {
  const post = blogPosts.find((p) => p.slug === slug);

  usePageMeta(
    post
      ? {
          title: `${post.title} — Rokar POS`,
          description: post.excerpt,
          canonical: `${SITE}/blog/${post.slug}`,
          ogType: 'article',
          ogImage: `${SITE}/og-cover.png`,
          extra: [
            { attr: 'property', key: 'article:published_time', content: post.publishedAt },
            { attr: 'property', key: 'article:modified_time', content: post.updatedAt },
            { attr: 'property', key: 'article:section', content: post.category },
          ],
        }
      : {
          title: 'Article not found — Rokar POS',
          canonical: `${SITE}/blog/${slug}`,
          noindex: true,
        },
  );

  if (!post) {
    return (
      <section className="blog-post-page">
        <div className="container">
          <BreadcrumbList items={[{ label: 'Home', href: '/' }, { label: 'Blog', href: '/blog' }]} />
          <h1>Article not found</h1>
          <p className="muted">
            Ye article maujood nahi hai. Saare articles blog page par dekh sakte hain.
          </p>
          <a href="/blog" className="btn btn-primary">
            ← Back to all articles
          </a>
        </div>
      </section>
    );
  }

  const pageUrl = `${SITE}/blog/${post.slug}`;

  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.excerpt,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    author: {
      '@type': 'Organization',
      name: 'Rokar POS',
    },
    publisher: {
      '@type': 'Organization',
      name: 'Rokar POS',
      logo: {
        '@type': 'ImageObject',
        url: `${SITE}/logo.png`,
      },
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': pageUrl,
    },
    image: `${SITE}/og-cover.png`,
    keywords: post.tags.join(', '),
    articleSection: post.category,
  };

  const breadcrumbData = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE}/blog` },
      { '@type': 'ListItem', position: 3, name: post.title, item: pageUrl },
    ],
  };

  return (
    <article className="blog-post-page" aria-labelledby="post-title">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbData) }}
      />
      <div className="container">
        <BreadcrumbList items={[
          { label: 'Home', href: '/' },
          { label: 'Blog', href: '/blog' },
          { label: post.title, href: `/blog/${post.slug}` },
        ]} />
        <header className="blog-post-header">
          <span className="blog-category">{post.category}</span>
          <h1 id="post-title">{post.title}</h1>
          <div className="blog-post-meta">
            <time dateTime={post.publishedAt}>
              Published {new Date(post.publishedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
            </time>
            {post.updatedAt !== post.publishedAt && (
              <>
                <span aria-hidden="true">·</span>
                <time dateTime={post.updatedAt}>
                  Updated {new Date(post.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
                </time>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{post.readTime} read</span>
            <span aria-hidden="true">·</span>
            <span className="blog-author">By {post.author}</span>
          </div>
        </header>

        <div
          className="blog-post-content"
          dangerouslySetInnerHTML={{ __html: post.content }}
        />

        <footer className="blog-post-footer">
          <hr />
          <div className="blog-tags">
            {post.tags.map((tag) => (
              <span key={tag} className="blog-tag">#{tag}</span>
            ))}
          </div>
          <nav aria-label="Blog navigation">
            <a href="/blog" className="btn btn-ghost-dark">
              ← Back to All Articles
            </a>
          </nav>
        </footer>
      </div>
    </article>
  );
}
