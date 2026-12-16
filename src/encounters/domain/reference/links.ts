/**
 * @file Finds the spells and class features named in stat block text, so the
 * stat block can link them to the reference.
 *
 * A trait or action whose name is a spell or class feature ("Evasion",
 * "Fireball (Recharge 5-6)") links as a whole. In rules text only spell names
 * link, and only where they are unlikely to be ordinary words: anywhere in a
 * spellcasting entry ("At will: light, mage hand"), elsewhere only spells
 * named in more than one word ("magic missile") or capitalized mid-sentence
 * ("casts Shield").
 */
import { nameKey, type ReferenceEntry } from './types';

/** A run of text; `key` (a nameKey) is set when it names reference entries. */
export interface TextSegment {
  text: string;
  key?: string;
}

/** Where the text sits in the stat block (campaign-link's StatBlockTextPlace). */
export type TextPlace = { part: 'entryName' } | { part: 'entryText'; entryName: string };

/** Entry names that are stat block conventions, not one particular rule: never linked. */
const NEVER_LINK = new Set(['spellcasting', 'innate spellcasting', 'multiattack']);

/** The reference entries of one format, indexed for finding names in text. */
export interface LinkIndex {
  /** nameKey → every entry with that name. */
  byName: Map<string, ReferenceEntry[]>;
  /** Matches any spell name, longest first; null when there are no spells. */
  spellPattern: RegExp | null;
}

/** Escapes text for use inside a RegExp. */
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Indexes a format's entries (built-in and custom). */
export function buildLinkIndex(entries: ReferenceEntry[]): LinkIndex {
  const byName = new Map<string, ReferenceEntry[]>();
  for (const e of entries) {
    const key = nameKey(e.name);
    if (!key) continue;
    byName.set(key, [...(byName.get(key) ?? []), e]);
  }
  const spellNames = [...new Set(entries.filter((e) => e.kind === 'spell').map((e) => nameKey(e.name)))]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const spellPattern = spellNames.length
    ? new RegExp(`(?<![\\p{L}\\p{N}'’])(${spellNames.map((n) => escapeRe(n).replace(/ /g, '\\s+')).join('|')})(?![\\p{L}\\p{N}'’])`, 'giu')
    : null;
  return { byName, spellPattern };
}

/**
 * The name key a trait or action name links to, or null. Ignores a trailing
 * note in parentheses ("Fireball (1/Day)", "Rage (3/Day)").
 */
export function entryNameLink(name: string, index: LinkIndex): string | null {
  for (const candidate of [name, name.replace(/\s*\([^)]*\)\s*$/, '')]) {
    const key = nameKey(candidate);
    if (key && !NEVER_LINK.has(key) && index.byName.has(key)) return key;
  }
  return null;
}

/** True for an entry that lists spells, where every spell name counts. */
function isSpellList(entryName: string, text: string): boolean {
  return /spell|cast/i.test(entryName) || /\b(at will|\d+\s*\/\s*day|slots?|cantrips?)\b/i.test(text);
}

/** True when the match starts a sentence (or the text), so its capital letter means nothing. */
function startsSentence(text: string, at: number): boolean {
  const before = text.slice(0, at).trimEnd();
  return before === '' || /[.!?:;]$/.test(before);
}

/** Splits rules text into plain runs and spell names worth linking. */
export function findSpellLinks(text: string, entryName: string, index: LinkIndex): TextSegment[] {
  if (!index.spellPattern || !text) return [{ text }];
  const spellList = isSpellList(entryName, text);
  const segments: TextSegment[] = [];
  let last = 0;
  for (const m of text.matchAll(index.spellPattern)) {
    const at = m.index ?? 0;
    const found = m[0];
    const multiWord = /\s/.test(found);
    const capitalized = /^\p{Lu}/u.test(found) && !startsSentence(text, at);
    if (!spellList && !multiWord && !capitalized) continue;
    if (at > last) segments.push({ text: text.slice(last, at) });
    segments.push({ text: found, key: nameKey(found) });
    last = at + found.length;
  }
  if (last < text.length) segments.push({ text: text.slice(last) });
  return segments;
}

/** Splits stat block text into plain runs and links, for wherever it sits. */
export function findReferenceLinks(text: string, place: TextPlace, index: LinkIndex): TextSegment[] {
  if (place.part === 'entryName') {
    const key = entryNameLink(text, index);
    return [key ? { text, key } : { text }];
  }
  return findSpellLinks(text, place.entryName, index);
}
