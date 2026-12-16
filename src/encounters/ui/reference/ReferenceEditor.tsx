/**
 * @file Create/edit window for a custom spell, class feature or species
 * trait. A spell has its level, school, casting details and classes; a
 * feature its class, subclass and level; a trait its species and lineage.
 * All have rules text.
 */
import { useState } from 'react';
import type { FormatId } from 'campaign-link/formats/formatIds';
import { FORMAT_LIST, getFormat } from 'campaign-link/formats/registry';
import { Select } from 'campaign-link/ui/common/Select';
import { newId, type Id } from '../../domain/ids';
import { sameContent } from '../../domain/transfer/plan';
import {
  KIND_NAMES,
  MAX_SPELL_LEVEL,
  spellLevelLabel,
  type CustomReferenceEntry,
  type FeatureEntry,
  type ReferenceKind,
  type SpellEntry,
  type TraitEntry,
} from '../../domain/reference/types';
import { customNameTaken, useReference } from '../../state/referenceStore';
import { useUi } from '../../state/uiStore';
import { Modal } from '../../../ui/Modal';
import { closeUnlessDirty } from '../common/unsavedChanges';
import './reference.css';

/** The spell schools, offered as suggestions. */
const SCHOOLS = ['Abjuration', 'Conjuration', 'Divination', 'Enchantment', 'Evocation', 'Illusion', 'Necromancy', 'Transmutation'];

/** Everything the form edits; every kind's fields, so switching kind loses nothing. */
interface Values {
  kind: ReferenceKind;
  formatId: FormatId;
  name: string;
  text: string;
  // Spell
  level: number;
  school: string;
  castingTime: string;
  range: string;
  components: string;
  duration: string;
  concentration: boolean;
  ritual: boolean;
  /** Comma-separated. */
  classes: string;
  higherLevel: string;
  // Feature
  className: string;
  subclass: string;
  featureLevel: number;
  // Trait
  species: string;
  lineage: string;
}

/** The form's values for an existing entry, or a blank one. */
function toValues(e: CustomReferenceEntry | undefined, formatId: FormatId, kind: ReferenceKind): Values {
  const blank: Values = {
    kind,
    formatId,
    name: '',
    text: '',
    level: 1,
    school: '',
    castingTime: '1 action',
    range: '',
    components: '',
    duration: 'Instantaneous',
    concentration: false,
    ritual: false,
    classes: '',
    higherLevel: '',
    className: '',
    subclass: '',
    featureLevel: 1,
    species: '',
    lineage: '',
  };
  if (!e) return blank;
  const common = { ...blank, kind: e.kind, formatId: e.formatId, name: e.name, text: e.text };
  if (e.kind === 'spell') return { ...common, ...e, classes: e.classes.join(', ') };
  if (e.kind === 'trait') return { ...common, species: e.sources[0]?.species ?? '', lineage: e.sources[0]?.lineage ?? '' };
  const s = e.sources[0];
  return { ...common, className: s?.className ?? '', subclass: s?.subclass ?? '', featureLevel: s?.level ?? 1 };
}

/** The entry the form describes. */
function fromValues(v: Values, id: Id): CustomReferenceEntry {
  const base = { id, formatId: v.formatId, name: v.name.trim(), text: v.text.trim() };
  if (v.kind === 'spell') {
    const spell: SpellEntry = {
      ...base,
      kind: 'spell',
      level: v.level,
      school: v.school.trim(),
      castingTime: v.castingTime.trim(),
      range: v.range.trim(),
      components: v.components.trim(),
      duration: v.duration.trim(),
      concentration: v.concentration,
      ritual: v.ritual,
      classes: v.classes.split(',').map((c) => c.trim()).filter(Boolean),
      higherLevel: v.higherLevel.trim(),
    };
    return { ...spell, formatId: v.formatId };
  }
  if (v.kind === 'trait') {
    const trait: TraitEntry = {
      ...base,
      kind: 'trait',
      sources: v.species.trim() ? [{ species: v.species.trim(), lineage: v.lineage.trim() }] : [],
    };
    return { ...trait, formatId: v.formatId };
  }
  const feature: FeatureEntry = {
    ...base,
    kind: 'feature',
    sources: v.className.trim() ? [{ className: v.className.trim(), subclass: v.subclass.trim(), level: v.featureLevel }] : [],
  };
  return { ...feature, formatId: v.formatId };
}

/** Create a custom entry (entryId null) or edit one. */
export function ReferenceEditor({ entryId, formatId, kind }: { entryId: Id | null; formatId: FormatId; kind: ReferenceKind }) {
  const custom = useReference((s) => s.custom);
  const existing = custom.find((e) => e.id === entryId);
  const closeModal = useUi((s) => s.closeModal);
  const [initial] = useState(() => toValues(existing, formatId, kind));
  const [v, setValues] = useState<Values>(initial);
  // set(): merge a partial change.
  const set = (p: Partial<Values>) => setValues((prev) => ({ ...prev, ...p }));

  const dirty = !sameContent(v, initial);
  const cancel = () => closeUnlessDirty(dirty, closeModal);
  const name = v.name.trim();
  const what = KIND_NAMES[v.kind];
  const nameError =
    name && customNameTaken(v.formatId, v.kind, name, custom, existing?.id)
      ? `You already have a ${what} called "${name}" for ${getFormat(v.formatId).name}.`
      : undefined;
  const valid = !!name && !nameError;

  const save = () => {
    if (!valid) return;
    useReference.getState().saveCustom(fromValues(v, existing?.id ?? newId()));
    closeModal();
  };

  return (
    <Modal
      title={existing ? `Edit ${what}` : `New ${what}`}
      size="medium"
      onClose={cancel}
      footer={
        <>
          <button onClick={cancel}>Cancel</button>
          <button className="primary" disabled={!valid} onClick={save}>
            Save {what}
          </button>
        </>
      }
    >
      <div className="reference-editor">
        <div className="row">
          <label className="field spacer">
            Format
            {existing ? (
              <input value={getFormat(v.formatId).name} disabled />
            ) : (
              <Select<FormatId> value={v.formatId} options={FORMAT_LIST.map((f) => ({ value: f.id, label: f.name }))} onChange={(formatId) => set({ formatId })} />
            )}
          </label>
          <label className="field spacer">
            Kind
            {existing ? (
              <input value={what} disabled />
            ) : (
              <Select<ReferenceKind>
                value={v.kind}
                options={[
                  { value: 'spell', label: 'Spell or cantrip' },
                  { value: 'feature', label: 'Class feature' },
                  { value: 'trait', label: 'Species trait' },
                ]}
                onChange={(k) => set({ kind: k })}
              />
            )}
          </label>
        </div>
        <label className="field">
          Name
          <input autoFocus value={v.name} onChange={(e) => set({ name: e.target.value })} />
          {nameError && <span className="field-error">{nameError}</span>}
        </label>

        {v.kind === 'spell' ? (
          <>
            <div className="row">
              <label className="field">
                Level
                <Select<number>
                  value={v.level}
                  options={Array.from({ length: MAX_SPELL_LEVEL + 1 }, (_, l) => ({ value: l, label: spellLevelLabel(l) }))}
                  onChange={(level) => set({ level })}
                />
              </label>
              <label className="field spacer">
                School
                <input list="spell-schools" value={v.school} onChange={(e) => set({ school: e.target.value })} />
                <datalist id="spell-schools">
                  {SCHOOLS.map((s) => <option key={s} value={s} />)}
                </datalist>
              </label>
            </div>
            <div className="row">
              <label className="field spacer">
                Casting time
                <input value={v.castingTime} onChange={(e) => set({ castingTime: e.target.value })} />
              </label>
              <label className="field spacer">
                Range
                <input placeholder="60 feet" value={v.range} onChange={(e) => set({ range: e.target.value })} />
              </label>
            </div>
            <div className="row">
              <label className="field spacer">
                Components
                <input placeholder="V, S, M (a pinch of ash)" value={v.components} onChange={(e) => set({ components: e.target.value })} />
              </label>
              <label className="field spacer">
                Duration
                <input placeholder="1 minute" value={v.duration} onChange={(e) => set({ duration: e.target.value })} />
              </label>
            </div>
            <div className="row">
              <label className="inline">
                <input type="checkbox" checked={v.concentration} onChange={(e) => set({ concentration: e.target.checked })} />
                Concentration
              </label>
              <label className="inline">
                <input type="checkbox" checked={v.ritual} onChange={(e) => set({ ritual: e.target.checked })} />
                Ritual
              </label>
            </div>
            <label className="field">
              Classes
              <input placeholder="Sorcerer, Wizard" value={v.classes} onChange={(e) => set({ classes: e.target.value })} />
            </label>
          </>
        ) : v.kind === 'trait' ? (
          <div className="row">
            <label className="field spacer">
              Species
              <input placeholder="Half-Orc" value={v.species} onChange={(e) => set({ species: e.target.value })} />
            </label>
            <label className="field spacer">
              Subrace or lineage
              <input placeholder="Optional" value={v.lineage} onChange={(e) => set({ lineage: e.target.value })} />
            </label>
          </div>
        ) : (
          <div className="row">
            <label className="field spacer">
              Class
              <input placeholder="Fighter" value={v.className} onChange={(e) => set({ className: e.target.value })} />
            </label>
            <label className="field spacer">
              Subclass
              <input placeholder="Optional" value={v.subclass} onChange={(e) => set({ subclass: e.target.value })} />
            </label>
            <label className="field">
              Level
              <input
                type="number"
                min={1}
                max={20}
                value={v.featureLevel}
                onChange={(e) => set({ featureLevel: Math.min(20, Math.max(1, Math.round(Number(e.target.value) || 1))) })}
              />
            </label>
          </div>
        )}

        <label className="field">
          Rules text
          <textarea
            rows={8}
            placeholder="One paragraph per line. **Bold**, *italic* and lines starting with - (a list) are shown as such."
            value={v.text}
            onChange={(e) => set({ text: e.target.value })}
          />
        </label>
        {v.kind === 'spell' && (
          <label className="field">
            {v.level === 0 ? 'Cantrip upgrade' : 'At higher levels'}
            <textarea rows={2} value={v.higherLevel} onChange={(e) => set({ higherLevel: e.target.value })} />
          </label>
        )}
      </div>
    </Modal>
  );
}
