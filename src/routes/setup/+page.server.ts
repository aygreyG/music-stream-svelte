import { fail, redirect, type Actions } from '@sveltejs/kit';

import { MUSIC_PATH } from '$app/env/private';
import { register } from '#lib/server/auth.ts';
import prisma from '#lib/server/prisma.ts';
import { completeServerSetup, createServerSettings } from '#lib/server/serverSettings.ts';
import {
  consumeSetupToken,
  hasValidSetupCookie,
  isSetupTokenValid,
  SETUP_COOKIE
} from '#lib/server/setupToken.ts';
import { getSubFolders } from '#lib/server/utils.ts';
import { ROLE } from '#lib/shared/consts.ts';
import type { FolderNode } from '#lib/shared/types.ts';

export const load = async ({ url, cookies }) => {
  const token = url.searchParams.get('token');

  if (token !== null) {
    if (!isSetupTokenValid(token)) {
      return { title: 'Setup', needsToken: true as const, invalidToken: true };
    }

    cookies.set(SETUP_COOKIE, token, {
      path: '/',
      maxAge: 60 * 60,
      httpOnly: true,
      sameSite: 'strict',
      secure: process.env.NODE_ENV == 'production'
    });

    // Keep the token out of the address bar and browser history
    redirect(303, '/setup');
  }

  if (!hasValidSetupCookie(cookies)) {
    return { title: 'Setup', needsToken: true as const, invalidToken: false };
  }

  const owner = await prisma.user.findFirst({
    where: {
      role: ROLE.OWNER
    }
  });

  const dir = MUSIC_PATH || '/';
  const defaultFolder: FolderNode = {
    label: dir !== '/' ? dir.split('/').pop()! : '/',
    path: dir,
    children: []
  };
  const musicFolders = await getSubFolders(defaultFolder.path);
  defaultFolder.children = musicFolders;

  return {
    title: 'Setup',
    needsToken: false as const,
    hasOwner: !!owner,
    defaultFolder
  };
};

export const actions: Actions = {
  createsetup: async ({ request, cookies }) => {
    if (!hasValidSetupCookie(cookies)) {
      return fail(403, { error: 'invalid or missing setup token' });
    }

    const form = await request.formData();
    const folder = form.get('musicFolder');

    if (!folder?.toString()) {
      return fail(401, { error: 'folder is required' });
    }

    const settings = await createServerSettings(folder.toString());
    const owner = await prisma.user.findFirst({
      where: {
        role: ROLE.OWNER
      }
    });

    if (owner) {
      await completeServerSetup(settings);
      consumeSetupToken(cookies);
      return;
    }

    const username = form.get('username')?.toString();
    const password = form.get('password')?.toString();
    const email = form.get('email')?.toString();

    if (!username || !password || !email) {
      return fail(401, {
        error: 'username, email and password are required'
      });
    }

    try {
      await register(email, password, password, username, ROLE.OWNER);
      await completeServerSetup(settings);
      consumeSetupToken(cookies);
    } catch (err) {
      await prisma.serverSettings.delete({
        where: {
          id: settings.id
        }
      });
      return fail(401, { error: (err as Error)?.message });
    }
  },
  deleteowner: async ({ cookies }) => {
    if (!hasValidSetupCookie(cookies)) {
      return fail(403, { error: 'invalid or missing setup token' });
    }

    await prisma.user.deleteMany({
      where: {
        role: ROLE.OWNER
      }
    });
  }
};
