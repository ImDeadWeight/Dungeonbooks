/**
 * @file Root layout: top bar, the three panels (sidebar, initiative order,
 * combatant details), plus the dialog host and notices. On a phone the
 * panels take turns filling the screen (see phone.css).
 */
// Before every component's styles, as main.tsx loaded it in the separate app.
import '../styles/layout.css';
import { useEffect } from 'react';
import { useTabs } from '../../bridge/navigation';
import { useUi } from '../state/uiStore';
import { CombatantPanel } from './combatant/CombatantPanel';
import { Notices } from './common/Notices';
import { EncounterView } from './encounter/EncounterView';
import { ModalHost } from './ModalHost';
import { Sidebar } from './sidebar/Sidebar';
import { openReference, TopBar } from './TopBar';
// After every component's styles, so touch mode and the phone layout can override them.
import '../styles/touch.css';
import '../styles/phone.css';

/** The Encounters tab. */
export function App() {
  const sidebarOpen = useUi((s) => !s.sidebarCollapsed);
  const detailsOpen = useUi((s) => s.detailsOpen);
  // Ctrl+K (Cmd+K on a Mac) looks up a spell or class feature from anywhere in
  // this tab. Every tab stays mounted, so ignore the key while another shows.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (useTabs.getState().tab !== 'encounters') return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openReference();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className="app">
      <TopBar />
      <div className={`workspace${sidebarOpen ? ' sidebar-open' : ''}${detailsOpen ? ' details-open' : ''}`}>
        <Sidebar />
        <EncounterView />
        <CombatantPanel />
      </div>
      <ModalHost />
      <Notices />
    </div>
  );
}
