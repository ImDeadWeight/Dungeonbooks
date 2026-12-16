import { describe, expect, it } from 'vitest';
import { convertFeats, convertOptionLists, convertTraits, type Open5eClass } from './srd5e';

describe('convertFeats', () => {
  it('lists Fighting Style feats under the classes that choose one and Epic Boons under every class at 19', () => {
    const features = convertFeats(
      [
        { index: 'archery', name: 'Archery', type: 'fighting-style', description: 'You gain a +2 bonus.' },
        { index: 'boon-of-fate', name: 'Boon of Fate', type: 'epic-boon', description: 'Improve your fate.' },
        { index: 'alert', name: 'Alert', type: 'origin', description: 'Initiative.' },
      ],
      '2024',
    );
    expect(features.map((f) => f.name)).toEqual(['Fighting Style: Archery', 'Boon of Fate']);
    expect(features[0].sources.map((s) => `${s.className} ${s.level}`)).toEqual(['Fighter 1', 'Paladin 2', 'Ranger 2']);
    expect(features[1].sources).toHaveLength(12);
    expect(features[1].sources.every((s) => s.level === 19)).toBe(true);
  });
});

describe('convertOptionLists', () => {
  const warlock: Open5eClass = {
    name: 'Warlock',
    features: [
      { name: 'Eldritch Invocations', feature_type: 'CLASS_TABLE_DATA', desc: '[Column data]', gained_at: [] },
      {
        name: 'Eldritch Invocation Options',
        feature_type: 'CLASS_FEATURE_OPTION_LIST',
        gained_at: [],
        desc: [
          'Eldritch Invocation options appear in alphabetical order.',
          '### Armor of Shadows',
          'You can cast *Mage Armor* on yourself without expending a spell slot.',
          '### **Lessons of the First Ones**',
          '*Prerequisite: Level 2+ Warlock*',
          'You gain an Origin feat.',
          // Open5e sometimes loses a heading's "### ".
          ' Witch Sight',
          '',
          '*Prerequisite: Level 15+ Warlock*',
          'You have Truesight with a range of 30 feet.',
        ].join('\n\n'),
      },
      { name: 'Eldritch Invocations', feature_type: 'CLASS_LEVEL_FEATURE', desc: 'You gain one invocation.', gained_at: [{ level: 1 }] },
    ],
  };

  it('makes one entry per option, at its prerequisite level or the granting feature’s', () => {
    const options = convertOptionLists(warlock, '2024');
    expect(options.map((o) => `${o.name} @${o.sources[0].level}`)).toEqual([
      'Eldritch Invocation: Armor of Shadows @1',
      'Eldritch Invocation: Lessons of the First Ones @2',
      'Eldritch Invocation: Witch Sight @15',
    ]);
    expect(options[0].id).toBe('srd-2024-feature-eldritch-invocation-armor-of-shadows');
    expect(options[0].text).toBe('You can cast *Mage Armor* on yourself without expending a spell slot.');
    expect(options[2].text).toBe('*Prerequisite: Level 15+ Warlock*\nYou have Truesight with a range of 30 feet.');
  });

  it('ignores classes without a known option list', () => {
    expect(convertOptionLists({ name: 'Fighter', features: [] }, '2024')).toEqual([]);
  });
});

describe('convertTraits', () => {
  it('names the lineage a trait belongs to and skips copies and spell lines', () => {
    const traits = convertTraits(
      [
        { index: 'darkvision', name: 'Darkvision (120 ft.)', species: [{ name: 'Dwarf' }, { name: 'Elf' }], subspecies: [{ name: 'Elven Lineage: Drow' }], description: 'You see.' },
        { index: 'relentless-endurance', name: 'Relentless Endurance', species: [{ name: 'Orc' }], description: 'Drop to 1.' },
        { index: 'lineage-spell-darkness', name: 'Darkness', species: [{ name: 'Elf' }], subspecies: [{ name: 'Elven Lineage: Drow' }], spells: [{}], description: 'You know Darkness.' },
        { index: 'draconic-ancestry-black', name: 'Draconic Ancestry (Black)', races: [{ name: 'Dragonborn' }], parent: { name: 'Draconic Ancestry' }, desc: ['Same.'] },
      ],
      [{ name: 'Elven Lineage: Drow', species: { name: 'Elf' } }],
      '2024',
    );
    expect(traits.map((t) => t.name)).toEqual(['Darkvision (120 ft.)', 'Relentless Endurance']);
    // Elf is listed only through its Drow lineage.
    expect(traits[0].sources).toEqual([
      { species: 'Dwarf', lineage: '' },
      { species: 'Elf', lineage: 'Drow' },
    ]);
    expect(traits[1]).toEqual({ id: 'srd-2024-trait-relentless-endurance', kind: 'trait', name: 'Relentless Endurance', sources: [{ species: 'Orc', lineage: '' }], text: 'Drop to 1.' });
  });

  it('lists a 2014 subrace under its race', () => {
    const [t] = convertTraits(
      [{ index: 'dwarven-toughness', name: 'Dwarven Toughness', races: [], subraces: [{ name: 'Hill Dwarf' }], desc: ['More hit points.'] }],
      [{ name: 'Hill Dwarf', race: { name: 'Dwarf' } }],
      '2014',
    );
    expect(t.sources).toEqual([{ species: 'Dwarf', lineage: 'Hill Dwarf' }]);
  });
});
