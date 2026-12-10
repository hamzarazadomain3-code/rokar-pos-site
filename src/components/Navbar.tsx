import { motion, useScroll, useTransform } from 'framer-motion';
import { useEffect, useState } from 'react';
import { NAV_LINKS, DOWNLOAD_URL, WEB_APP_URL, CONTACT, HAS_WHATSAPP, DOWNLOAD } from '../content';
import Icon from './Icon';
import Logo from './Logo';

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const onHome =
    typeof window === 'undefined' ? true : window.location.pathname === '/';

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const { scrollY } = useScroll();
  const bg = useTransform(
    scrollY,
    [0, 50],
    ['rgba(4, 28, 21, 0.45)', 'rgba(4, 28, 21, 0.94)'],
  );
  const border = useTransform(
    scrollY,
    [0, 50],
    ['rgba(16, 185, 129, 0.1)', 'rgba(16, 185, 129, 0.22)'],
  );

  return (
    <motion.header
      className="nav"
      style={
        // On a page with a light background (blog, industry) the translucent
        // bar from the home hero would blend into the cream and leave the white
        // links at ~1.8:1. Keep it opaque there.
        onHome
          ? { background: bg, borderBottomColor: border }
          : {
              background: 'rgba(4, 28, 21, 0.94)',
              borderBottomColor: 'rgba(16, 185, 129, 0.22)',
            }
      }
    >
      <div className="container nav-inner">
        <a href={onHome ? '#top' : '/'} className="nav-logo" aria-label="Rokar POS Home">
          <Logo src="/logo.png" />
        </a>

        <nav className="nav-links" aria-label="Primary">
          {NAV_LINKS.map((l) => (
            <a key={l.href} href={l.href}>
              {l.label}
            </a>
          ))}
        </nav>

        <div className="nav-actions">
          {HAS_WHATSAPP && (
            <a
              className="btn btn-ghost nav-wa-btn"
              href={CONTACT.whatsapp}
              target="_blank"
              rel="noreferrer"
              title="Chat on WhatsApp"
            >
              <Icon name="whatsapp" size={17} />
              <span>WhatsApp</span>
            </a>
          )}

          <a
            className="btn btn-ghost nav-web-btn"
            href={WEB_APP_URL}
            target="_blank"
            rel="noreferrer"
            title={DOWNLOAD.webTitle}
          >
            <Icon name="window" size={17} />
            <span className="nav-web-full">{DOWNLOAD.webTitle}</span>
            <span className="nav-web-short">Browser</span>
          </a>

          <a
            className="btn btn-primary nav-cta"
            href={DOWNLOAD_URL}
            aria-label="Download Rokar POS"
            title="Download Rokar POS"
          >
            <Icon name="download" size={17} />
            <span>Download</span>
          </a>
        </div>

        <button
          className={`nav-burger ${open ? 'is-open' : ''}`}
          onClick={() => setOpen((v) => !v)}
          aria-label="Toggle menu"
          aria-expanded={open}
          aria-controls="mobile-nav"
        >
          <span />
          <span />
          <span />
        </button>
      </div>

      {open && (
        <div className="nav-mobile" id="mobile-nav">
          {NAV_LINKS.map((l) => (
            <a key={l.href} href={l.href} onClick={() => setOpen(false)}>
              {l.label}
            </a>
          ))}
          <div className="nav-mobile-btns">
            {HAS_WHATSAPP && (
              <a
                className="btn btn-accent"
                href={CONTACT.whatsapp}
                target="_blank"
                rel="noreferrer"
                onClick={() => setOpen(false)}
              >
                <Icon name="whatsapp" size={18} />
                WhatsApp Help &amp; Pricing
              </a>
            )}
            <a
              className="btn btn-ghost"
              href={WEB_APP_URL}
              target="_blank"
              rel="noreferrer"
              onClick={() => setOpen(false)}
            >
              <Icon name="window" size={18} />
              {DOWNLOAD.webTitle}
            </a>
            <a className="btn btn-primary" href={DOWNLOAD_URL} onClick={() => setOpen(false)}>
              <Icon name="download" size={18} />
              Download Rokar POS
            </a>
          </div>
        </div>
      )}
    </motion.header>
  );
}
