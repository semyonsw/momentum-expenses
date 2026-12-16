/**
 * `useSettingsHydrated()` — has the settings store finished reading from disk?
 *
 * The root waits on it before drawing the shell (`App.tsx`). `persist`
 * rehydrates ASYNCHRONOUSLY, so for the first frame or two of every launch the
 * store holds its initial values — the default theme, the default window — and a
 * shell drawn from those repaints a moment later in the user's own. (It was
 * written for 3.0's first-launch language picker, which went with Russian in 3.1;
 * the wait is still the right one for everything else the settings decide.)
 *
 * Returns true immediately when hydration has already happened (a remount later
 * in the session), and subscribes otherwise. `onFinishHydration` fires once, and
 * the unsubscribe it returns is the cleanup.
 */

import { useEffect, useState } from 'react';

import {
  onSettingsHydrationFailed,
  settingsHydrationFailed,
  useSettings,
} from '../state/settingsStore';

/** Finished — or failed, which the root must treat as finished: see `settingsStore`. */
const settled = () => useSettings.persist.hasHydrated() || settingsHydrationFailed();

export function useSettingsHydrated(): boolean {
  const [hydrated, setHydrated] = useState(settled);

  useEffect(() => {
    if (hydrated) return;
    // Both, deliberately: the listeners catch a hydration still in flight, and
    // the re-check catches one that finished between render and effect.
    const done = useSettings.persist.onFinishHydration(() => setHydrated(true));
    const failed = onSettingsHydrationFailed(() => setHydrated(true));
    if (settled()) setHydrated(true);
    return () => {
      done();
      failed();
    };
  }, [hydrated]);

  return hydrated;
}
