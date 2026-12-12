import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import './styles/tokens.css';
import './styles/app.css';
import { useWorldSync } from './state/api';
import { useWorld } from './state/world';
import { useSmoothScroll } from './ui/smooth';
import { startWatching } from './ui/watch';
import { AppShell } from './app/AppShell';
import { Workshop } from './app/Workshop';
import { Applications } from './app/Applications';
import { Kids } from './app/Kids';
import { SecondChance } from './app/SecondChance';
import { Privacy } from './app/Privacy';
import { Onboarding } from './app/Onboarding';
import { Landing } from './public/Landing';
import { Give } from './public/Give';
import { GiveThanks } from './public/GiveThanks';

function ScrollReset() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); useWorld.getState().setStep('hero'); useWorld.getState().setFocus(null); }, [pathname]);
  return null;
}

function Root() {
  useWorldSync();
  useSmoothScroll();
  useEffect(() => { startWatching(); useWorld.getState().setReducedMotion(useWorld.getState().reducedMotion); }, []);
  return (
    <>
      <ScrollReset />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/start" element={<Onboarding />} />
        <Route path="/give" element={<Give />} />
        <Route path="/give/thanks" element={<GiveThanks />} />
        <Route path="/app" element={<AppShell />}>
          <Route index element={<Workshop />} />
          <Route path="applications" element={<Applications />} />
          <Route path="kids" element={<Kids />} />
          <Route path="second-chance" element={<SecondChance />} />
          <Route path="privacy" element={<Privacy />} />
        </Route>
        <Route path="*" element={<main className="page"><h1>Not here</h1><p><a href="/">Back to the workshop</a></p></main>} />
      </Routes>
      <Toaster position="bottom-center" toastOptions={{ className: 'toast' }} />
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter><Root /></BrowserRouter></StrictMode>);
