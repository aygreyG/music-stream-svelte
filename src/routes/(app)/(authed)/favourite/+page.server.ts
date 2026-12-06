import prisma from '#lib/server/prisma.ts';

import type { Prisma } from '../../../../generated/prisma-client/client';

const artistSelect = { select: { id: true, name: true } } as const;

const SORT_COOKIE = 'favourites-sort';

export const load = async ({ locals, depends, cookies }) => {
  // Read on the server so the list renders in the saved order straight away
  const sortMode: 'latest' | 'custom' = cookies.get(SORT_COOKIE) === 'custom' ? 'custom' : 'latest';

  if (!locals.user) {
    return {
      favouriteTracks: [],
      latestAddedIds: [],
      albumSet: [],
      sortMode,
      title: 'Favourites'
    };
  }

  depends('load:main');

  const favourites = await prisma.favouriteTrack.findMany({
    where: { userId: locals.user.id },
    orderBy: { position: 'asc' },
    select: {
      addedAt: true,
      position: true,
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
  });

  const favouriteTracks = favourites.map((f) => f.track);

  // Migrated favourites share an addedAt
  const latestAddedIds = favourites
    .toSorted((a, b) => b.addedAt.getTime() - a.addedAt.getTime() || b.position - a.position)
    .map((f) => f.track.id);

  const albumSet: Prisma.AlbumGetPayload<{
    select: {
      id: true;
      title: true;
      albumArtId: true;
    };
  }>[] = [];

  for (const track of favouriteTracks) {
    if (!albumSet.find((a) => a.id === track.album.id)) {
      albumSet.push(track.album);
    }

    if (albumSet.length === 4) break;
  }

  return {
    favouriteTracks,
    latestAddedIds,
    albumSet,
    sortMode,
    title: 'Favourites'
  };
};
