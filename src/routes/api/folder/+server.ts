import { error, json } from '@sveltejs/kit';

import { getServerSettings } from '#lib/server/serverSettings.ts';
import { getSubFolders } from '#lib/server/utils.ts';

export const POST = async ({ request }) => {
  const settings = await getServerSettings();

  if (settings) {
    error(400, { message: 'Server settings already exist' });
  }

  const data = await request.json();

  if (!data.path) {
    error(400, { message: 'path is required' });
  }

  const subFolders = await getSubFolders(data.path);

  return json(subFolders);
};
