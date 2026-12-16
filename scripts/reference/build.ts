/**
 * @file Builds public/reference/ (the spell, class feature and species trait
 * reference) from the 5e-bits 5e-database spell, class feature, feat and trait
 * files (SRD content only; https://github.com/5e-bits/5e-database), plus, for SRD 5.2.1, the
 * Eldritch Invocation and Metamagic options 5e-database lacks, from Open5e's
 * SRD 5.2 class data (https://api.open5e.com). Run from the repo root with
 * the folder holding the downloaded files:
 *
 *   npx vite-node scripts/reference/build.ts -- <folder>
 *
 * where <folder> has 2014/ and 2024/ subfolders, each with 5e-SRD-Spells.json,
 * 5e-SRD-Features.json and 5e-SRD-Traits.json (src/2014/en and src/2024/en in
 * that repository); 2014/ also has 5e-SRD-Subraces.json, 2024/ has
 * 5e-SRD-Subspecies.json, 5e-SRD-Feats.json and open5e/warlock.json and
 * open5e/sorcerer.json (https://api.open5e.com/v2/classes/srd-2024_warlock/
 * and .../srd-2024_sorcerer/).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FormatId } from 'campaign-link/formats/formatIds';
import {
  FIVE_E_BITS_REFERENCE_NOTICE,
  OPEN5E_REFERENCE_NOTICE,
  SRD_5_1_NOTICE,
  SRD_5_2_1_NOTICE,
} from '../../src/encounters/domain/compendium/attribution';
import { REFERENCE_FILES, type FeatureEntry, type ReferenceFile } from '../../src/encounters/domain/reference/types';
import {
  convertFeats,
  convertFeatures,
  convertOptionLists,
  convertSpell,
  convertTraits,
  type Edition,
  type Open5eClass,
  type SrdFeat,
  type SrdFeature,
  type SrdLineage,
  type SrdSpell,
  type SrdTrait,
} from './srd5e';

const source = process.argv.slice(2).filter((a) => a !== '--')[0];
if (!source) throw new Error('Give the folder holding 2014/ and 2024/ with the 5e-database and Open5e files.');

const readJson = <T>(...path: string[]) => JSON.parse(readFileSync(join(source, ...path), 'utf8')) as T;
const read = <T>(edition: Edition, file: string) => readJson<T[]>(edition, `5e-SRD-${file}.json`);

/** SRD 5.2.1's class features beyond 5e-database's features file: the feats they hand out and the option lists. */
function extras2024(): FeatureEntry[] {
  return [
    ...convertFeats(read<SrdFeat>('2024', 'Feats'), '2024'),
    ...['warlock', 'sorcerer'].flatMap((c) => convertOptionLists(readJson<Open5eClass>('2024', 'open5e', `${c}.json`), '2024')),
  ];
}

const builds: { formatId: FormatId; edition: Edition; name: string; notice: string; lineages: string; extras: () => FeatureEntry[] }[] = [
  { formatId: 'dnd5e', edition: '2014', name: 'SRD 5.1', lineages: 'Subraces', notice: `${SRD_5_1_NOTICE} ${FIVE_E_BITS_REFERENCE_NOTICE}`, extras: () => [] },
  {
    formatId: 'dnd5e2024',
    edition: '2024',
    name: 'SRD 5.2.1',
    lineages: 'Subspecies',
    notice: `${SRD_5_2_1_NOTICE} ${FIVE_E_BITS_REFERENCE_NOTICE} ${OPEN5E_REFERENCE_NOTICE}`,
    extras: extras2024,
  },
];

const byName = (a: { name: string }, z: { name: string }) => a.name.localeCompare(z.name);

mkdirSync('public/reference', { recursive: true });
for (const b of builds) {
  const features = [...convertFeatures(read<SrdFeature>(b.edition, 'Features'), b.edition), ...b.extras()];
  const ids = new Set<string>();
  for (const f of features) {
    if (ids.has(f.id)) throw new Error(`Two class features have the id ${f.id}`);
    ids.add(f.id);
  }
  const file: ReferenceFile = {
    format: 'dungeon-books-reference',
    version: 1,
    formatId: b.formatId,
    source: b.name,
    attribution: b.notice,
    spells: read<SrdSpell>(b.edition, 'Spells').map((s) => convertSpell(s, b.edition)).sort(byName),
    features: features.sort(byName),
    traits: convertTraits(read<SrdTrait>(b.edition, 'Traits'), read<SrdLineage>(b.edition, b.lineages), b.edition).sort(byName),
  };
  const out = join('public/reference', REFERENCE_FILES[b.formatId]!);
  writeFileSync(out, JSON.stringify(file));
  const cantrips = file.spells.filter((s) => s.level === 0).length;
  console.log(`${out}: ${file.spells.length} spells (${cantrips} cantrips), ${file.features.length} class features, ${file.traits.length} species traits`);
}
