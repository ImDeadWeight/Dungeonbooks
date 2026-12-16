/**
 * @file The rules reference: spells (cantrips are level 0) and class
 * features, built in from the SRDs for the 5e formats (public/reference/) or
 * made by the user.
 */
import type { FormatId } from 'campaign-link/formats/formatIds';
import type { Id } from '../ids';

/** A spell, as the reference shows it. */
export interface SpellEntry {
  id: Id;
  kind: 'spell';
  name: string;
  /** 0 for a cantrip, else 1–9. */
  level: number;
  school: string;
  castingTime: string;
  range: string;
  /** "V, S, M (a pinch of soot)". */
  components: string;
  /** How long it lasts; "1 minute" with concentration set reads "Concentration, 1 minute". */
  duration: string;
  concentration: boolean;
  ritual: boolean;
  /** Classes whose spell list has it. */
  classes: string[];
  /** Rules text; paragraphs separated by newlines, **bold** allowed. */
  text: string;
  /** "At Higher Levels" / "Using a Higher-Level Spell Slot"; blank when none. */
  higherLevel: string;
}

/** A class or subclass that grants a feature, and at which level. */
export interface FeatureSource {
  className: string;
  /** Blank for a class's own feature. */
  subclass: string;
  level: number;
}

/** A class feature (Rage, Sneak Attack, Channel Divinity…). */
export interface FeatureEntry {
  id: Id;
  kind: 'feature';
  name: string;
  /** Every class (and subclass) that gets this exact feature. */
  sources: FeatureSource[];
  text: string;
}

/** One entry in the reference. */
export type ReferenceEntry = SpellEntry | FeatureEntry;

/** The two kinds of entry, for tabs and the editor. */
export type ReferenceKind = ReferenceEntry['kind'];

/** A spell or feature the user made; it belongs to one format, like a custom condition. */
export type CustomReferenceEntry = ReferenceEntry & { formatId: FormatId };

/** The built-in part of a format's reference. */
export interface SrdReference {
  /** Which SRD it came from ("SRD 5.1"); blank for formats without built-in entries. */
  source: string;
  /** The licence notice the source requires, shown with its entries. */
  attribution: string;
  spells: SpellEntry[];
  features: FeatureEntry[];
}

/**
 * A reference file: one per format under public/reference/, made by
 * scripts/reference/build.ts.
 */
export interface ReferenceFile extends SrdReference {
  format: 'dungeon-books-reference';
  version: 1;
  formatId: FormatId;
}

/** The formats with built-in spells and class features, and their file under public/reference/. */
export const REFERENCE_FILES: Partial<Record<FormatId, string>> = {
  dnd5e: 'srd-5.1.json',
  dnd5e2024: 'srd-5.2.1.json',
};

/** Highest spell level. */
export const MAX_SPELL_LEVEL = 9;

/** "Cantrip", "1st level", "2nd level"… */
export function spellLevelLabel(level: number): string {
  if (level === 0) return 'Cantrip';
  const suffix = level === 1 ? 'st' : level === 2 ? 'nd' : level === 3 ? 'rd' : 'th';
  return `${level}${suffix} level`;
}

/** The line under a spell's name: "3rd-level evocation (ritual)" or "Evocation cantrip". */
export function spellSubtitle(s: Pick<SpellEntry, 'level' | 'school' | 'ritual'>): string {
  const school = s.school.trim();
  const base =
    s.level === 0
      ? [school, 'cantrip'].filter(Boolean).join(' ')
      : [spellLevelLabel(s.level).replace(' ', '-'), school.toLowerCase()].filter(Boolean).join(' ');
  const text = base.charAt(0).toUpperCase() + base.slice(1);
  return s.ritual ? `${text} (ritual)` : text;
}

/** "Concentration, up to 1 minute", or the duration as it is. */
export function spellDuration(s: Pick<SpellEntry, 'duration' | 'concentration'>): string {
  if (!s.concentration) return s.duration;
  return s.duration ? `Concentration, up to ${s.duration.charAt(0).toLowerCase()}${s.duration.slice(1)}` : 'Concentration';
}

/** "Fighter 1 · Paladin 2 · Ranger 2 (Hunter)". */
export function featureSourcesLabel(sources: FeatureSource[]): string {
  return sources
    .map((s) => `${s.className}${s.level ? ` ${s.level}` : ''}${s.subclass ? ` (${s.subclass})` : ''}`)
    .join(' · ');
}

/** Case- and whitespace-insensitive key for matching names. */
export function nameKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}
