import { readFile } from 'fs/promises';
import { join } from 'path';

import { error } from '@sveltejs/kit';

import { getLogFiles, getLogZips } from '#lib/server/utils.ts';

export const GET = async ({ params }) => {
  const { filename } = params;

  // Only serve files that are actually listed in the log folder, `filename` may contain `../`
  const available = [...(await getLogFiles()), ...(await getLogZips())];

  if (!available.includes(filename)) {
    error(404, 'Log file not found');
  }

  const file = await readFile(join('db/logs', filename));

  const contentType = filename.endsWith('.zip') ? 'application/zip' : 'text/plain';

  return new Response(new Uint8Array(file), {
    headers: {
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Type': contentType
    }
  });
};
