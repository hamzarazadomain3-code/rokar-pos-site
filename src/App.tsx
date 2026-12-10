import { Suspense, lazy } from 'react';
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

export default function App() {
  const canRender3D = useCanRender3D();
  const hash = typeof window !== 'undefined' ? window.location.hash : '';
  // The client guide has its own address (/client-guide/) so the desktop app
  // and the QR code can point straight at it. Vercel rewrites that path to
  // this shell (see vercel.json).
  const path = typeof window !== 'undefined' ? window.location.pathname : '';
  const isGuide = path.startsWith('/client-guide');
  const isTutorials = path.startsWith('/tutorials');

  return (
    <>
      {isGuide ? (
        <Suspense fallback={<div className="container guide-loading">Loading the client guide…</div>}>
          <ClientGuide />
        </Suspense>
      ) : isTutorials ? (
        <Suspense
          fallback={<div className="container guide-loading">Loading the tutorial videos…</div>}
        >
          <Tutorials />
        </Suspense>
      ) : hash.startsWith('#/admin') ? (
        <Suspense fallback={<AdminGate />}>
          <Admin />
        </Suspense>
      ) : (
        <>
          <Navbar />
          <main id="main">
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
          </main>
          <Footer />
          <WhatsAppFloat />
        </>
      )}
    </>
  );
}