import { error } from '@sveltejs/kit';

import prisma from '#lib/server/prisma.ts';

import type { Prisma } from '../../../../../generated/prisma-client/client';

const artistSelect = { select: { id: true, name: true } } as const;

export const load = async ({ locals, params, setHeaders, depends }) => {
  depends('load:main');
  const { id } = params;

  const playlist = await prisma.playlist.findFirst({
    where: {
      userId: locals.user?.id,
      id
    },
    select: {
      id: true,
      name: true,
      tracks: {
        orderBy: { position: 'asc' },
        select: {
          track: {
            select: {
              id: true,
              title: true,
              trackNumber: true,
              length: true,
              artists: artistSelect,
              album: {
                select: {
                  id: true,
                  title: true,
                  albumArtId: true,
                  albumArt: true,
                  albumArtist: artistSelect,
                  tracks: {
                    select: {
                      id: true,
                      title: true,
                      artists: artistSelect
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  });

  if (!playlist) {
    return error(404, 'Playlist not found');
  }

  const tracks = playlist.tracks.map((t) => t.track);

  const albumSet: Prisma.AlbumGetPayload<{
    select: {
      id: true;
      title: true;
      albumArtId: true;
    };
  }>[] = [];

  for (const track of tracks) {
    if (!albumSet.find((a) => a.id === track.album.id)) {
      albumSet.push(track.album);
    }

    if (albumSet.length === 4) break;
  }

  if (locals.serverSettings?.cacheKey !== undefined) {
    setHeaders({
      'cache-key': locals.serverSettings.cacheKey.toString()
    });
  }

  return {
    playlist: { ...playlist, tracks },
    albumSet,
    title: `Playlist - ${playlist.name}`
  };
};
