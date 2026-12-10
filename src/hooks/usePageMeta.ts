import { useEffect } from 'react';

type MetaAttribute = 'name' | 'property';

export interface ExtraMeta {
  attr: MetaAttribute;
  key: string;
  content: string;
}

export interface PageMeta {
  title: string;
  description?: string;
  canonical?: string;
  ogType?: 'website' | 'article';
  ogImage?: string;
  noindex?: boolean;
  extra?: ExtraMeta[];
}

/**
 * Sets this page's title and social/search tags on the tags that already exist
 * in index.html.
 *
 * Why not render <title>/<meta> in the page component? The home page's tags are
 * baked into the HTML shell, and they are the FIRST title/description/canonical
 * in the document. A browser ignores later <title> elements, and search engines
 * faced with two canonicals may ignore both. React 19's metadata hoisting
 * appends new tags; it does not replace the shell's. So the page updates the
 * existing elements in place, and the cleanup puts the previous values back.
 *
 * (The client-guide page worked this out first; this hook is that logic, shared
 * by every page that has its own title — see ClientGuide.tsx.)
 */
export function usePageMeta(meta: PageMeta) {
  // The object is rebuilt on every render, so the serialised form is the dep.
  const serialized = JSON.stringify(meta);

  useEffect(() => {
    const previousTitle = document.title;
    const undo: Array<() => void> = [];

    const apply = (selector: string, tag: 'meta' | 'link', attrs: Record<string, string>) => {
      let existing: Element | null = document.head.querySelector(selector);
      const created = !existing;
      if (!existing) {
        existing = document.createElement(tag);
        document.head.appendChild(existing);
      }
      const el = existing;
      for (const [name, value] of Object.entries(attrs)) {
        const before = el.getAttribute(name);
        el.setAttribute(name, value);
        undo.push(() => {
          if (before === null) el.removeAttribute(name);
          else el.setAttribute(name, before);
        });
      }
      if (created) {
        // Only a tag this hook appended is removed again; the shell's own tags
        // stay in place and are restored attribute by attribute above.
        undo.push(() => el.remove());
      }
    };

    document.title = meta.title;
    undo.push(() => {
      document.title = previousTitle;
    });

    if (meta.description) {
      apply('meta[name="description"]', 'meta', {
        name: 'description',
        content: meta.description,
      });
      apply('meta[property="og:description"]', 'meta', {
        property: 'og:description',
        content: meta.description,
      });
      apply('meta[name="twitter:description"]', 'meta', {
        name: 'twitter:description',
        content: meta.description,
      });
    }

    if (meta.canonical) {
      apply('link[rel="canonical"]', 'link', { rel: 'canonical', href: meta.canonical });
      apply('meta[property="og:url"]', 'meta', { property: 'og:url', content: meta.canonical });
    }

    apply('meta[property="og:title"]', 'meta', { property: 'og:title', content: meta.title });
    apply('meta[name="twitter:title"]', 'meta', { name: 'twitter:title', content: meta.title });
    apply('meta[property="og:type"]', 'meta', {
      property: 'og:type',
      content: meta.ogType ?? 'website',
    });

    if (meta.ogImage) {
      apply('meta[property="og:image"]', 'meta', { property: 'og:image', content: meta.ogImage });
      apply('meta[name="twitter:image"]', 'meta', { name: 'twitter:image', content: meta.ogImage });
    }

    if (meta.noindex) {
      apply('meta[name="robots"]', 'meta', { name: 'robots', content: 'noindex, follow' });
    }

    for (const tag of meta.extra ?? []) {
      apply(`meta[${tag.attr}="${tag.key}"]`, 'meta', {
        [tag.attr]: tag.key,
        content: tag.content,
      });
    }

    return () => {
      for (const fn of undo.reverse()) fn();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serialized]);
}
