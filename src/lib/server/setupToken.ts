import crypto from 'node:crypto';

import type { Cookies } from '@sveltejs/kit';

export const SETUP_COOKIE = 'setup_token';

let setupToken: string | null = null;

/**
 * Creates the token that has to be presented to use the setup page, and prints it to the console.
 * It lives only in memory, so a restart issues a new one.
 */
export function issueSetupToken() {
  if (!setupToken) {
    setupToken = crypto.randomBytes(24).toString('base64url');
  }

  const line = '='.repeat(72);
  console.log(
    `\n${line}\n` +
      `  Initial setup is not complete. Open the setup page with this token:\n\n` +
      `    /setup?token=${setupToken}\n\n` +
      `  The token is valid until setup completes or the server restarts.\n` +
      `${line}\n`
  );
}

export function isSetupTokenValid(token: string | null | undefined) {
  if (!setupToken || !token) {
    return false;
  }

  const expected = Buffer.from(setupToken);
  const given = Buffer.from(token);

  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

export function hasValidSetupCookie(cookies: Cookies) {
  return isSetupTokenValid(cookies.get(SETUP_COOKIE));
}

export function consumeSetupToken(cookies: Cookies) {
  setupToken = null;
  cookies.delete(SETUP_COOKIE, { path: '/' });
}
