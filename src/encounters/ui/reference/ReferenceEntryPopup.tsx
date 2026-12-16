/**
 * @file The popup a stat block link opens: every spell or class feature of
 * the format with that name (Extra Attack is several classes' feature), and
 * a way into the full reference.
 */
import type { FormatId } from 'campaign-link/formats/formatIds';
import { nameKey } from '../../domain/reference/types';
import { useFormatReference } from '../../state/referenceStore';
import { useUi } from '../../state/uiStore';
import { Modal } from '../../../ui/Modal';
import { confirmDeleteEntry } from './ReferenceLibrary';
import { ReferenceEntryView } from './ReferenceEntryView';
import './reference.css';

/** Shows the entries named `nameKey`. */
export function ReferenceEntryPopup({ formatId, nameKey: key }: { formatId: FormatId; nameKey: string }) {
  const { closeModal, openModal } = useUi.getState();
  const ref = useFormatReference(formatId);
  const matches = [...ref.spells, ...ref.features].filter((e) => nameKey(e.name) === key);
  const title = matches[0]?.name ?? 'Reference';

  return (
    <Modal
      title={title}
      size="small"
      onClose={closeModal}
      footer={
        <>
          <button
            onClick={() => {
              closeModal();
              openModal({ type: 'reference', formatId, kind: matches[0]?.kind });
            }}
          >
            All spells & features
          </button>
          <button className="primary" onClick={closeModal}>
            Close
          </button>
        </>
      }
    >
      <div className="reference-popup">
        {!ref.ready ? (
          <p className="muted">Loading…</p>
        ) : matches.length === 0 ? (
          <p className="muted">This is no longer in the reference.</p>
        ) : (
          matches.map((e) => (
            <ReferenceEntryView
              key={e.id}
              entry={e}
              hideName={matches.length === 1}
              {...(ref.customIds.has(e.id) && {
                onEdit: () => openModal({ type: 'editReference', entryId: e.id, formatId, kind: e.kind }),
                onDelete: () => confirmDeleteEntry(e),
              })}
            />
          ))
        )}
      </div>
    </Modal>
  );
}
