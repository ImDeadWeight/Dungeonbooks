/**
 * @file App updates: asks GitHub Releases whether a newer version is out and
 * installs it. On desktop Tauri's updater downloads it and the app restarts
 * into it; on Android (and ChromeOS) the release's APK is downloaded and
 * handed to Android's installer, which asks first (apkUpdate.ts). A quiet
 * check runs shortly after start; Settings → Updates checks on request. The
 * browser version is always current, so it doesn't check.
 */
import { getVersion } from '@tauri-apps/api/app';
import { relaunch } from '@tauri-apps/plugin-process';
import { check, type Update } from '@tauri-apps/plugin-updater';
import { create } from 'zustand';
import { isMobile, isTauri } from '../platform';
import { canInstall, downloadApk, installApk, isNewer, latestVersion, openInstallSettings } from './apkUpdate';

/** Where an update stands. */
export type UpdateStatus = 'idle' | 'checking' | 'current' | 'available' | 'installing' | 'error';

interface UpdateState {
  status: UpdateStatus;
  /** This copy's version, once known. */
  current: string | null;
  /** The newer version, while one is available or installing. */
  version: string | null;
  /** Download progress (0–1) while installing, if the size is known. */
  progress: number | null;
  /** What went wrong, for the last check or install asked for by hand. */
  error: string | null;
  /** The user closed the notice for this version. */
  dismissed: string | null;
}

export const useUpdates = create<UpdateState>(() => ({
  status: 'idle',
  current: null,
  version: null,
  progress: null,
  error: null,
  dismissed: null,
}));

/** How long after start the quiet check waits, so it doesn't slow loading (ms). */
const FIRST_CHECK_DELAY_MS = 5000;

/** The update found by the last check (the plugin's handle to download it). Desktop only. */
let pending: Update | null = null;

/** The Android app (on a phone, tablet or Chromebook), which updates by installing the release's APK. */
export const isAndroidApp = () => isTauri() && /Android/i.test(navigator.userAgent);

/** This device can update itself: the desktop app, or the Android app. */
export const updatesAvailable = () => isTauri() && (!isMobile() || isAndroidApp());

/** What the install button says: Android asks before installing and then restarts the app itself. */
export const installLabel = () => (isAndroidApp() ? 'Update' : 'Update and restart');

/** Android: the newer version on offer, if any. */
async function checkAndroid(): Promise<string | null> {
  const current = useUpdates.getState().current ?? (await getVersion());
  const latest = await latestVersion();
  return isNewer(latest, current) ? latest : null;
}

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** Looks for a newer version. A quiet check (on start) keeps failures, such as being offline, to itself. */
export async function checkForUpdates({ quiet = false } = {}): Promise<void> {
  if (!updatesAvailable()) return;
  const { status } = useUpdates.getState();
  if (status === 'checking' || status === 'installing') return;
  useUpdates.setState({ status: 'checking', error: null });
  try {
    if (isAndroidApp()) {
      const version = await checkAndroid();
      useUpdates.setState(version ? { status: 'available', version } : { status: 'current', version: null });
      return;
    }
    const found = await check();
    pending = found;
    useUpdates.setState(found ? { status: 'available', version: found.version } : { status: 'current', version: null });
  } catch (err) {
    useUpdates.setState({ status: quiet ? 'idle' : 'error', error: quiet ? null : `Couldn't check for updates: ${message(err)}` });
  }
}

/**
 * Android: downloads the version's APK and hands it to Android, which asks the
 * user, installs it over this app and restarts it. First, if this app may not
 * install apps yet, opens the switch for that and asks to try again.
 */
async function installAndroid(version: string): Promise<void> {
  if (!(await canInstall())) {
    useUpdates.setState({
      status: 'available',
      error: 'Allow Dungeon Books to install apps (the switch that just opened), then come back and choose Update again.',
    });
    await openInstallSettings();
    return;
  }
  await downloadApk(version);
  await installApk();
  // Android shows its confirmation; if the user cancels, the update stays on offer.
  useUpdates.setState({ status: 'available', progress: null });
}

/** Downloads and installs the update found, then restarts into it. */
export async function installUpdate(): Promise<void> {
  if (isAndroidApp()) {
    const { status, version } = useUpdates.getState();
    if (!version || status === 'installing') return;
    useUpdates.setState({ status: 'installing', progress: null, error: null });
    try {
      await installAndroid(version);
    } catch (err) {
      useUpdates.setState({ status: 'available', progress: null, error: `Couldn't install the update: ${message(err)}` });
    }
    return;
  }
  if (!pending || useUpdates.getState().status === 'installing') return;
  useUpdates.setState({ status: 'installing', progress: null, error: null });
  let total = 0;
  let received = 0;
  try {
    await pending.downloadAndInstall((event) => {
      if (event.event === 'Started') total = event.data.contentLength ?? 0;
      else if (event.event === 'Progress') {
        received += event.data.chunkLength;
        if (total) useUpdates.setState({ progress: Math.min(1, received / total) });
      }
    });
    // On Windows the installer closes the app and opens the new one itself; elsewhere, restart here.
    await relaunch();
  } catch (err) {
    useUpdates.setState({ status: 'available', progress: null, error: `Couldn't install the update: ${message(err)}` });
  }
}

/** Hides the notice for the version on offer (Settings → Updates still offers it). */
export const dismissUpdate = () => useUpdates.setState((s) => ({ dismissed: s.version }));

/** In the desktop and Android apps: learns this copy's version, and checks quietly a few seconds after start. */
export function startUpdates(): void {
  if (!updatesAvailable()) return;
  void getVersion().then((current) => useUpdates.setState({ current }));
  setTimeout(() => void checkForUpdates({ quiet: true }), FIRST_CHECK_DELAY_MS);
}
