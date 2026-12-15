import { NextResponse, type NextRequest } from 'next/server';
import { createSession, SESSION_MAX_AGE, validBasicAuthorization, validSession } from './lib/basic-auth';

export function proxy(request: NextRequest) {
  // This route has its own bearer-token authorization and remains disabled by default.
  if (process.env.HEALTH_AUTO_EXPORT_ENABLED === 'true' && request.nextUrl.pathname === '/api/integrations/health-auto-export') return NextResponse.next();
  const username = process.env.BASIC_AUTH_USERNAME;
  const password = process.env.BASIC_AUTH_PASSWORD;
  if (!username || !password || username.includes(':')) {
    // The local preview can run without credentials; deployed environments fail closed.
    if (process.env.NODE_ENV === 'development' && !username && !password) return NextResponse.next();
    return new NextResponse('Authentication is not configured.', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  const authenticated = validBasicAuthorization(request.headers.get('authorization'), username, password);
  if (!authenticated && !validSession(request.cookies.get('form_session')?.value, username, password)) {
    return new NextResponse('Authentication required.', {
      status: 401,
      headers: { 'WWW-Authenticate': 'Basic realm="Form", charset="UTF-8"', 'Cache-Control': 'no-store' },
    });
  }
  const response = NextResponse.next();
  response.headers.set('Cache-Control', 'private, no-store');
  if (authenticated) response.cookies.set('form_session', createSession(username, password), {httpOnly:true, secure:process.env.NODE_ENV !== 'development', sameSite:'lax', path:'/', maxAge:SESSION_MAX_AGE});
  return response;
}
