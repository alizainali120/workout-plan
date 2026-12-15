import { NextResponse, type NextRequest } from 'next/server';
import { validBasicAuthorization } from './lib/basic-auth';

export function proxy(request: NextRequest) {
  const username = process.env.BASIC_AUTH_USERNAME;
  const password = process.env.BASIC_AUTH_PASSWORD;
  if (!username || !password || username.includes(':')) {
    // The local preview can run without credentials; deployed environments fail closed.
    if (process.env.NODE_ENV === 'development' && !username && !password) return NextResponse.next();
    return new NextResponse('Authentication is not configured.', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!validBasicAuthorization(request.headers.get('authorization'), username, password)) {
    return new NextResponse('Authentication required.', {
      status: 401,
      headers: { 'WWW-Authenticate': 'Basic realm="Form", charset="UTF-8"', 'Cache-Control': 'no-store' },
    });
  }
  const response = NextResponse.next();
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
