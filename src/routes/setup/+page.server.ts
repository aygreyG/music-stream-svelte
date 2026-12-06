import { fail, type Actions } from '@sveltejs/kit';

import { MUSIC_PATH } from '$app/env/private';
import { register } from '#lib/server/auth.ts';
import prisma from '#lib/server/prisma.ts';
import { completeServerSetup, createServerSettings } from '#lib/server/serverSettings.ts';
import { getSubFolders } from '#lib/server/utils.ts';
import { ROLE } from '#lib/shared/consts.ts';
import type { FolderNode } from '#lib/shared/types.ts';

export const load = async () => {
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
    hasOwner: !!owner,
    defaultFolder
  };
};

export const actions: Actions = {
  createsetup: async ({ request }) => {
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
      return completeServerSetup(settings);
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
    } catch (err) {
      prisma.serverSettings.delete({
        where: {
          id: settings.id
        }
      });
      return fail(401, { error: (err as Error)?.message });
    }
  },
  deleteowner: async () => {
    await prisma.user.deleteMany({
      where: {
        role: ROLE.OWNER
      }
    });
  }
};
