/**
 * @file Turns the 5e-bits 5e-database spell and class feature files into the
 * reference's entries (src/encounters/domain/reference/types.ts).
 */
import type { FeatureEntry, FeatureSource, SpellEntry } from '../../src/encounters/domain/reference/types';

/** Which ruleset a file is from; the two editions lay their files out differently. */
export type Edition = '2014' | '2024';

/** A spell as 5e-database has it (only the fields used). */
export interface SrdSpell {
  index: string;
  name: string;
  level: number;
  school?: { name: string };
  casting_time?: string;
  range?: string;
  components?: string[];
  material?: string;
  duration?: string;
  concentration?: boolean;
  ritual?: boolean;
  classes?: { name: string }[];
  /** 2014: paragraphs. */
  desc?: string[];
  higher_level?: string[] | string;
  /** 2024: one string. */
  description?: string;
}

/** A class feature as 5e-database has it (only the fields used). */
export interface SrdFeature {
  index: string;
  name: string;
  level?: number | { name?: string };
  class?: { name: string };
  subclass?: { name: string };
  desc?: string[];
  description?: string;
}

/**
 * Tidies rules text: the 2024 data was taken from a PDF, so words broken
 * across lines read "ex- pended" and paragraphs are indented. Paragraphs end
 * up separated by single newlines.
 */
export function cleanText(text: string): string {
  return text
    .replace(/\r/g, '')
    .replace(/([a-z])- ([a-z])/g, '$1$2')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n');
}

/** "V, S, M (a pinch of soot)". */
function components(s: SrdSpell): string {
  const list = s.components ?? [];
  return s.material && list.includes('M') ? `${list.join(', ')} (${s.material.replace(/\.$/, '')})` : list.join(', ');
}

/** Text that is a list of paragraphs in one edition and a string in the other. */
const paragraphs = (v: string[] | string | undefined) => (Array.isArray(v) ? v.join('\n') : (v ?? ''));

/** One spell. */
export function convertSpell(s: SrdSpell, edition: Edition): SpellEntry {
  return {
    id: `srd-${edition}-spell-${s.index}`,
    kind: 'spell',
    name: s.name,
    level: s.level,
    school: s.school?.name ?? '',
    castingTime: s.casting_time ?? '',
    range: s.range ?? '',
    components: components(s),
    // Concentration is its own flag; keep only the length ("1 minute").
    duration: (s.duration ?? '').replace(/^up to /i, s.concentration ? '' : 'Up to ').replace(/^./, (c) => c.toUpperCase()),
    concentration: !!s.concentration,
    ritual: !!s.ritual,
    classes: (s.classes ?? []).map((c) => c.name).sort(),
    text: cleanText(edition === '2014' ? paragraphs(s.desc) : (s.description ?? '')),
    higherLevel: cleanText(paragraphs(s.higher_level)),
  };
}

/**
 * Class features, one entry per distinct rule: a feature several classes
 * share word for word (Ability Score Improvement, Extra Attack) becomes one
 * entry listing every class and level that gets it. The 2014 data's
 * "Path feature"-style rows, which only say a subclass adds something at
 * that level, are left out.
 */
export function convertFeatures(list: SrdFeature[], edition: Edition): FeatureEntry[] {
  const byKey = new Map<string, FeatureEntry>();
  for (const f of list) {
    const subclass = f.subclass?.name ?? '';
    if (!subclass && / feature$/.test(f.name)) continue;
    const text = cleanText(edition === '2014' ? paragraphs(f.desc) : (f.description ?? ''));
    const level = typeof f.level === 'number' ? f.level : Number(String(f.level?.name ?? '').match(/\d+$/)?.[0] ?? 0);
    const key = `${f.name}\u0000${subclass}\u0000${text}`;
    const source: FeatureSource = { className: f.class?.name ?? '', subclass, level };
    const found = byKey.get(key);
    if (found) {
      if (!found.sources.some((x) => x.className === source.className && x.subclass === subclass && x.level === level)) found.sources.push(source);
      continue;
    }
    byKey.set(key, { id: `srd-${edition}-feature-${f.index}`, kind: 'feature', name: f.name, sources: [source], text });
  }
  const features = [...byKey.values()];
  for (const f of features) f.sources.sort((a, b) => a.className.localeCompare(b.className) || a.level - b.level);
  return features;
}
