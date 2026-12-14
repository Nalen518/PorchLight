"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { isoDate } from "./dates.ts";
import { seed } from "./seed.ts";
import * as T from "./state.ts";
import { CareState, type Decision, type DoseStatus, type ExtractResponse, type Med, type Settings, type Slot } from "./types.ts";

export { isoDate } from "./dates.ts";
export { SLOTS, type DoseStatus, type Slot } from "./types.ts";

type Actions = {
  /** Set when saved data failed the schema and the seed was loaded instead; the UI shows a toast once. */
  restoredFromSeed: boolean;
  setDoseStatus: (medId: string, date: string, slot: Slot, status: DoseStatus, reason?: string) => void;
  createDischargeDraft: (source: "text" | "photo", sourceText: string | null, res: ExtractResponse) => string;
  decideLine: (dischargeId: string, lineId: string, decision: Decision, edits?: T.LineEdits) => void;
  applyDischarge: (dischargeId: string) => void;
  markRefill: (medId: string, kind: "ordered" | "pickedUp") => void;
  undoRefill: (prev: Pick<Med, "id" | "lastFilledOn" | "refillStatus" | "orderedOn">) => void;
  applySettings: (patch: { refillLeadDays?: number; slots?: Partial<Settings["slots"]> }) => void;
  resetDemo: () => void;
};

const now = () => new Date().toISOString();
const DATA_KEYS = CareState.keyof().options;
const dataOf = (s: CareState & Actions) => Object.fromEntries(DATA_KEYS.map((k) => [k, s[k]])) as CareState;

export const useCareStore = create<CareState & Actions>()(
  persist(
    (set, get) => {
      const run = (fn: (s: CareState) => CareState) => set(fn(dataOf(get())));
      return {
        ...seed(isoDate()),
        restoredFromSeed: false,
        setDoseStatus: (medId, date, slot, status, reason) => run((s) => T.setDoseStatus(s, medId, date, slot, status, now(), reason)),
        createDischargeDraft: (source, sourceText, res) => {
          const id = crypto.randomUUID();
          run((s) => T.createDischargeDraft(s, source, sourceText, res, id, now()));
          return id;
        },
        decideLine: (dischargeId, lineId, decision, edits) => run((s) => T.decideLine(s, dischargeId, lineId, decision, edits)),
        applyDischarge: (dischargeId) => run((s) => T.applyDischarge(s, dischargeId, isoDate(), now())),
        markRefill: (medId, kind) => run((s) => T.markRefill(s, medId, kind, isoDate())),
        undoRefill: (prev) => run((s) => T.undoRefill(s, prev)),
        applySettings: (patch) => run((s) => T.applySettings(s, patch)),
        resetDemo: () => set({ ...seed(isoDate()), restoredFromSeed: false }),
      };
    },
    {
      name: "careloop:v1", // kept from the old product name: renaming the key would wipe every browser's saved data
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => dataOf(s),
      // Saved data that fails the schema is dropped for the seed (API_CONTRACT §5).
      merge: (saved, current) => {
        if (saved == null) return current;
        const ok = CareState.safeParse(saved);
        return ok.success ? { ...current, ...ok.data } : { ...current, restoredFromSeed: true };
      },
    },
  ),
);

// localStorage hydration is synchronous, so this runs after it. Saving the seed now stops the bad copy
// (and its toast) from coming back on every load.
if (useCareStore.getState().restoredFromSeed) useCareStore.setState({});
