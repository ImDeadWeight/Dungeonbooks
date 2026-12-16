import { beforeEach, describe, expect, it, vi } from 'vitest';

const tauri = vi.hoisted(() => ({
  invoke: vi.fn(),
  save: vi.fn(),
  writeTextFile: vi.fn(),
  readTextFile: vi.fn(),
}));

vi.mock('../platform', () => ({ isTauri: () => true }));
vi.mock('@tauri-apps/api/core', () => ({ invoke: tauri.invoke }));
vi.mock('@tauri-apps/plugin-dialog', () => ({ save: tauri.save, open: vi.fn() }));
vi.mock('@tauri-apps/plugin-fs', () => ({ writeTextFile: tauri.writeTextFile, readTextFile: tauri.readTextFile }));

const { saveFile } = await import('./files');

const TEXT = '{"app":"dungeon-books","campaign":{"name":"Veilstrand"}}';

describe('saveFile under Tauri', () => {
  beforeEach(() => {
    for (const fn of Object.values(tauri)) fn.mockReset();
  });

  it('writes a content:// document (Android, ChromeOS) through the app’s own Android code, not the fs plugin', async () => {
    const uri = 'content://com.android.externalstorage.documents/document/primary%3ADownload%2FVeilstrand.dungeonbooks.json';
    tauri.save.mockResolvedValue(uri);
    await expect(saveFile('Veilstrand.dungeonbooks.json', TEXT)).resolves.toBe(true);
    expect(tauri.invoke).toHaveBeenCalledWith('document_write_text', { uri, text: TEXT });
    expect(tauri.writeTextFile).not.toHaveBeenCalled();
  });

  it('fails when the Android write fails, rather than reporting an empty file as saved', async () => {
    tauri.save.mockResolvedValue('content://provider/document/1');
    tauri.invoke.mockRejectedValue('The saved file has 0 bytes instead of 56');
    await expect(saveFile('x.json', TEXT)).rejects.toBe('The saved file has 0 bytes instead of 56');
  });

  it('writes a desktop path and reads it back', async () => {
    tauri.save.mockResolvedValue('C:\\campaigns\\Veilstrand.dungeonbooks.json');
    tauri.readTextFile.mockResolvedValue(TEXT);
    await expect(saveFile('Veilstrand.dungeonbooks.json', TEXT)).resolves.toBe(true);
    expect(tauri.writeTextFile).toHaveBeenCalledWith('C:\\campaigns\\Veilstrand.dungeonbooks.json', TEXT);
    expect(tauri.invoke).not.toHaveBeenCalled();
  });

  it('fails when the file read back differs from what was written', async () => {
    tauri.save.mockResolvedValue('/home/me/Veilstrand.dungeonbooks.json');
    tauri.readTextFile.mockResolvedValue('');
    await expect(saveFile('Veilstrand.dungeonbooks.json', TEXT)).rejects.toThrow(new RegExp(`0 of ${TEXT.length} characters`));
  });

  it('writes nothing when the user cancels', async () => {
    tauri.save.mockResolvedValue(null);
    await expect(saveFile('x.json', TEXT)).resolves.toBe(false);
    expect(tauri.writeTextFile).not.toHaveBeenCalled();
    expect(tauri.invoke).not.toHaveBeenCalled();
  });
});
