"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { PanelSide } from "./tide";

/** A pause this long means the person finished typing. */
export const TYPING_PAUSE_MS = 1500;

export interface Shyness {
  /** The mascot is covering its eyes. */
  covered: boolean;
  /** Something secret is being typed. */
  typing: () => void;
  /** The person left the field, emptied it or sent the form. */
  done: () => void;
}

/** Without a mascot on screen the fields simply have nobody to warn. */
const ShynessContext = createContext<Shyness>({
  covered: false,
  typing: () => {},
  done: () => {},
});

export const ShynessProvider = ShynessContext.Provider;

export function useShyMascot(): Shyness {
  return useContext(ShynessContext);
}

/** Covers the eyes while a secret is typed and uncovers them right after. */
export function useShyness(side: PanelSide): Shyness {
  // Remembering the side uncovers the eyes on its own when the screen changes.
  const [coveredSide, setCoveredSide] = useState<PanelSide | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const done = useCallback(() => {
    clearTimeout(timerRef.current);
    setCoveredSide(null);
  }, []);

  const typing = useCallback(() => {
    clearTimeout(timerRef.current);
    setCoveredSide(side);
    timerRef.current = setTimeout(done, TYPING_PAUSE_MS);
  }, [side, done]);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const covered = coveredSide === side;
  return useMemo(() => ({ covered, typing, done }), [covered, typing, done]);
}
