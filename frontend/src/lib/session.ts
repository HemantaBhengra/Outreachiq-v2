import { useSyncExternalStore } from "react";

const KEY = "outreachiq.token";
const listeners = new Set<() => void>();

/**
 * Holds the login token. sessionStorage survives a reload and is emptied when
 * the tab closes. Like any browser storage, scripts on this page can read it,
 * so the app never renders untrusted HTML.
 */
export const session = {
  getToken: () => sessionStorage.getItem(KEY),
  setToken(token: string | null) {
    if (token) sessionStorage.setItem(KEY, token);
    else sessionStorage.removeItem(KEY);
    for (const listener of listeners) listener();
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};

export const useIsSignedIn = () => useSyncExternalStore(session.subscribe, session.getToken) !== null;
