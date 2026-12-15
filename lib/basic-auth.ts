import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/** Compare fixed-length digests so candidate length does not affect comparison. */
function equalSecret(actual: string, expected: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest();
  return timingSafeEqual(digest(actual), digest(expected));
}

export function validBasicAuthorization(header: string | null, username: string, password: string): boolean {
  if (!header || header.length > 4096 || !/^Basic [A-Za-z0-9+/]+={0,2}$/i.test(header)) return false;
  try {
    const encoded = header.slice(6);
    const bytes = Buffer.from(encoded, 'base64');
    if (bytes.toString('base64') !== encoded) return false;
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const separator = decoded.indexOf(':');
    if (separator < 1) return false;
    const userMatches = equalSecret(decoded.slice(0, separator), username);
    const passwordMatches = equalSecret(decoded.slice(separator + 1), password);
    return userMatches && passwordMatches;
  } catch {
    return false;
  }
}

const sessionLifetimeSeconds = 30 * 24 * 60 * 60;
function sessionMac(expires: string, username: string, password: string): Buffer {
  // Length-delimited username prevents ambiguous credential pairs.
  const key = createHash('sha256').update(`${Buffer.byteLength(username)}:`).update(username).update(password).digest();
  return createHmac('sha256', key).update(`form-session-v1:${expires}`).digest();
}
export function createSession(username: string, password: string, now = Date.now()): string {
  const expires = String(Math.floor(now / 1000) + sessionLifetimeSeconds);
  return `${expires}.${sessionMac(expires, username, password).toString('base64url')}`;
}
export function validSession(token: string | undefined, username: string, password: string, now = Date.now()): boolean {
  if (!token || token.length > 256) return false;
  const match = /^(\d{10,12})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match) return false;
  const expires = Number(match[1]); const current = Math.floor(now / 1000);
  if (!Number.isSafeInteger(expires) || expires <= current || expires > current + sessionLifetimeSeconds) return false;
  const supplied = Buffer.from(match[2], 'base64url'); const expected = sessionMac(match[1], username, password);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}
export const SESSION_MAX_AGE = sessionLifetimeSeconds;
