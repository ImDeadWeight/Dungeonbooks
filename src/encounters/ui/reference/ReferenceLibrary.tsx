/**
 * @file The Spells & Features window: every spell (cantrips included),
 * class feature and species trait of a format, built-in and custom, with search and filters.
 * It doubles as the quick lookup: it opens (Ctrl+K) with the search box
 * focused, and Enter opens the best match. Custom entries can be created,
 * edited and deleted here, like custom conditions.
 */
import { ChevronDown, ChevronRight, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FormatId } from 'campaign-link/formats/formatIds';
import { FORMAT_LIST, getFormat } from 'campaign-link/formats/registry';
import { Select } from 'campaign-link/ui/common/Select';
import type { Id } from '../../domain/ids';
import { classNames, searchReference } from '../../domain/reference/search';
import { hasSrdReference } from '../../domain/reference/srd';
import { KIND_NAMES, MAX_SPELL_LEVEL, nameKey, spellLevelLabel, type ReferenceEntry, type ReferenceKind } from '../../domain/reference/types';
import { useLibrary } from '../../state/libraryStore';
import { useFormatReference, useReference } from '../../state/referenceStore';
import { useUi } from '../../state/uiStore';
import { confirmThen } from '../common/ConfirmDialog';
import { Modal } from '../../../ui/Modal';
import { entrySubtitle, ReferenceEntryView } from './ReferenceEntryView';
import './reference.css';

/** Per tab: its label, its list's plural, the New button and the search box's hint. */
const TABS: { kind: ReferenceKind; label: string; plural: string; newLabel: string; placeholder: string }[] = [
  { kind: 'spell', label: 'Spells', plural: 'spells', newLabel: 'New spell', placeholder: 'Find a spell or cantrip…' },
  { kind: 'feature', label: 'Class features', plural: 'class features', newLabel: 'New feature', placeholder: 'Find a class feature…' },
  { kind: 'trait', label: 'Species traits', plural: 'species traits', newLabel: 'New trait', placeholder: 'Find a species or racial trait…' },
];

/** What the window showed last time, so it reopens where the user left it. */
let last: { formatId: FormatId; kind: ReferenceKind } = { formatId: 'dnd5e', kind: 'spell' };

/** The format to open on: the one asked for, else the open encounter's, else the last one used. */
function startFormat(asked?: FormatId): FormatId {
  if (asked) return asked;
  const { selectedEncounterId } = useUi.getState();
  const encounter = useLibrary.getState().encounters.find((e) => e.id === selectedEncounterId);
  return encounter?.formatId ?? last.formatId;
}

/** Asks before deleting one of the user's entries. */
export function confirmDeleteEntry(e: ReferenceEntry) {
  confirmThen(
    `Delete the custom ${KIND_NAMES[e.kind]} "${e.name}"?`,
    'Delete',
    () => useReference.getState().deleteCustom(e.id),
  );
}

/** One row: name and subtitle; opens to the full entry. */
function EntryRow({ entry, custom, open, onToggle }: { entry: ReferenceEntry; custom: boolean; open: boolean; onToggle: () => void }) {
  const openModal = useUi((s) => s.openModal);
  return (
    <li className={`reference-row${open ? ' open' : ''}`}>
      <button className="reference-row-head" onClick={onToggle} aria-expanded={open}>
        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        <span className="reference-row-name">{entry.name}</span>
        <span className="muted reference-row-sub">{entrySubtitle(entry)}</span>
        {custom && <span className="chip">Custom</span>}
      </button>
      {open && (
        <div className="reference-row-body">
          <ReferenceEntryView
            entry={entry}
            hideName
            {...(custom && {
              onEdit: () => openModal({ type: 'editReference', entryId: entry.id, formatId: last.formatId, kind: entry.kind }),
              onDelete: () => confirmDeleteEntry(entry),
            })}
          />
        </div>
      )}
    </li>
  );
}

/** The Spells & Features window. */
export function ReferenceLibrary({ formatId: askedFormat, kind: askedKind }: { formatId?: FormatId; kind?: ReferenceKind }) {
  const { closeModal, openModal } = useUi.getState();
  const [formatId, setFormatIdState] = useState<FormatId>(() => startFormat(askedFormat));
  const [kind, setKindState] = useState<ReferenceKind>(askedKind ?? last.kind);
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState<number | null>(null);
  const [className, setClassName] = useState<string | null>(null);
  const [openId, setOpenId] = useState<Id | null>(null);
  last = { formatId, kind };

  const ref = useFormatReference(formatId);
  const entries = kind === 'spell' ? ref.spells : kind === 'trait' ? ref.traits : ref.features;
  const tab = TABS.find((t) => t.kind === kind)!;
  const classes = useMemo(() => classNames(entries), [entries]);
  const shown = useMemo(
    () => searchReference(entries, { query, level: kind === 'spell' ? level : null, className }),
    [entries, query, level, className, kind],
  );

  // Changing the format or tab starts the filters over.
  const setFormatId = (f: FormatId) => {
    setFormatIdState(f);
    setClassName(null);
    setOpenId(null);
  };
  const setKind = (k: ReferenceKind) => {
    setKindState(k);
    setClassName(null);
    setLevel(null);
    setOpenId(null);
  };
  // A new search forgets which row was opened by hand.
  const search = (q: string) => {
    setQuery(q);
    setOpenId(null);
  };

  const builtIn = hasSrdReference(formatId);
  return (
    <Modal title="Spells & Features" size="medium" onClose={closeModal}>
      <div className="reference-library">
        <div className="row reference-controls">
          <Select<FormatId>
            value={formatId}
            title="Game format"
            options={FORMAT_LIST.map((f) => ({ value: f.id, label: f.name }))}
            onChange={setFormatId}
          />
          <div className="segmented" role="tablist">
            {TABS.map((t) => (
              <button key={t.kind} role="tab" aria-selected={kind === t.kind} className={kind === t.kind ? 'selected' : ''} onClick={() => setKind(t.kind)}>
                {t.label} <span className="muted">{(t.kind === 'spell' ? ref.spells : t.kind === 'trait' ? ref.traits : ref.features).length}</span>
              </button>
            ))}
          </div>
          <span className="spacer" />
          <button className="primary" onClick={() => openModal({ type: 'editReference', entryId: null, formatId, kind })}>
            <Plus size={16} /> {tab.newLabel}
          </button>
        </div>
        <div className="row reference-controls">
          <label className="picker-search spacer">
            <Search size={16} />
            <input
              autoFocus
              value={query}
              placeholder={tab.placeholder}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && shown[0]) setOpenId(openId === shown[0].id ? '' : shown[0].id);
              }}
            />
          </label>
          {kind === 'spell' && (
            <Select<number>
              value={level ?? -1}
              title="Spell level"
              options={[{ value: -1, label: 'Any level' }, ...Array.from({ length: MAX_SPELL_LEVEL + 1 }, (_, l) => ({ value: l, label: l === 0 ? 'Cantrips' : spellLevelLabel(l) }))]}
              onChange={(v) => setLevel(v < 0 ? null : v)}
            />
          )}
          <Select<string>
            value={className ?? ''}
            title={kind === 'trait' ? 'Species' : 'Class'}
            options={[{ value: '', label: kind === 'trait' ? 'Any species' : 'Any class' }, ...classes.map((c) => ({ value: c, label: c }))]}
            onChange={(v) => setClassName(v || null)}
          />
        </div>

        {!ref.ready ? (
          <p className="muted">Loading…</p>
        ) : shown.length === 0 ? (
          <p className="muted">
            {entries.length === 0
              ? `${getFormat(formatId).name} has no built-in ${tab.plural}. Add your own with ${tab.newLabel}.`
              : 'Nothing matches.'}
          </p>
        ) : (
          <ul className="reference-list">
            {shown.map((e) => {
              // Typing a name exactly opens it, until the user opens or closes a row themselves ('' = closed by hand).
              const open = openId === e.id || (openId === null && e === shown[0] && nameKey(e.name) === nameKey(query));
              return (
                <EntryRow key={e.id} entry={e} custom={ref.customIds.has(e.id)} open={open} onToggle={() => setOpenId(open ? '' : e.id)} />
              );
            })}
          </ul>
        )}
        {builtIn && ref.source && (
          <p className="muted reference-credit">
            Custom entries appear for every {getFormat(formatId).name} character, and stat blocks link to them. Built-in entries come
            from the {ref.source}. {ref.attribution}
          </p>
        )}
      </div>
    </Modal>
  );
}
