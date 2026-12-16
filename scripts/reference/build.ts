/**
 * @file Builds public/reference/ (the spell and class feature reference) from
 * the 5e-bits 5e-database spell and feature files (SRD content only;
 * https://github.com/5e-bits/5e-database). Run from the repo root with the
 * folder holding the downloaded files:
 *
 *   npx vite-node scripts/reference/build.ts -- <folder>
 *
 * where <folder> has 2014/ and 2024/ subfolders, each with 5e-SRD-Spells.json
 * and 5e-SRD-Features.json (src/2014/en and src/2024/en in that repository).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FormatId } from 'campaign-link/formats/formatIds';
import { FIVE_E_BITS_REFERENCE_NOTICE, SRD_5_1_NOTICE, SRD_5_2_1_NOTICE } from '../../src/encounters/domain/compendium/attribution';
import { REFERENCE_FILES, type ReferenceFile } from '../../src/encounters/domain/reference/types';
import { convertFeatures, convertSpell, type Edition, type SrdFeature, type SrdSpell } from './srd5e';

const source = process.argv.slice(2).filter((a) => a !== '--')[0];
if (!source) throw new Error('Give the folder holding 2014/ and 2024/ with 5e-SRD-Spells.json and 5e-SRD-Features.json.');

const builds: { formatId: FormatId; edition: Edition; name: string; notice: string }[] = [
  { formatId: 'dnd5e', edition: '2014', name: 'SRD 5.1', notice: SRD_5_1_NOTICE },
  { formatId: 'dnd5e2024', edition: '2024', name: 'SRD 5.2.1', notice: SRD_5_2_1_NOTICE },
];

const read = <T>(edition: Edition, file: string) => JSON.parse(readFileSync(join(source, edition, `5e-SRD-${file}.json`), 'utf8')) as T[];
const byName = (a: { name: string }, z: { name: string }) => a.name.localeCompare(z.name);

mkdirSync('public/reference', { recursive: true });
for (const b of builds) {
  const file: ReferenceFile = {
    format: 'dungeon-books-reference',
    version: 1,
    formatId: b.formatId,
    source: b.name,
    attribution: `${b.notice} ${FIVE_E_BITS_REFERENCE_NOTICE}`,
    spells: read<SrdSpell>(b.edition, 'Spells').map((s) => convertSpell(s, b.edition)).sort(byName),
    features: convertFeatures(read<SrdFeature>(b.edition, 'Features'), b.edition).sort(byName),
  };
  const out = join('public/reference', REFERENCE_FILES[b.formatId]!);
  writeFileSync(out, JSON.stringify(file));
  const cantrips = file.spells.filter((s) => s.level === 0).length;
  console.log(`${out}: ${file.spells.length} spells (${cantrips} cantrips), ${file.features.length} class features`);
}
