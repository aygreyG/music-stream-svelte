import prisma from './prisma';

/**
 * Appends tracks to the end of a playlist, keeping the given order.
 * Tracks already in the playlist (or repeated in the input) are skipped.
 * @returns the number of tracks that were actually added
 */
export async function appendTracksToPlaylist(playlistId: string, trackIds: string[]) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.playlistTrack.findMany({
      where: { playlistId },
      select: { trackId: true, position: true }
    });

    const seen = new Set(existing.map((e) => e.trackId));
    const uniqueIds = trackIds.filter((id) => {
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });

    if (uniqueIds.length === 0) return 0;

    const validTracks = await tx.track.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true }
    });
    const validIds = new Set(validTracks.map((t) => t.id));

    let position = existing.reduce((max, e) => Math.max(max, e.position), -1) + 1;
    const data = uniqueIds
      .filter((id) => validIds.has(id))
      .map((trackId) => ({ playlistId, trackId, position: position++ }));

    if (data.length === 0) return 0;

    await tx.playlistTrack.createMany({ data });
    await tx.playlist.update({ where: { id: playlistId }, data: { updatedAt: new Date() } });

    return data.length;
  });
}

/** @returns false if `trackIds` is not a permutation of the playlist's tracks */
export async function reorderPlaylistTracks(playlistId: string, trackIds: string[]) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.playlistTrack.findMany({
      where: { playlistId },
      select: { trackId: true }
    });

    const existingIds = new Set(existing.map((e) => e.trackId));
    const requestedIds = new Set(trackIds);
    if (
      requestedIds.size !== trackIds.length ||
      requestedIds.size !== existingIds.size ||
      !trackIds.every((id) => existingIds.has(id))
    ) {
      return false;
    }

    for (const [position, trackId] of trackIds.entries()) {
      await tx.playlistTrack.update({
        where: { playlistId_trackId: { playlistId, trackId } },
        data: { position }
      });
    }
    await tx.playlist.update({ where: { id: playlistId }, data: { updatedAt: new Date() } });

    return true;
  });
}

export function parseTrackIds(body: unknown): string[] {
  if (!body || typeof body !== 'object') return [];
  const { trackId, trackIds } = body as { trackId?: unknown; trackIds?: unknown };

  if (Array.isArray(trackIds)) {
    return trackIds.filter((id): id is string => typeof id === 'string' && id.length > 0);
  }

  return typeof trackId === 'string' && trackId ? [trackId] : [];
}
