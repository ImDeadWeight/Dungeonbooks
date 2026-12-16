import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildLinkIndex, findReferenceLinks, type TextSegment } from './links';
import { searchReference } from './search';
import {
  featureSourcesLabel,
  REFERENCE_FILES,
  spellDuration,
  spellSubtitle,
  traitSourcesLabel,
  type ReferenceEntry,
  type ReferenceFile,
} from './types';

/** A built reference file from public/reference/ (tests run from the repo root). */
const file = (name: string) => JSON.parse(readFileSync(`public/reference/${name}`, 'utf8')) as ReferenceFile;
const srd2014 = file(REFERENCE_FILES.dnd5e!);
const srd2024 = file(REFERENCE_FILES.dnd5e2024!);
const all2014: ReferenceEntry[] = [...srd2014.spells, ...srd2014.features];
const index = buildLinkIndex(all2014);

/** The linked words in some segments. */
const links = (segs: TextSegment[]) => segs.filter((s) => s.key).map((s) => s.text);

describe('SRD data', () => {
  it('has every SRD spell, cantrips included, and the class features', () => {
    expect(srd2014.spells.length).toBe(319);
    expect(srd2014.spells.filter((s) => s.level === 0).length).toBe(24);
    expect(srd2024.spells.length).toBe(339);
    expect(srd2024.spells.filter((s) => s.level === 0).length).toBe(27);
    expect(srd2014.features.some((f) => f.name === 'Sneak Attack')).toBe(true);
    expect(srd2024.features.some((f) => f.name === 'Rage')).toBe(true);
  });

  it('has the species traits, each under every species (and lineage) that has it', () => {
    const relentless = srd2014.traits.find((t) => t.name === 'Relentless Endurance')!;
    expect(traitSourcesLabel(relentless.sources)).toBe('Half-Orc');
    expect(srd2014.traits.find((t) => t.name === 'Savage Attacks')).toBeDefined();
    expect(traitSourcesLabel(srd2014.traits.find((t) => t.name === 'Darkvision')!.sources)).toBe('Dwarf · Elf · Gnome · Half-Elf · Half-Orc · Tiefling');
    expect(traitSourcesLabel(srd2014.traits.find((t) => t.name === 'Dwarven Toughness')!.sources)).toBe('Dwarf (Hill Dwarf)');
    expect(traitSourcesLabel(srd2024.traits.find((t) => t.name === 'Relentless Endurance')!.sources)).toBe('Orc');
    expect(traitSourcesLabel(srd2024.traits.find((t) => t.name === 'Darkvision (120 ft.)')!.sources)).toBe('Dwarf · Elf (Drow) · Orc');
  });

  it('leaves out traits that only repeat another trait or name a spell', () => {
    expect(srd2014.traits.some((t) => t.name === 'Draconic Ancestry (Black)')).toBe(false);
    const spellNames = new Set(srd2024.spells.map((s) => s.name));
    expect(srd2024.traits.filter((t) => spellNames.has(t.name))).toEqual([]);
  });

  it('has the 2024 option lists and the feats class features hand out', () => {
    const names = new Set(srd2024.features.map((f) => f.name));
    for (const n of ['Eldritch Invocation: Agonizing Blast', 'Eldritch Invocation: Pact of the Tome', 'Metamagic: Subtle Spell', 'Fighting Style: Archery', 'Boon of Fate']) {
      expect(names.has(n), n).toBe(true);
    }
  });

  it('merges a feature several classes share into one entry', () => {
    const asi = srd2014.features.filter((f) => f.name === 'Ability Score Improvement');
    // 63 rows in the source; a few classes word it differently.
    expect(asi.length).toBeLessThanOrEqual(3);
    expect(asi.reduce((n, f) => n + f.sources.length, 0)).toBeGreaterThan(30);
  });

  it('leaves out the "Path feature" placeholder rows', () => {
    expect(srd2014.features.some((f) => / feature$/.test(f.name) && f.sources.every((s) => !s.subclass))).toBe(false);
  });

  it('joins words the 2024 PDF broke across lines', () => {
    const rage = srd2024.features.find((f) => f.name === 'Rage')!;
    expect(rage.text).toContain('expended');
    expect(rage.text).not.toContain('ex- pended');
  });

  it('has unique ids', () => {
    for (const srd of [srd2014, srd2024]) {
      const ids = [...srd.spells, ...srd.features, ...srd.traits].map((e) => e.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

describe('labels', () => {
  it('describes spells the way the books do', () => {
    expect(spellSubtitle({ level: 3, school: 'Evocation', ritual: false })).toBe('3rd-level evocation');
    expect(spellSubtitle({ level: 0, school: 'Conjuration', ritual: false })).toBe('Conjuration cantrip');
    expect(spellSubtitle({ level: 1, school: 'Divination', ritual: true })).toBe('1st-level divination (ritual)');
    expect(spellDuration({ duration: '1 minute', concentration: true })).toBe('Concentration, up to 1 minute');
    expect(spellDuration({ duration: 'Instantaneous', concentration: false })).toBe('Instantaneous');
  });

  it('lists who gets a feature', () => {
    expect(featureSourcesLabel([{ className: 'Fighter', subclass: '', level: 5 }, { className: 'Ranger', subclass: 'Hunter', level: 3 }])).toBe(
      'Fighter 5 · Ranger 3 (Hunter)',
    );
  });
});

describe('search', () => {
  it('puts exact and prefix matches first', () => {
    const names = searchReference(srd2014.spells, { query: 'fire', level: null, className: null }).map((s) => s.name);
    expect(names[0]).toBe('Fire Bolt');
    expect(names).toContain('Fireball');
    expect(names).toContain('Delayed Blast Fireball');
    expect(names.indexOf('Fireball')).toBeLessThan(names.indexOf('Delayed Blast Fireball'));
  });

  it('filters by level and class', () => {
    const cantrips = searchReference(srd2014.spells, { query: '', level: 0, className: 'Wizard' });
    expect(cantrips.length).toBeGreaterThan(5);
    expect(cantrips.every((s) => s.level === 0 && s.classes.includes('Wizard'))).toBe(true);
    const rogue = searchReference(srd2014.features, { query: '', level: null, className: 'Rogue' });
    expect(rogue.some((f) => f.name === 'Sneak Attack')).toBe(true);
  });
});

describe('stat block links', () => {
  it('links a trait or action named after a spell or feature, ignoring a note in parentheses', () => {
    expect(links(findReferenceLinks('Evasion', { part: 'entryName' }, index))).toEqual(['Evasion']);
    expect(links(findReferenceLinks('Fireball (1/Day)', { part: 'entryName' }, index))).toEqual(['Fireball (1/Day)']);
    expect(links(findReferenceLinks('Bite', { part: 'entryName' }, index))).toEqual([]);
    expect(links(findReferenceLinks('Spellcasting', { part: 'entryName' }, index))).toEqual([]);
  });

  it('links every spell in a spellcasting entry', () => {
    const text = 'Cantrips (at will): fire bolt, light, mage hand\n1st level (4 slots): detect magic, magic missile, shield';
    expect(links(findReferenceLinks(text, { part: 'entryText', entryName: 'Spellcasting' }, index))).toEqual([
      'fire bolt',
      'light',
      'mage hand',
      'detect magic',
      'magic missile',
      'shield',
    ]);
  });

  it('elsewhere skips one-word spell names that are ordinary words', () => {
    const text = 'Light. The creature sheds dim light and can cast Shield as a reaction or magic missile once.';
    expect(links(findReferenceLinks(text, { part: 'entryText', entryName: 'Luminous' }, index))).toEqual(['Shield', 'magic missile']);
  });

  it('keeps the text intact', () => {
    const text = 'At will: fire bolt, prestidigitation.';
    const segs = findReferenceLinks(text, { part: 'entryText', entryName: 'Innate Spellcasting' }, index);
    expect(segs.map((s) => s.text).join('')).toBe(text);
    expect(segs.find((s) => s.text === 'fire bolt')?.key).toBe('fire bolt');
  });

  it("doesn't link part of a longer word", () => {
    expect(links(findReferenceLinks('Spells: commanding wishes', { part: 'entryText', entryName: 'Spellcasting' }, index))).toEqual([]);
  });
});
