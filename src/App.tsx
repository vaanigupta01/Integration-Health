import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo } from 'react';
import { EventDrawer } from './components/EventDrawer';
import { BulkRunProvider } from './components/IssueActions';
import { IssueDrawer } from './components/IssueDrawer';
import { Header, MobileNav, Sidebar, Toasts, useSidebar } from './components/Shell';
import { liveIssues } from './data/selectors';
import { useRoute } from './lib/router';
import { About } from './pages/About';
import { Activity } from './pages/Activity';
import { Alerts } from './pages/Alerts';
import { Overview } from './pages/Overview';
import { StoreProvider, useStore } from './state/store';
import { UiProvider } from './state/ui';

const TITLES = { overview: 'Overview', activity: 'Activity', alerts: 'Alerts', about: 'About' } as const;

function Layout() {
  const route = useRoute();
  const { prod } = useStore();
  const [sideOpen, setSideOpen] = useSidebar();
  const openIssues = useMemo(() => liveIssues(prod.rows).filter((i) => !i.resolved).length, [prod.rows]);
  useEffect(() => { document.title = `${TITLES[route.page]} · Integration Health`; window.scrollTo({ top: 0 }); }, [route.page]);
  return (
    <div className="flex min-h-screen">
      <Sidebar page={route.page} openIssues={openIssues} open={sideOpen} onToggle={() => setSideOpen((o) => !o)} />
      <div className="min-w-0 flex-1">
        <Header title={TITLES[route.page]} />
        <div className="md:hidden pt-3"><MobileNav page={route.page} /></div>
        <main className="mx-auto w-full max-w-[1480px] px-4 md:px-8 py-6 md:py-8 pb-24">
          <AnimatePresence mode="wait">
            <motion.div key={route.page} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
              {route.page === 'overview' && <Overview />}
              {route.page === 'activity' && <Activity route={route} />}
              {route.page === 'alerts' && <Alerts />}
              {route.page === 'about' && <About />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <EventDrawer />
      <IssueDrawer />
      <Toasts />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <UiProvider>
        <BulkRunProvider>
          <Layout />
        </BulkRunProvider>
      </UiProvider>
    </StoreProvider>
  );
}
