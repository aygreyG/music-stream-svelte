import { access, mkdir, rm, writeFile } from 'fs/promises';
import { join } from 'path';

import { error, json } from '@sveltejs/kit';

import { getAlbumArtFileName } from '#lib/server/images.ts';
import prisma from '#lib/server/prisma.ts';
import { getAlbumArtUrl } from '#lib/shared/fetchAlbumArt.ts';

export const POST = async ({ request, params }) => {
  const { albumId } = params;
  const requestData = await request.json();

  if (requestData.releaseId) {
    const { releaseId } = requestData;

    const album = await prisma.album.findUnique({
      where: {
        id: albumId
      },
      include: {
        tracks: true,
        albumArtist: true
      }
    });

    if (album && album.tracks.length > 0) {
      const url = getAlbumArtUrl(releaseId);
      const dir = album.tracks[0].filePath.substring(0, album.tracks[0].filePath.lastIndexOf('/'));
      const coversDir = join(dir, 'Covers');
      const albumArtFileName = getAlbumArtFileName(album.albumArtist.name, album.title);

      try {
        if (
          await access(coversDir)
            .then(() => false)
            .catch(() => true)
        ) {
          await mkdir(coversDir);
        } else {
          await rm(coversDir, { recursive: true });
          await mkdir(coversDir);
        }

        const albumArt = await fetch(url);
        const ext = albumArt.headers.get('content-type')?.split('/')[1] || 'jpg';
        const buffer = Buffer.from(await albumArt.arrayBuffer());
        await writeFile(join(coversDir, `${albumArtFileName}.${ext}`), buffer);

        const albumArtId = crypto.randomUUID();

        await prisma.album.update({
          where: {
            id: albumId
          },
          data: {
            albumArt: join(coversDir, `${albumArtFileName}.${ext}`),
            albumArtId
          }
        });

        return json({
          message: 'Album art fetched',
          albumArtInfo: {
            albumArtId
          }
        });
      } catch (e) {
        console.error(e);
        error(500, { message: 'Failed to fetch album art' });
      }
    } else {
      error(400, { message: 'Album not found' });
    }
  } else {
    error(400, { message: 'No releaseId provided' });
  }
};
