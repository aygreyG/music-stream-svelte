import { json } from '@sveltejs/kit';

import {
  appendTracksToPlaylist,
  parseTrackIds,
  reorderPlaylistTracks
} from '#lib/server/playlists.ts';
import prisma from '#lib/server/prisma.ts';
import { readReorderTrackIds } from '#lib/server/trackOrder.ts';

export const POST = async ({ params, request, locals }) => {
  const { playlistId } = params;

  if (!locals.user) {
    return new Response('Unauthorized', { status: 401 });
  }

  const trackIds = parseTrackIds(await request.json());

  if (trackIds.length === 0) {
    return new Response('Missing trackId', { status: 400 });
  }

  const playlist = await prisma.playlist.findFirst({
    where: { id: playlistId, userId: locals.user.id },
    select: { id: true }
  });

  if (!playlist) {
    return new Response('Playlist not found', { status: 404 });
  }

  const added = await appendTracksToPlaylist(playlistId, trackIds);

  return json({ success: true, added });
};

export const DELETE = async ({ params, request, locals }) => {
  const { playlistId } = params;

  if (!locals.user) {
    return new Response('Unauthorized', { status: 401 });
  }

  const trackIds = parseTrackIds(await request.json());

  if (trackIds.length === 0) {
    return new Response('Missing trackId', { status: 400 });
  }

  const playlist = await prisma.playlist.findFirst({
    where: { id: playlistId, userId: locals.user.id },
    select: { id: true }
  });

  if (!playlist) {
    return new Response('Playlist not found', { status: 404 });
  }

  await prisma.playlistTrack.deleteMany({
    where: { playlistId, trackId: { in: trackIds } }
  });

  return json({ success: true });
};

/** Reorders the playlist, `trackIds` must list every track of it */
export const PATCH = async ({ params, request, locals }) => {
  const { playlistId } = params;

  if (!locals.user) {
    return new Response('Unauthorized', { status: 401 });
  }

  const trackIds = await readReorderTrackIds(request);

  if (!trackIds) {
    return new Response('Invalid trackIds', { status: 400 });
  }

  const playlist = await prisma.playlist.findFirst({
    where: { id: playlistId, userId: locals.user.id },
    select: { id: true }
  });

  if (!playlist) {
    return new Response('Playlist not found', { status: 404 });
  }

  if (!(await reorderPlaylistTracks(playlistId, trackIds))) {
    return new Response('Track list does not match the playlist', { status: 409 });
  }

  return json({ success: true });
};
