// Per-tab session isolation: sessionStorage (never localStorage) keyed by room code.
const key = (code, what) => `mine:${code.toUpperCase()}:${what}`;

export function getSession(code) {
  return sessionStorage.getItem(key(code, 'session'));
}

export function setSession(code, sessionId) {
  sessionStorage.setItem(key(code, 'session'), sessionId);
}

export function getHostToken(code) {
  return sessionStorage.getItem(key(code, 'host'));
}

export function setHostToken(code, token) {
  if (token) sessionStorage.setItem(key(code, 'host'), token);
  else sessionStorage.removeItem(key(code, 'host'));
}

export function clearRoom(code) {
  sessionStorage.removeItem(key(code, 'session'));
  sessionStorage.removeItem(key(code, 'host'));
}
