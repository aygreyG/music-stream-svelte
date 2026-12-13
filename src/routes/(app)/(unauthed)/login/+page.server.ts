import { fail, redirect } from '@sveltejs/kit';

import {
  AUTH_COOKIE,
  clearLoginFailures,
  getSafeRedirectPath,
  login,
  recordLoginFailure
} from '#lib/server/auth.ts';

export const load = ({ request, url }) => {
  const target = url.searchParams.get('redirect_to') || request.headers.get('referer');
  const redirectPath = getSafeRedirectPath(target, url.origin);

  return {
    redirectTo: redirectPath ? encodeURIComponent(redirectPath) : null,
    title: 'Login'
  };
};

export const actions = {
  default: async ({ request, cookies, url, getClientAddress }) => {
    const form = await request.formData();

    const username = form.get('username')?.toString();
    const password = form.get('password')?.toString();

    if (!username || !password) {
      return fail(401, {
        error: 'username and password are required'
      });
    }

    try {
      const data = await login(username, password);

      cookies.set(AUTH_COOKIE, data.token, {
        maxAge: data.maxAge,
        httpOnly: true,
        secure: process.env.NODE_ENV == 'production',
        sameSite: 'strict',
        path: '/'
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      recordLoginFailure(username, getClientAddress());
      return fail(401, {
        error: err?.message
      });
    }

    clearLoginFailures(username);

    redirect(303, getSafeRedirectPath(url.searchParams.get('redirect_to'), url.origin) ?? '/');
  }
};
