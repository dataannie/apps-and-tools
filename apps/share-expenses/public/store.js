/* What this phone keeps: the token it got from the app code. Everything else comes from the server. */
const KEY = 'share-expenses-token';

// Earlier versions kept a token for each group
try { localStorage.removeItem('share-expenses'); localStorage.removeItem('share-expenses-name'); } catch {}

export const token = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
export const setToken = t => { try { t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY); } catch {} };
