/**
 * @file One spell, class feature or species trait: its name, what kind of entry it is, the
 * casting details for a spell, and its rules text. Custom entries get edit
 * and delete buttons.
 */
import { Pencil, Trash2 } from 'lucide-react';
import { featureSourcesLabel, spellDuration, spellSubtitle, traitSourcesLabel, type ReferenceEntry, type SpellEntry } from '../../domain/reference/types';
import { RulesText } from './RulesText';

/** The line under the name: "3rd-level evocation", "Fighter 5 · Ranger 5" or "Dwarf · Elf (Drow)". */
export function entrySubtitle(e: ReferenceEntry): string {
  if (e.kind === 'spell') return spellSubtitle(e);
  return e.kind === 'trait' ? traitSourcesLabel(e.sources) : featureSourcesLabel(e.sources);
}

/** Casting time, range, components, duration and classes. */
function SpellDetails({ spell: s }: { spell: SpellEntry }) {
  const rows: [string, string][] = [
    ['Casting Time', s.castingTime],
    ['Range', s.range],
    ['Components', s.components],
    ['Duration', spellDuration(s)],
    ['Classes', s.classes.join(', ')],
  ];
  return (
    <dl className="spell-details">
      {rows
        .filter(([, v]) => v)
        .map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
    </dl>
  );
}

/** Props for ReferenceEntryView. */
interface Props {
  entry: ReferenceEntry;
  /** Set for the user's own entries. */
  onEdit?: () => void;
  onDelete?: () => void;
  /** Leave out the name (when a heading already shows it). */
  hideName?: boolean;
}

/** A spell, class feature or species trait in full. */
export function ReferenceEntryView({ entry: e, onEdit, onDelete, hideName }: Props) {
  return (
    <article className="reference-entry">
      <div className="row">
        <div className="spacer">
          {!hideName && <h3>{e.name}</h3>}
          <div className="muted reference-subtitle">{entrySubtitle(e)}</div>
        </div>
        {e.kind === 'spell' && e.concentration && <span className="chip" title="Concentration">C</span>}
        {e.kind === 'spell' && e.ritual && <span className="chip" title="Can be cast as a ritual">R</span>}
        {(onEdit || onDelete) && <span className="chip">Custom</span>}
        {onEdit && (
          <button className="icon" title="Edit" onClick={onEdit}>
            <Pencil size={16} />
          </button>
        )}
        {onDelete && (
          <button className="icon" title="Delete" onClick={onDelete}>
            <Trash2 size={16} />
          </button>
        )}
      </div>
      {e.kind === 'spell' && <SpellDetails spell={e} />}
      <RulesText text={e.text} />
      {e.kind === 'spell' && e.higherLevel && (
        <div className="higher-level">
          <strong>{e.level === 0 ? 'Cantrip Upgrade.' : 'At Higher Levels.'}</strong> <RulesText text={e.higherLevel} />
        </div>
      )}
    </article>
  );
}
