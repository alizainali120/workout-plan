import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { proxy } from '../proxy';
import { validBasicAuthorization } from '../lib/basic-auth';

const header = (value: string) => `Basic ${Buffer.from(value).toString('base64')}`;
afterEach(() => vi.unstubAllEnvs());
describe('single-owner HTTP Basic gate', () => {
  it('accepts only the configured username and password, including colons in the password', () => {
    expect(validBasicAuthorization(header('owner:strong:password'), 'owner', 'strong:password')).toBe(true);
    expect(validBasicAuthorization(header('owner:wrong'), 'owner', 'strong:password')).toBe(false);
    expect(validBasicAuthorization(header('other:strong:password'), 'owner', 'strong:password')).toBe(false);
    expect(validBasicAuthorization('Bearer token', 'owner', 'strong:password')).toBe(false);
    expect(validBasicAuthorization('Basic !!!!', 'owner', 'strong:password')).toBe(false);
  });
  it('fails closed for missing or partial production configuration', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('BASIC_AUTH_USERNAME', 'owner');
    vi.stubEnv('BASIC_AUTH_PASSWORD', '');
    expect(proxy(new NextRequest('https://example.com/')).status).toBe(503);
  });
  it('challenges unauthorized requests and accepts correct credentials', () => {
    vi.stubEnv('BASIC_AUTH_USERNAME', 'owner');
    vi.stubEnv('BASIC_AUTH_PASSWORD', 'synthetic-password');
    const denied = proxy(new NextRequest('https://example.com/'));
    expect(denied.status).toBe(401);
    expect(denied.headers.get('www-authenticate')).toContain('Basic');
    const allowed = proxy(new NextRequest('https://example.com/', {headers:{authorization:header('owner:synthetic-password')}}));
    expect(allowed.headers.get('x-middleware-next')).toBe('1');
    expect(allowed.headers.get('cache-control')).toBe('private, no-store');
  });
});

import { createSession, validSession } from '../lib/basic-auth';
it('remembers a successful sign-in for 30 days, rejects expiry, tampering and changed credentials',()=>{
 const now=Date.UTC(2026,0,1);const token=createSession('owner','synthetic-password',now);
 expect(validSession(token,'owner','synthetic-password',now)).toBe(true);
 expect(validSession(token,'owner','new-password',now)).toBe(false);
 expect(validSession(token+'x','owner','synthetic-password',now)).toBe(false);
 expect(validSession(token,'owner','synthetic-password',now+30*24*60*60*1000)).toBe(false);
});
it('issues a persistent HttpOnly secure cookie after successful authentication',()=>{
 vi.stubEnv('NODE_ENV','production');vi.stubEnv('BASIC_AUTH_USERNAME','owner');vi.stubEnv('BASIC_AUTH_PASSWORD','synthetic-password');
 const response=proxy(new NextRequest('https://example.com/',{headers:{authorization:header('owner:synthetic-password')}}));
 const cookie=response.headers.get('set-cookie')||'';
 expect(cookie).toContain('HttpOnly');expect(cookie).toContain('Secure');expect(cookie).toContain('Max-Age=2592000');
 const token=response.cookies.get('form_session')?.value;
 const remembered=proxy(new NextRequest('https://example.com/',{headers:{cookie:`form_session=${token}`}}));
 expect(remembered.headers.get('x-middleware-next')).toBe('1');
});
