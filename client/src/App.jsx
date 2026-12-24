import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './components/Toast';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import RegisterModal from './components/RegisterModal';
import ErrorBoundary from './components/ErrorBoundary';
import Home from './pages/Home';

const lazyRetry = (componentImport) =>
  React.lazy(async () => {
    const refreshedKey = 'opinar_chunk_retry_' + window.location.pathname;
    try {
      return await componentImport();
    } catch (error) {
      if (!sessionStorage.getItem(refreshedKey)) {
        sessionStorage.setItem(refreshedKey, 'true');
        window.location.reload();
        return { default: () => null };
      }
      throw error;
    }
  });

const Polls = lazyRetry(() => import('./pages/Polls'));
const Insights = lazyRetry(() => import('./pages/Insights'));
const Leaders = lazyRetry(() => import('./pages/Leaders'));
const LeaderDetail = lazyRetry(() => import('./pages/LeaderDetail'));
const Admin = lazyRetry(() => import('./pages/Admin'));
const ElectionsHub = lazyRetry(() => import('./pages/ElectionsHub'));
const ElectionYearDetail = lazyRetry(() => import('./pages/ElectionYearDetail'));
const ConstituencyResult = lazyRetry(() => import('./pages/ConstituencyResult'));
const ByElectionDetail = lazyRetry(() => import('./pages/ByElectionDetail'));
const ParliamentHub = lazyRetry(() => import('./pages/ParliamentHub'));
const PrivacyPolicy = lazyRetry(() => import('./pages/PrivacyPolicy'));

const KNOWN_TABS = ['discussions', 'polls', 'insights', 'directory', 'parliament', 'trending', 'admin', 'elections', 'election', 'by-elections', 'privacy-policy'];

function AppContent() {
  const { isRegisterOpen, openRegisterModal, closeRegisterModal } = useAuth();
  const [activeTab, setActiveTab] = useState('discussions');
  const [selectedLeaderSlug, setSelectedLeaderSlug] = useState(null);
  const [selectedInsightSlug, setSelectedInsightSlug] = useState(null);
  const [selectedElection, setSelectedElection] = useState(null);
  const [selectedByElection, setSelectedByElection] = useState(null);
  const [electionCategory, setElectionCategory] = useState('LOK_SABHA');
  const [lastSelectedState, setLastSelectedState] = useState('Maharashtra');
  const [lastSelectedYear, setLastSelectedYear] = useState(2024);
  const [openMapOnElections, setOpenMapOnElections] = useState(false);

  useEffect(() => {
    const parseUrlRoute = () => {
      const path = window.location.pathname.replace(/^\/+/, '').trim();

      const canonicalHref = path ? `https://www.opinar.in/${path}` : 'https://www.opinar.in/';
      let canonicalLink = document.querySelector('link[rel="canonical"]');
      if (!canonicalLink) {
        canonicalLink = document.createElement('link');
        canonicalLink.setAttribute('rel', 'canonical');
        document.head.appendChild(canonicalLink);
      }
      canonicalLink.setAttribute('href', canonicalHref);

      if (!path || path === 'discussions') {
        setActiveTab('discussions');
        setSelectedLeaderSlug(null);
        setSelectedElection(null);
        document.title = 'The Opinar Gazette | Public Voice & Electoral Chronicle';
      } else if (path === 'privacy-policy' || path.startsWith('privacy-policy/')) {
        setActiveTab('privacy-policy');
        setSelectedLeaderSlug(null);
        setSelectedElection(null);
        document.title = 'Privacy Policy & Terms of Service | The Opinar Gazette';
      } else if (path.startsWith('directory/')) {
        const slug = path.split('directory/')[1];
        setSelectedLeaderSlug(slug);
        setActiveTab('leader-detail');
      } else if (path.startsWith('elections/lok-sabha/') || path.startsWith('election/lok-sabha/') || path.startsWith('elections/state/') || path.startsWith('election/state/')) {
        const parts = path.split('/');
        if (parts[1] === 'lok-sabha') {
          setElectionCategory('LOK_SABHA');
          const year = parts[2];
          const stateSlug = parts[3];
          const constituencySlug = parts[4];
          if (constituencySlug) {
            setSelectedElection({ year, stateSlug, constituencySlug, isLS: true });
            setActiveTab('constituency-result');
          } else if (year) {
            setSelectedElection({ year, isLS: true });
            setActiveTab('election-year-detail');
          }
        } else if (parts[1] === 'state') {
          setElectionCategory('ASSEMBLY');
          const stateSlug = parts[2];
          const year = parts[3];
          const constituencySlug = parts[4];
          const state = stateSlug ? stateSlug.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) : null;
          if (state) setLastSelectedState(state);
          if (year) setLastSelectedYear(parseInt(year, 10));
          if (constituencySlug) {
            setSelectedElection({ year, stateSlug, constituencySlug, state, isLS: false });
            setActiveTab('constituency-result');
          } else if (year) {
            setSelectedElection({ year, stateSlug, state, isLS: false });
            setActiveTab('election-year-detail');
          } else {
            setActiveTab('elections');
            setSelectedElection(null);
            setSelectedByElection(null);
          }
        }
      } else if (path.startsWith('by-elections/') || path.startsWith('elections/by-elections/')) {
        const clean = path.replace(/^elections\//, '');
        const parts = clean.split('/');
        const stateSlug = parts[1];
        const constituencySlug = parts[2];
        if (stateSlug && constituencySlug) {
          setSelectedByElection({ stateSlug, constituencySlug });
          setActiveTab('by-election-detail');
        } else {
          setElectionCategory('BY_ELECTION');
          setActiveTab('elections');
          setSelectedElection(null);
          setSelectedByElection(null);
        }
      } else if (
        path === 'elections' ||
        path === 'election' ||
        path === 'election/lok-sabha' ||
        path === 'election/state' ||
        path === 'election/by-elections' ||
        path === 'election/municipal' ||
        path === 'elections/lok-sabha' ||
        path === 'elections/state' ||
        path === 'elections/by-elections' ||
        path === 'elections/municipal' ||
        path === 'municipal' ||
        path === 'municipal-elections' ||
        path === 'by-elections' ||
        path === 'by-election' ||
        path === 'byelections' ||
        path === 'elections/panchayats' ||
        path === 'elections/map' ||
        path === 'election/map' ||
        path === 'panchayats' ||
        path === 'byelection' ||
        path === 'bypolls'
      ) {
        if (path === 'elections/map' || path === 'election/map') setElectionCategory('MAP');
        else if (path.includes('state')) setElectionCategory('ASSEMBLY');
        else if (path.includes('municipal')) setElectionCategory('MUNICIPAL');
        else if (path.includes('panchayat')) setElectionCategory('PANCHAYAT');
        else if (path.includes('by-election') || path.includes('byelection') || path.includes('bypoll')) setElectionCategory('BY_ELECTION');
        else setElectionCategory('LOK_SABHA');
        setOpenMapOnElections(path === 'elections/map' || path === 'election/map');
        setActiveTab('elections');
        setSelectedElection(null);
        setSelectedByElection(null);
      } else if (path === 'parliament' || path.startsWith('parliament/')) {
        setActiveTab('parliament');
        setSelectedLeaderSlug(null);
        setSelectedElection(null);
        setOpenMapOnElections(false);
        document.title = 'Parliament & State Assembly Bills | The Opinar Gazette';
      } else if (path.startsWith('insights/')) {
        const slug = path.split('insights/')[1];
        setSelectedInsightSlug(slug);
        setActiveTab('insights');
        setSelectedLeaderSlug(null);
        setSelectedElection(null);
        document.title = 'Political Dispatch • The Opinar Gazette';
      } else if (KNOWN_TABS.includes(path)) {
        setActiveTab(path);
        setSelectedLeaderSlug(null);
        setSelectedElection(null);
        setSelectedInsightSlug(null);
        document.title = `The Opinar Gazette • ${path.toUpperCase()}`;
      } else {
        setSelectedLeaderSlug(path);
        setActiveTab('leader-detail');
      }
    };

    parseUrlRoute();

    const handlePopState = () => parseUrlRoute();
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleSelectLeader = (leaderIdOrSlug) => {
    const cleanSlug = String(leaderIdOrSlug).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-');
    setSelectedLeaderSlug(cleanSlug);
    setActiveTab('leader-detail');
    window.history.pushState({}, '', `/directory/${cleanSlug}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectByElection = (stateSlug, constituencySlug) => {
    setSelectedByElection({ stateSlug, constituencySlug });
    setActiveTab('by-election-detail');
    window.history.pushState({}, '', `/by-elections/${stateSlug}/${constituencySlug}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToByElections = () => {
    setSelectedByElection(null);
    setElectionCategory('BY_ELECTION');
    setActiveTab('elections');
    window.history.pushState({}, '', '/elections/by-elections');
  };

  const handleTabChange = (tab) => {
    setSelectedLeaderSlug(null);
    setSelectedElection(null);
    setSelectedInsightSlug(null);
    setSelectedByElection(null);
    setActiveTab(tab);
    const newPath = tab === 'discussions' ? '/' : `/${tab}`;
    window.history.pushState({}, '', newPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectYear = (year, isLS = true, state = null) => {
    setSelectedElection({ year, isLS, state });
    setActiveTab('election-year-detail');
    if (isLS) {
      setElectionCategory('LOK_SABHA');
      setLastSelectedYear(year);
      window.history.pushState({}, '', `/elections/lok-sabha/${year}`);
    } else {
      setElectionCategory('ASSEMBLY');
      if (state) setLastSelectedState(state);
      setLastSelectedYear(year);
      const stateSlug = state.replace(/&/g, 'and').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      window.history.pushState({}, '', `/elections/state/${stateSlug}/${year}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackFromElection = () => {
    const isStateAssembly = selectedElection?.isLS === false || electionCategory === 'ASSEMBLY';
    setSelectedElection(null);
    setActiveTab('elections');
    const path = isStateAssembly ? '/elections/state' : '/elections/lok-sabha';
    window.history.pushState({}, '', path);
  };

  const handleSelectConstituency = (year, stateSlug, constituencySlug, isLSParam, stateParam, docIdParam) => {
    const resolvedIsLS = typeof isLSParam === 'boolean' ? isLSParam : (electionCategory !== 'ASSEMBLY');
    setSelectedElection({ year, stateSlug, constituencySlug, isLS: resolvedIsLS, state: stateParam, docId: docIdParam });
    setActiveTab('constituency-result');
    const url = resolvedIsLS
      ? `/elections/lok-sabha/${year}/${stateSlug}/${constituencySlug}`
      : `/elections/state/${stateSlug}/${year}/${constituencySlug}`;
    window.history.pushState({}, '', url);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigatePath = (targetPath) => {
    const cleanTarget = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
    if (window.location.pathname + window.location.search === cleanTarget) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    window.history.pushState({}, '', cleanTarget);
    window.dispatchEvent(new Event('popstate'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--paper-canvas)' }}>
      <Navbar
        activeTab={activeTab}
        electionCategory={electionCategory}
        setActiveTab={handleTabChange}
        onNavigatePath={handleNavigatePath}
        onSelectLeader={handleSelectLeader}
        openRegisterModal={openRegisterModal}
      />

      <main style={{ flex: 1 }}>
        <ErrorBoundary>
          <React.Suspense fallback={<div style={{ padding: '48px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: '12px', letterSpacing: '0.1em' }}>TYPESETTING BROADSHEET EDITION...</div>}>
            {activeTab === 'discussions' && <Home openRegisterModal={openRegisterModal} />}
            {activeTab === 'polls' && <Polls />}
            {activeTab === 'insights' && (
              <Insights
                initialSlug={selectedInsightSlug}
                onSelectSlug={(slug) => {
                  setSelectedInsightSlug(slug);
                  if (slug) {
                    window.history.pushState({}, '', `/insights/${slug}`);
                  } else {
                    window.history.pushState({}, '', `/insights`);
                  }
                }}
              />
            )}
            {activeTab === 'directory' && <Leaders onSelectLeader={handleSelectLeader} />}
            {activeTab === 'parliament' && <ParliamentHub />}
            {activeTab === 'elections' && (
              <ElectionsHub
                onSelectYear={handleSelectYear}
                initialType={electionCategory}
                initialSelectedState={lastSelectedState}
                initialSelectedYear={lastSelectedYear}
                initialMapOpen={openMapOnElections}
                onTypeChange={setElectionCategory}
                onStateChange={setLastSelectedState}
                onYearChange={setLastSelectedYear}
                onSelectConstituency={handleSelectConstituency}
                onSelectByElection={handleSelectByElection}
                onSelectLeader={handleSelectLeader}
              />
            )}

            {activeTab === 'by-election-detail' && selectedByElection && (
              <ByElectionDetail
                stateSlug={selectedByElection.stateSlug}
                constituencySlug={selectedByElection.constituencySlug}
                onBack={handleBackToByElections}
              />
            )}

            {activeTab === 'election-year-detail' && selectedElection?.year && (
              <ElectionYearDetail
                year={selectedElection.year}
                isLS={selectedElection.isLS}
                state={selectedElection.state}
                onBack={handleBackFromElection}
                onSelectConstituency={handleSelectConstituency}
              />
            )}

            {activeTab === 'constituency-result' && selectedElection?.constituencySlug && (
              <ConstituencyResult
                year={selectedElection.year}
                stateSlug={selectedElection.stateSlug}
                constituencySlug={selectedElection.constituencySlug}
                isLS={selectedElection.isLS !== false}
                docId={selectedElection.docId}
                onBack={() => handleSelectYear(selectedElection.year, selectedElection.isLS !== false, selectedElection.state || (selectedElection.stateSlug ? selectedElection.stateSlug.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) : null))}
              />
            )}

            {activeTab === 'leader-detail' && selectedLeaderSlug && (
              <LeaderDetail
                leaderId={selectedLeaderSlug}
                openRegisterModal={openRegisterModal}
                onBack={() => handleTabChange('directory')}
              />
            )}
            {activeTab === 'admin' && <Admin />}
            {activeTab === 'privacy-policy' && <PrivacyPolicy />}
          </React.Suspense>
        </ErrorBoundary>
      </main>

      {!(activeTab === 'elections' && electionCategory === 'MAP') && (
        <Footer onNavigatePath={handleNavigatePath} />
      )}

      <RegisterModal isOpen={isRegisterOpen} onClose={closeRegisterModal} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ToastProvider>
          <AppContent />
        </ToastProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
