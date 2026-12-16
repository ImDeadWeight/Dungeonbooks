/**
 * @file The top application bar: the tab switch, the campaign menu, then
 * Import, Backup, Characters, Conditions, Spells (the spell and class feature
 * reference), Connect AI and Settings buttons. On desktop it is also the
 * window title bar.
 */
import { Download, Sparkles, Users } from 'lucide-react';
import { hasCustomTitleBar } from '../../platform';
import { exportItems } from '../state/transferActions';
import { useUi } from '../state/uiStore';
import { AiConnectButton } from '../../shell/AiConnect';
import { ImportButton } from '../../transfer/ui/ImportButton';
import { SettingsButton } from '../../shell/Settings';
import { CampaignMenu } from '../../shell/CampaignMenu';
import { TabSwitcher } from '../../shell/TabSwitcher';
import { WindowControls } from '../../shell/WindowControls';
import { HealingIcon } from './common/HealingIcon';

/** Opens the spell and class feature reference, unless it's already the top dialog. */
export function openReference() {
  const { modals, openModal } = useUi.getState();
  if (modals[modals.length - 1]?.type !== 'reference') openModal({ type: 'reference' });
}

/** Decided once at startup: draw window controls and drag regions? */
const customTitleBar = hasCustomTitleBar();

/**
 * App bar. On desktop it doubles as the window title bar: empty areas drag the
 * window (double-click maximizes) and the window buttons sit at the right.
 * Tauri only drags from elements that carry the attribute themselves.
 */
export function TopBar() {
  const openModal = useUi((s) => s.openModal);
  const drag = customTitleBar ? { 'data-tauri-drag-region': true } : {};
  return (
    <header className={`top-bar${customTitleBar ? ' title-bar' : ''}`} {...drag}>
      <TabSwitcher />
      <CampaignMenu />
      <span className="spacer" {...drag} />
      <ImportButton />
      <button title="Save a backup of everything" onClick={() => exportItems({ kind: 'everything' })}>
        <Download size={16} /> Backup
      </button>
      <button onClick={() => openModal({ type: 'characters' })}>
        <Users size={16} /> Characters
      </button>
      <button title="Create and edit conditions" onClick={() => openModal({ type: 'conditions' })}>
        <HealingIcon size={16} /> Conditions
      </button>
      <button title="Look up a spell or class feature (Ctrl+K)" onClick={openReference}>
        <Sparkles size={16} /> Spells
      </button>
      <AiConnectButton />
      <SettingsButton />
      {customTitleBar && <WindowControls />}
    </header>
  );
}
