/**
 * @file Finding entries in the reference: name search (best matches first)
 * and the level and class filters.
 */
import { nameKey, type ReferenceEntry } from './types';

/** Filters for a reference list. */
export interface ReferenceFilter {
  /** Typed text; blank keeps everything. */
  query: string;
  /** Spell level (0 = cantrips), or null for any. Ignored for class features. */
  level: number | null;
  /** Class name (for a species trait, species name), or null for any. */
  className: string | null;
}

/** Every class an entry belongs to; for a species trait, every species that has it. */
export function entryClasses(e: ReferenceEntry): string[] {
  if (e.kind === 'spell') return e.classes;
  if (e.kind === 'trait') return [...new Set(e.sources.map((s) => s.species))];
  return [...new Set(e.sources.map((s) => s.className))];
}

/** Every class (or species) named in the entries, sorted. */
export function classNames(entries: ReferenceEntry[]): string[] {
  return [...new Set(entries.flatMap(entryClasses))].filter(Boolean).sort();
}

/**
 * How well a name matches the query: 0 exact, 1 starts with it, 2 a word
 * starts with it, 3 contains it, 4 found in the rules text; null for no match.
 */
export function matchRank(e: ReferenceEntry, query: string): number | null {
  const q = nameKey(query);
  if (!q) return 3;
  const name = nameKey(e.name);
  if (name === q) return 0;
  if (name.startsWith(q)) return 1;
  if (name.split(/[\s/:'-]+/).some((w) => w.startsWith(q))) return 2;
  if (name.includes(q)) return 3;
  if (q.length >= 3 && e.text.toLowerCase().includes(q)) return 4;
  return null;
}

/** The entries that pass the filter: best name matches first, then by name. */
export function searchReference<T extends ReferenceEntry>(entries: T[], f: ReferenceFilter): T[] {
  const ranked: { e: T; rank: number }[] = [];
  for (const e of entries) {
    if (f.level !== null && e.kind === 'spell' && e.level !== f.level) continue;
    if (f.className && !entryClasses(e).includes(f.className)) continue;
    const rank = matchRank(e, f.query);
    if (rank !== null) ranked.push({ e, rank });
  }
  return ranked.sort((a, b) => a.rank - b.rank || a.e.name.localeCompare(b.e.name)).map((x) => x.e);
}
