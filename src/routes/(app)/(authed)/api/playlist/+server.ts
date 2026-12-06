import { json } from '@sveltejs/kit';

import { appendTracksToPlaylist, parseTrackIds } from '#lib/server/playlists.ts';
import prisma from '#lib/server/prisma.ts';

/**
 * Creates a new playlist. Accepts either a single `trackId` or an ordered `trackIds` array
 * (e.g. when saving the current queue).
 */
export const POST = async ({ request, locals }) => {
  if (!locals.user) {
    return new Response('Unauthorized', { status: 401 });
  }

  const body = await request.json();
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const trackIds = parseTrackIds(body);

  if (!name) {
    return new Response('Missing name', { status: 400 });
  }

  const playlist = await prisma.playlist.create({
    data: {
      name,
      user: { connect: { id: locals.user.id } }
    }
  });

  const added = await appendTracksToPlaylist(playlist.id, trackIds);

  if (trackIds.length > 0 && added === 0) {
    await prisma.playlist.delete({ where: { id: playlist.id } });
    return new Response('Track not found', { status: 404 });
  }

  return json({ playlist, added });
};
