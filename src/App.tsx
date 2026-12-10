import { Suspense, lazy, type ReactNode } from 'react';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import Ticker from './components/Ticker';
import Features from './components/Features';
import ProductTour from './components/ProductTour';
import IndustrySolutions from './components/IndustrySolutions';
import Stats from './components/Stats';
import HowItWorks from './components/HowItWorks';
import Testimonials from './components/Testimonials';
import Pricing from './components/Pricing';
import Changelog from './components/Changelog';
import Download from './components/Download';
import Footer from './components/Footer';
import WhatsAppFloat from './components/WhatsAppFloat';
import { useCanRender3D } from './hooks/useCanRender3D';

const Hero3D = lazy(() => import('./components/Hero3D'));
const Admin = lazy(() => import('./admin/Admin'));
const AdminGate = lazy(() => import('./admin/AdminGate'));
// The client guide page. Lazy, like the 3D hero, so it never sits in the
// first-load bundle of the home page (npm run verify:bundle checks that).
const ClientGuide = lazy(() => import('./pages/ClientGuide'));
// The tutorial video course. Lazy for the same reason: the home page's
// first-load bundle must not grow because of a page most visitors never open.
const Tutorials = lazy(() => import('./pages/Tutorials'));
// The blog and the five industry landing pages. These used to be written but
// never mounted, so /blog and /industry/* quietly served the home page. Lazy
// imports keep them out of the home bundle.
const Blog = lazy(() => import('./pages/Blog'));
const BlogPost = lazy(() => import('./pages/BlogPost'));
const IndustryPage = lazy(() => import('./pages/IndustryPage'));

const LOADING = (what: string) => (
  <div className="container guide-loading">Loading {what}…</div>
);

/** A malformed % sequence in the URL must not crash the whole app. */
function decodePathPart(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function Chrome({ children }: { children: ReactNode }) {
  return (
    <>
      <Navbar />
      <main id="main">{children}</main>
      <Footer />
      <WhatsAppFloat />
    </>
  );
}

export default function App() {
  const canRender3D = useCanRender3D();
  const hash = typeof window !== 'undefined' ? window.location.hash : '';
  const path = typeof window !== 'undefined' ? window.location.pathname : '';

  // Each real page has its own address so the desktop app, the QR code and
  // search results can point straight at it. Vercel rewrites those paths to
  // this shell (see vercel.json); the path checks below pick the page.
  const isGuide = path === '/client-guide' || path.startsWith('/client-guide/');
  const isTutorials = path === '/tutorials' || path.startsWith('/tutorials/');
  const isBlog = path === '/blog' || path.startsWith('/blog/');
  const isIndustry = path.startsWith('/industry/');

  if (isGuide) {
    return (
      <Suspense fallback={LOADING('the client guide')}>
        <ClientGuide />
      </Suspense>
    );
  }

  if (isTutorials) {
    return (
      <Suspense fallback={LOADING('the tutorial videos')}>
        <Tutorials />
      </Suspense>
    );
  }

  if (hash.startsWith('#/admin')) {
    return (
      <Suspense fallback={<AdminGate />}>
        <Admin />
      </Suspense>
    );
  }

  if (isBlog) {
    const slug = decodePathPart(path.replace(/^\/blog\/?/, '').replace(/\/+$/, ''));
    return (
      <Chrome>
        <Suspense fallback={LOADING('the article')}>
          {slug ? <BlogPost slug={slug} /> : <Blog />}
        </Suspense>
      </Chrome>
    );
  }

  if (isIndustry) {
    const id = decodePathPart(path.replace(/^\/industry\/?/, '').replace(/\/+$/, ''));
    return (
      <Chrome>
        <Suspense fallback={LOADING('this industry')}>
          <IndustryPage id={id} />
        </Suspense>
      </Chrome>
    );
  }

  return (
    <Chrome>
      {/* three.js is ~1 MB, so it is only pulled in on devices that can
          actually run it. Everywhere else the hero falls back to a poster. */}
      <Hero scene={canRender3D ? <Hero3D /> : null} />
      <Ticker />
      <Features />
      <ProductTour />
      <IndustrySolutions />
      <Stats />
      <HowItWorks />
      <Testimonials />
      <Pricing />
      <Changelog />
      <Download />
    </Chrome>
  );
}
