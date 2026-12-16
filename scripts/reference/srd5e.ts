/**
 * @file Turns the 5e-bits 5e-database spell, class feature, feat and trait
 * files (and Open5e's option lists) into the reference's entries (src/encounters/domain/reference/types.ts).
 */
import type { FeatureEntry, FeatureSource, SpellEntry, TraitEntry, TraitSource } from '../../src/encounters/domain/reference/types';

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

/** A feat as 5e-database's 2024 data has it (only the fields used). */
export interface SrdFeat {
  index: string;
  name: string;
  /** "origin", "general", "fighting-style" or "epic-boon". */
  type: string;
  description: string;
}

/** Every class, for the Epic Boon feats each gets at level 19. */
const CLASSES = ['Barbarian', 'Bard', 'Cleric', 'Druid', 'Fighter', 'Monk', 'Paladin', 'Ranger', 'Rogue', 'Sorcerer', 'Warlock', 'Wizard'];

/** The classes whose Fighting Style feature offers a Fighting Style feat, at that feature's level. */
const FIGHTING_STYLE_CLASSES: [string, number][] = [
  ['Fighter', 1],
  ['Paladin', 2],
  ['Ranger', 2],
];

/**
 * The 2024 feats that class features hand out: the Fighting Style feats
 * (named "Fighting Style: Archery", as the 2014 options are) and the Epic
 * Boons every class gains at level 19. In SRD 5.2.1 these are feats, not
 * class features, so 5e-database keeps them in its feats file; the class
 * features only say "see Feats". Origin and general feats are left out.
 */
export function convertFeats(list: SrdFeat[], edition: Edition): FeatureEntry[] {
  const features: FeatureEntry[] = [];
  for (const f of list) {
    const text = cleanText(f.description);
    if (f.type === 'fighting-style') {
      const sources = FIGHTING_STYLE_CLASSES.map(([className, level]) => ({ className, subclass: '', level }));
      features.push({ id: `srd-${edition}-feat-${f.index}`, kind: 'feature', name: `Fighting Style: ${f.name}`, sources, text });
    } else if (f.type === 'epic-boon') {
      const sources = CLASSES.map((className) => ({ className, subclass: '', level: 19 }));
      features.push({ id: `srd-${edition}-feat-${f.index}`, kind: 'feature', name: f.name, sources, text });
    }
  }
  return features;
}

/** A class as the Open5e v2 API has it (only the fields used). */
export interface Open5eClass {
  name: string;
  features: { name: string; feature_type: string; desc: string; gained_at: { level: number }[] }[];
}

/**
 * The option lists 5e-database's 2024 data leaves out, by Open5e's name for
 * the list: each option becomes an entry named "<prefix>: <option>", as the
 * 2014 data names its Eldritch Invocations and Metamagic, under the feature
 * named `feature` that grants them.
 */
const OPTION_LISTS: Record<string, { prefix: string; feature: string }> = {
  'Eldritch Invocation Options': { prefix: 'Eldritch Invocation', feature: 'Eldritch Invocations' },
  'Metamagic Options': { prefix: 'Metamagic', feature: 'Metamagic' },
};

/** "Devil's Sight" → "devils-sight". */
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/**
 * A class's option lists (Eldritch Invocation options, Metamagic options) from
 * Open5e's SRD 5.2 data, one entry per option. An option is listed at the
 * Warlock level its prerequisite names ("Level 5+ Warlock"), otherwise at the
 * level the class gains the feature that grants it.
 */
export function convertOptionLists(cls: Open5eClass, edition: Edition): FeatureEntry[] {
  const features: FeatureEntry[] = [];
  for (const list of cls.features) {
    const kind = OPTION_LISTS[list.name];
    if (list.feature_type !== 'CLASS_FEATURE_OPTION_LIST' || !kind) continue;
    // The same name also labels a column of the class table, which has no levels.
    const granting = cls.features.find((f) => f.name === kind.feature && f.feature_type === 'CLASS_LEVEL_FEATURE');
    if (!granting?.gained_at.length) throw new Error(`${cls.name} has no ${kind.feature} feature to list its options under`);
    const baseLevel = Math.min(...granting.gained_at.map((g) => g.level));
    // Open5e drops the "### " of a heading now and then (" Subtle Spell"): a short line
    // right before an option's cost or prerequisite line is a heading too.
    const desc = list.desc.replace(/^[ \t]*([^\n#*\s][^\n]{0,40})\n+(?=\*(Cost|Prerequisite):)/gm, '### $1\n\n');
    for (const section of desc.split(/^### /m).slice(1)) {
      const [heading, ...body] = section.split('\n');
      const option = heading.replace(/\*/g, '').trim();
      const text = cleanText(body.join('\n'));
      const prerequisite = text.match(/Prerequisite: Level (\d+)\+/);
      const level = prerequisite ? Number(prerequisite[1]) : baseLevel;
      features.push({
        id: `srd-${edition}-feature-${slug(kind.prefix)}-${slug(option)}`,
        kind: 'feature',
        name: `${kind.prefix}: ${option}`,
        sources: [{ className: cls.name, subclass: '', level }],
        text,
      });
    }
  }
  return features;
}

/** A species trait as 5e-database has it (only the fields used). 2014 calls species races. */
export interface SrdTrait {
  index: string;
  name: string;
  races?: { name: string }[];
  subraces?: { name: string }[];
  species?: { name: string }[];
  subspecies?: { name: string }[];
  /** 2014: a choice's one option ("Draconic Ancestry (Black)"), worded as its parent. */
  parent?: { name: string };
  /** 2024: a lineage's "You know the spell …" line, for a spell the reference has anyway. */
  spells?: unknown[];
  /** 2014: paragraphs. */
  desc?: string[];
  /** 2024: one string. */
  description?: string;
}

/** A subrace or lineage and the species it belongs to (5e-database's Subraces / Subspecies files). */
export interface SrdLineage {
  name: string;
  race?: { name: string };
  species?: { name: string };
}

/**
 * Species traits, one entry per trait. A trait a lineage gives names the
 * lineage ("Elf (Drow)"); 2024's "Elven Lineage: Drow" is shortened to the
 * lineage's own name. Left out: 2014's one-entry-per-dragon copies of
 * Draconic Ancestry, worded as that trait, and 2024's "You know the spell
 * Darkness" lines, whose spells are in the reference already.
 */
export function convertTraits(list: SrdTrait[], lineages: SrdLineage[], edition: Edition): TraitEntry[] {
  const speciesOf = new Map(lineages.map((l) => [l.name, l.race?.name ?? l.species?.name ?? '']));
  const traits: TraitEntry[] = [];
  for (const t of list) {
    if (t.parent || t.spells) continue;
    const sources: TraitSource[] = [];
    const add = (s: TraitSource) => {
      if (s.species && !sources.some((x) => x.species === s.species && x.lineage === s.lineage)) sources.push(s);
    };
    const lineageList = t.subraces ?? t.subspecies ?? [];
    for (const l of lineageList) add({ species: speciesOf.get(l.name) ?? '', lineage: l.name.replace(/^[^:]*:\s*/, '') });
    // A species listed with its lineages means only those lineages have the trait.
    for (const r of t.races ?? t.species ?? []) if (!lineageList.some((l) => speciesOf.get(l.name) === r.name)) add({ species: r.name, lineage: '' });
    sources.sort((a, b) => a.species.localeCompare(b.species) || a.lineage.localeCompare(b.lineage));
    const text = cleanText(edition === '2014' ? paragraphs(t.desc) : (t.description ?? ''));
    traits.push({ id: `srd-${edition}-trait-${t.index}`, kind: 'trait', name: t.name, sources, text });
  }
  return traits;
}
