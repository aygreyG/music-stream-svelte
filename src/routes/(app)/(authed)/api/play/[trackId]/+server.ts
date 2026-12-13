import { createReadStream } from 'fs';
import { stat } from 'fs/promises';
import { Readable } from 'stream';

import { error } from '@sveltejs/kit';

import prisma from '#lib/server/prisma.ts';

import type { Prisma } from '../../../../../../generated/prisma-client/client';

type TrackType = Prisma.TrackGetPayload<{ select: { filePath: true; id: true } }>;

const cache = new Map<string, TrackType>();

async function getTrack(trackId: string) {
  if (cache.has(trackId)) {
    // Move to end of Map (most recently used) by re-inserting
    const track = cache.get(trackId)!;
    cache.delete(trackId);
    cache.set(trackId, track);
    return track;
  }

  const track = await prisma.track.findUnique({
    where: {
      id: trackId
    },
    select: {
      id: true,
      filePath: true
    }
  });

  if (!track) {
    return null;
  }

  cache.set(trackId, track);

  if (cache.size > 100) {
    // Delete the oldest entry (first key in Map iteration order)
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }

  return track;
}

/**
 * Parses a single `bytes=` range. Returns null when the header should be ignored (missing,
 * malformed or multiple ranges) and 'unsatisfiable' when it can't be served.
 */
function parseRange(range: string | null, size: number) {
  const match = range?.match(/^bytes=(\d*)-(\d*)$/);

  if (!match || (match[1] === '' && match[2] === '')) {
    return null;
  }

  let start: number;
  let end: number;

  if (match[1] === '') {
    // Suffix range, the last N bytes
    const suffixLength = Number(match[2]);

    if (suffixLength === 0) {
      return 'unsatisfiable' as const;
    }

    start = Math.max(size - suffixLength, 0);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  }

  if (start >= size || start > end) {
    return 'unsatisfiable' as const;
  }

  return { start, end };
}

export const GET = async ({ params, request }) => {
  const { trackId } = params;
  const track = await getTrack(trackId);

  if (!track) {
    error(404, {
      message: 'Track not found'
    });
  }

  let size: number;

  try {
    size = (await stat(track.filePath)).size;
  } catch {
    cache.delete(trackId);
    error(404, { message: 'Track file not found' });
  }

  const headers: Record<string, string> = {
    'content-type': `audio/${track.filePath.split('.').pop()}`,
    'accept-ranges': 'bytes'
  };

  const range = parseRange(request.headers.get('range'), size);

  if (range === 'unsatisfiable') {
    return new Response(null, {
      status: 416,
      headers: { 'content-range': `bytes */${size}` }
    });
  }

  if (range) {
    headers['content-range'] = `bytes ${range.start}-${range.end}/${size}`;
  }

  if (size === 0) {
    return new Response(null, { status: 200, headers: { ...headers, 'content-length': '0' } });
  }

  const start = range?.start ?? 0;
  const end = range?.end ?? size - 1;
  headers['content-length'] = (end - start + 1).toString();

  // Readable.toWeb destroys the file stream when the client disconnects
  const fileStream = createReadStream(track.filePath, { start, end });

  return new Response(Readable.toWeb(fileStream) as ReadableStream, {
    status: range ? 206 : 200,
    headers
  });
};
