/**
 * @file The SRD's spells, class features and species traits for the 5e formats: fetched from
 * the app's own files (public/reference/, made by scripts/reference/build.ts)
 * the first time they are needed, so they stay out of the start-up bundle.
 */
import type { FormatId } from 'campaign-link/formats/formatIds';
import { REFERENCE_FILES, type ReferenceFile, type SrdReference } from './types';

/** Formats with built-in spells, class features and species traits. Others have only what the user adds. */
export function hasSrdReference(formatId: FormatId): boolean {
  return formatId in REFERENCE_FILES;
}

/** The format's built-in reference, or an empty one for formats without. */
export async function loadSrdReference(formatId: FormatId): Promise<SrdReference> {
  const name = REFERENCE_FILES[formatId];
  if (!name) return { source: '', attribution: '', spells: [], features: [], traits: [] };
  const response = await fetch(`${import.meta.env.BASE_URL}reference/${name}`);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const file = (await response.json()) as ReferenceFile;
  if (file.format !== 'dungeon-books-reference' || file.formatId !== formatId) throw new Error('the file is not one this version reads');
  const { source, attribution, spells, features, traits } = file;
  return { source, attribution, spells, features, traits: traits ?? [] };
}
