import { Prisma } from '../../generated/prisma-client/client';
import prisma from './prisma';
import { isPermutation } from './trackOrder';

/** @returns whether the track ends up favourited, null if it doesn't exist */
export async function toggleFavourite(userId: string, trackId: string) {
  try {
    return await toggleFavouriteTransaction(userId, trackId);
  } catch (e) {
    // A concurrent toggle already added it
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return true;
    throw e;
  }
}

function toggleFavouriteTransaction(userId: string, trackId: string) {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.favouriteTrack.deleteMany({ where: { userId, trackId } });
    if (count > 0) return false;

    const track = await tx.track.findUnique({ where: { id: trackId }, select: { id: true } });
    if (!track) return null;

    const last = await tx.favouriteTrack.findFirst({
      where: { userId },
      orderBy: { position: 'desc' },
      select: { position: true }
    });

    await tx.favouriteTrack.create({
      data: { userId, trackId, position: (last?.position ?? -1) + 1 }
    });
    return true;
  });
}

/** @returns false if `trackIds` is not a permutation of the user's favourites */
export async function reorderFavourites(userId: string, trackIds: string[]) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.favouriteTrack.findMany({
      where: { userId },
      select: { trackId: true }
    });

    const existingIds = existing.map((e) => e.trackId);
    if (!isPermutation(trackIds, existingIds)) return false;

    for (const [position, trackId] of trackIds.entries()) {
      await tx.favouriteTrack.update({
        where: { userId_trackId: { userId, trackId } },
        data: { position }
      });
    }

    return true;
  });
}
