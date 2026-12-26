import { useSyncExternalStore } from 'react';

let loaded = false;
const listeners = new Set<() => void>();

/** Called by the game once its board is up. The loading screen leaves at once, even in the middle of a tip. */
export function finishLoading() {
  loaded = true;
  listeners.forEach((tell) => tell());
}

const listen = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};
export const useLoaded = () => useSyncExternalStore(listen, () => loaded, () => false);
