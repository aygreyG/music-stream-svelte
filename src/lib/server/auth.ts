import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

import { ROLE, type RoleType } from '#lib/shared/consts.ts';

import prisma from './prisma';
import { getServerSettings } from './serverSettings';
import { serverLog } from './utils';

export const AUTH_COOKIE = 'access_token';
const TOKEN_VALID_TIME = 7 * 24 * 60 * 60;
const TOKEN_REFRESH_THRESHOLD = 24 * 60 * 60; // 1 day in seconds

const PASSWORD_MIN_LENGTH = 8;
// bcrypt ignores everything past 72 bytes
const PASSWORD_MAX_BYTES = 72;

const LOGIN_WARN_FAILURES = 5;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_TRACKED = 10_000;

interface JwtPayload {
  id: string;
  username: string;
  /** Matches `User.tokenVersion`, bumping it revokes every issued token. */
  tv?: number;
  exp?: number;
}

// Keyed by username only, behind a reverse proxy the client address may be the proxy's
const loginFailures = new Map<string, { count: number; firstAt: number }>();

/** Logs a warning every `LOGIN_WARN_FAILURES` failed attempts within the window, never blocks. */
export function recordLoginFailure(username: string, clientAddress: string) {
  const key = username.toLowerCase();
  const entry = loginFailures.get(key);
  const now = Date.now();

  if (!entry || now - entry.firstAt > LOGIN_WINDOW_MS) {
    // Re-insert so the Map stays ordered by firstAt
    loginFailures.delete(key);
    loginFailures.set(key, { count: 1, firstAt: now });
  } else {
    entry.count++;

    if (entry.count % LOGIN_WARN_FAILURES === 0) {
      serverLog(
        `${entry.count} failed login attempts for ${JSON.stringify(username.slice(0, 64))} in the last ${LOGIN_WINDOW_MS / 60_000} minutes (last from ${clientAddress})`,
        'warn'
      );
    }
  }

  for (const [k, v] of loginFailures) {
    if (loginFailures.size <= LOGIN_MAX_TRACKED && now - v.firstAt <= LOGIN_WINDOW_MS) break;
    loginFailures.delete(k);
  }
}

export function clearLoginFailures(username: string) {
  loginFailures.delete(username.toLowerCase());
}

/** Returns an error message if the password is not acceptable. */
export function validatePassword(password: string) {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `password must be at least ${PASSWORD_MIN_LENGTH} characters long`;
  }

  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
    return `password must be at most ${PASSWORD_MAX_BYTES} bytes long`;
  }

  return null;
}

/**
 * Returns a same-origin path (pathname + search) for `target`, or null if it points elsewhere
 * or back to the login page.
 */
export function getSafeRedirectPath(target: string | null | undefined, origin: string) {
  if (!target) {
    return null;
  }

  let url: URL;

  try {
    url = new URL(target, origin);
  } catch {
    return null;
  }

  // A pathname like `//evil.com` would be read as a protocol-relative URL
  if (url.origin !== origin || url.pathname === '/login' || url.pathname.startsWith('//')) {
    return null;
  }

  return url.pathname + url.search;
}

function signToken(user: { id: string; username: string; tokenVersion: number }, secret: string) {
  const jwtPayload: JwtPayload = {
    id: user.id,
    username: user.username,
    tv: user.tokenVersion
  };

  const token = jwt.sign(jwtPayload, secret, {
    algorithm: 'HS256',
    expiresIn: TOKEN_VALID_TIME
  });

  return {
    token: 'Bearer ' + token,
    maxAge: TOKEN_VALID_TIME
  };
}

/** Invalidates every token issued for the user. */
export async function revokeUserTokens(userId: string) {
  await prisma.user.update({
    where: { id: userId },
    data: { tokenVersion: { increment: 1 } }
  });
}

export async function login(username: string, password: string) {
  const user = await prisma.user.findUnique({ where: { username } });

  if (!user || !user?.password || !(await bcrypt.compare(password, user.password))) {
    throw new Error('invalid credentials');
  }

  const serverSettings = await getServerSettings();

  if (!serverSettings?.jwtSecret) {
    throw new Error('jwt secret not set');
  }

  return signToken(user, serverSettings.jwtSecret);
}

export async function register(
  email: string,
  password: string,
  passwordRepeat: string,
  username: string,
  role: RoleType = ROLE.USER
) {
  const userWithEmail = await prisma.user.findUnique({ where: { email } });
  const userWithUsername = await prisma.user.findUnique({ where: { username } });

  if (userWithEmail || userWithUsername) {
    throw new Error(`user already exists: ${userWithEmail ? 'email' : 'username'}`);
  }

  if (password != passwordRepeat) {
    throw new Error('passwords must match');
  }

  const passwordError = validatePassword(password);

  if (passwordError) {
    throw new Error(passwordError);
  }

  try {
    const passwordHash = await bcrypt.hash(password, 10);
    return prisma.user.create({ data: { email, password: passwordHash, username, role } });
  } catch {
    throw new Error('something went wrong');
  }
}

export async function validateToken(authCookie: string) {
  const cookieSplit = authCookie.split(' ');

  if (cookieSplit.length < 2) {
    throw new Error('bad token');
  }

  const serverSettings = await getServerSettings();

  if (!serverSettings?.jwtSecret) {
    throw new Error('jwt secret not set');
  }

  const token = cookieSplit[1];
  const payload = jwt.verify(token, serverSettings.jwtSecret, { algorithms: ['HS256'] });

  if (typeof payload === 'string') {
    throw new Error('something went wrong');
  }

  const userInfo = payload as JwtPayload;

  const user = await prisma.user.findFirst({
    where: {
      username: userInfo.username,
      id: userInfo.id
    },
    select: {
      id: true,
      username: true,
      role: true,
      email: true,
      createdAt: true,
      updatedAt: true,
      tokenVersion: true,
      playlists: {
        select: {
          id: true,
          name: true,
          tracks: { select: { trackId: true } }
        },
        orderBy: { createdAt: 'desc' }
      },
      favouriteTracks: {
        select: { trackId: true }
      }
    }
  });

  if (!user) {
    throw new Error('user not found');
  }

  const { tokenVersion, ...signedInUser } = user;

  // Tokens issued before versioning carry no `tv`, they are treated as version 0
  if ((userInfo.tv ?? 0) !== tokenVersion) {
    throw new Error('token revoked');
  }

  let refreshedToken: { token: string; maxAge: number } | null = null;
  if (userInfo.exp) {
    const now = Math.floor(Date.now() / 1000);
    const timeRemaining = userInfo.exp - now;

    if (timeRemaining > 0 && timeRemaining < TOKEN_REFRESH_THRESHOLD) {
      refreshedToken = signToken(
        { id: user.id, username: user.username, tokenVersion },
        serverSettings.jwtSecret
      );
    }
  }

  return { user: signedInUser, refreshedToken };
}
