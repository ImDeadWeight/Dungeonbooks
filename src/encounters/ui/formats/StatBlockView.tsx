/**
 * @file Shows a character's stat block using its format's view component,
 * with the spells and class features it names linked to the reference.
 */
import { Fragment, useCallback } from 'react';
import type { StatBlockTextPlace } from 'campaign-link/ui/formats/formatUi';
import { FORMAT_UI } from 'campaign-link/ui/formats/formatUi';
import type { CharacterTemplate } from '../../domain/characters';
import { findReferenceLinks } from '../../domain/reference/links';
import { useLinkIndex } from '../../state/referenceStore';
import { useUi } from '../../state/uiStore';
import '../reference/reference.css';

/** Read-only stat block, or nothing when the character has none. */
export function StatBlockView({ template }: { template: CharacterTemplate }) {
  const index = useLinkIndex(template.formatId);
  const { formatId } = template;

  // Text with each spell or feature name as a link that opens it in a popup.
  const renderText = useCallback(
    (text: string, place: StatBlockTextPlace) =>
      findReferenceLinks(text, place, index).map((seg, i) =>
        seg.key ? (
          <button
            key={i}
            type="button"
            className="ref-link"
            title="Open in the reference"
            onClick={() => useUi.getState().openModal({ type: 'referenceEntry', formatId, nameKey: seg.key! })}
          >
            {seg.text}
          </button>
        ) : (
          <Fragment key={i}>{seg.text}</Fragment>
        ),
      ),
    [index, formatId],
  );

  if (!template.statBlock) return null;
  const { View } = FORMAT_UI[template.formatId];
  return <View statBlock={template.statBlock} kind={template.kind} renderText={renderText} />;
}
