import { createHash, timingSafeEqual } from 'node:crypto';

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
