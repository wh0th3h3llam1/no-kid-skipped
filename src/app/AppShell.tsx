import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { AppHeader } from '../ui/Chrome';
import { ProofDrawer } from './ProofDrawer';
import { DemoControls } from './DemoControls';
import { FocusDrawer } from './FocusDrawer';

export function AppShell() {
  const [proof, setProof] = useState(false);
  return (
    <div className="app-shell">
      <a className="skip" href="#main">Skip to content</a>
      <AppHeader onProof={() => setProof(true)} />
      <Outlet />
      <DemoControls />
      <FocusDrawer />
      <ProofDrawer open={proof} onClose={() => setProof(false)} />
    </div>
  );
}
