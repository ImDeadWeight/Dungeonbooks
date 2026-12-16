/**
 * @file Reference store: the user's custom spells, class features and species traits (saved
 * to the encounters 'reference' document by persistence.ts) and the built-in SRD entries per
 * format, loaded the first time something asks for them.
 */
import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import type { FormatId } from 'campaign-link/formats/formatIds';
import type { Id } from '../domain/ids';
import { buildLinkIndex, type LinkIndex } from '../domain/reference/links';
import { loadSrdReference } from '../domain/reference/srd';
import { nameKey, type CustomReferenceEntry, type ReferenceEntry, type ReferenceKind, type SrdReference } from '../domain/reference/types';
import { useUi } from './uiStore';

/** Reference data plus its actions. */
interface ReferenceState {
  custom: CustomReferenceEntry[];
  /** Built-in entries per format, once loaded. */
  srd: Partial<Record<FormatId, SrdReference>>;
  /** Replaces the custom entries (on load and after an import). */
  replaceCustom(custom: CustomReferenceEntry[]): void;
  /** Adds a custom entry or updates one (matched by id). */
  saveCustom(e: CustomReferenceEntry): void;
  deleteCustom(id: Id): void;
  /** Loads a format's built-in entries if they aren't loaded yet. */
  ensureSrd(formatId: FormatId): void;
}

/** Formats whose built-in entries are loading, so each loads once. */
const loading = new Set<FormatId>();

/** The reference store hook. */
export const useReference = create<ReferenceState>((set, get) => ({
  custom: [],
  srd: {},
  replaceCustom: (custom) => set({ custom }),
  saveCustom: (e) =>
    set((s) => ({
      custom: s.custom.some((x) => x.id === e.id) ? s.custom.map((x) => (x.id === e.id ? e : x)) : [...s.custom, e],
    })),
  deleteCustom: (id) => set((s) => ({ custom: s.custom.filter((x) => x.id !== id) })),
  ensureSrd(formatId) {
    if (get().srd[formatId] || loading.has(formatId)) return;
    loading.add(formatId);
    loadSrdReference(formatId)
      .then((ref) => set((s) => ({ srd: { ...s.srd, [formatId]: ref } })))
      .catch((err) => useUi.getState().notify('error', `Could not load the spell reference: ${(err as Error).message}`))
      .finally(() => loading.delete(formatId));
  },
}));

/** A format's entries, built-in and custom (custom ones flagged), with whether the built-ins have loaded. */
export interface FormatReference {
  ready: boolean;
  /** "SRD 5.1"; blank for formats without built-in entries. */
  source: string;
  /** The licence notice the built-in entries require. */
  attribution: string;
  spells: ReferenceEntry[];
  features: ReferenceEntry[];
  traits: ReferenceEntry[];
  /** Ids of the user's own entries. */
  customIds: Set<Id>;
}

/** React hook: a format's reference, loading the built-in part on first use. */
export function useFormatReference(formatId: FormatId): FormatReference {
  const srd = useReference((s) => s.srd[formatId]);
  const custom = useReference((s) => s.custom);
  useEffect(() => useReference.getState().ensureSrd(formatId), [formatId]);
  return useMemo(() => {
    const mine = custom.filter((c) => c.formatId === formatId);
    const byName = (a: ReferenceEntry, b: ReferenceEntry) => a.name.localeCompare(b.name);
    return {
      ready: !!srd,
      source: srd?.source ?? '',
      attribution: srd?.attribution ?? '',
      spells: [...(srd?.spells ?? []), ...mine.filter((e) => e.kind === 'spell')].sort(byName),
      features: [...(srd?.features ?? []), ...mine.filter((e) => e.kind === 'feature')].sort(byName),
      traits: [...(srd?.traits ?? []), ...mine.filter((e) => e.kind === 'trait')].sort(byName),
      customIds: new Set(mine.map((e) => e.id)),
    };
  }, [srd, custom, formatId]);
}

/** React hook: the index stat blocks of this format use to find names to link. */
export function useLinkIndex(formatId: FormatId): LinkIndex {
  const ref = useFormatReference(formatId);
  return useMemo(() => buildLinkIndex([...ref.spells, ...ref.features, ...ref.traits]), [ref]);
}

/** True if another custom entry of the format and kind (other than `exceptId`) has this name. */
export function customNameTaken(formatId: FormatId, kind: ReferenceKind, name: string, custom: CustomReferenceEntry[], exceptId?: Id): boolean {
  const key = nameKey(name);
  return custom.some((c) => c.id !== exceptId && c.formatId === formatId && c.kind === kind && nameKey(c.name) === key);
}
