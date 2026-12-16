/**
 * @file Updates on Android (and ChromeOS, which runs the Android app): the
 * release's latest.json says which version is newest; installing downloads
 * that version's APK from the release and hands it to Android's installer,
 * which asks the user first (src-tauri/src/apk_update.rs and the Kotlin
 * ApkUpdatePlugin do the native part).
 */
import { invoke } from '@tauri-apps/api/core';
import { fetch } from '@tauri-apps/plugin-http';

/** The manifest the desktop updater reads too; GitHub serves the newest published release's. */
const LATEST_JSON = 'https://github.com/ImDeadWeight/Dungeonbooks/releases/latest/download/latest.json';

/** "0.3.4" as numbers, or null for anything else. */
function parseVersion(v: string): number[] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v.trim());
  return m ? m.slice(1).map(Number) : null;
}

/** True if `latest` is a newer release version than `current`. */
export function isNewer(latest: string, current: string): boolean {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

/** The newest release's version ("0.3.4"). */
export async function latestVersion(): Promise<string> {
  const response = await fetch(LATEST_JSON, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  const { version } = (await response.json()) as { version?: unknown };
  const v = typeof version === 'string' ? version.trim().replace(/^v/, '') : '';
  if (!parseVersion(v)) throw new Error('The release lists no version');
  return v;
}

/** Whether Android lets this app install apps ("Install unknown apps"). */
export const canInstall = () => invoke<boolean>('apk_update_can_install');

/** Opens Android's "Install unknown apps" switch for this app. */
export const openInstallSettings = () => invoke<void>('apk_update_open_settings');

/** Downloads a version's APK, checking it is Dungeon Books at that version. */
export const downloadApk = (version: string) => invoke<void>('apk_update_download', { version });

/** Hands the downloaded APK to Android, which asks the user before installing it. */
export const installApk = () => invoke<void>('apk_update_install');
