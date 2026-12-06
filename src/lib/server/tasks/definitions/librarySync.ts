import { readdir, stat } from 'fs/promises';
import { join } from 'path';

import { parseFile } from 'music-metadata';

import { ALLOWED_MUSIC_FILE_EXTENSIONS } from '#lib/shared/consts.ts';
import type { TaskDefinition } from '#lib/shared/types.ts';

import { getAlbumArt } from '../../images';
import prisma from '../../prisma';
import { getServerSettings, updateCacheKey } from '../../serverSettings';
import { cleanUpTags, errorToNull, isFileNameValid, serverLog } from '../../utils';
import { completeTask, failTask, isAnyTaskRunning, startTask, updateTask } from '../taskManager';

let tracksCreated = 0;
let filesProcessed = 0;
let totalFiles = 0;

const definition: TaskDefinition = {
  taskId: 'library-sync',
  label: 'Library Sync',
  description: 'This will sync new and removed tracks, but will not fix existing metadata.',
  execute: runLibrarySync
};

/**
 * Runs the library synchronization process.
 * This function synchronizes the music library by walking through the music folder,
 * deleting outdated tracks and albums, and creating new tracks.
 */
async function runLibrarySync() {
  const settings = await getServerSettings();
  if (isAnyTaskRunning() || !settings?.setupComplete) {
    return;
  }

  tracksCreated = 0;
  filesProcessed = 0;
  totalFiles = 0;

  startTask(definition, 'Counting files.');

  const startTime = Date.now();
  serverLog('Starting library sync');

  try {
    totalFiles = await countFiles(settings.musicFolder);
    updateTask(definition, { message: `Syncing 0/${totalFiles} files.` });

    await walk(settings.musicFolder);
    const endTime = Date.now();
    const elapsedSec = Math.round((endTime - startTime) / 100) / 10;
    serverLog(`Finished library sync in ${elapsedSec}s`);

    updateTask(definition, { progress: 90, message: 'Cleaning up old tracks.' });

    const { count } = await prisma.track.deleteMany({
      where: {
        updatedAt: {
          lt: new Date(startTime)
        }
      }
    });

    if (count > 0) {
      serverLog('Deleted ' + count + ' track(s)');
      const { count: albumCount } = await prisma.album.deleteMany({
        where: {
          tracks: {
            none: {}
          }
        }
      });

      if (albumCount > 0) {
        serverLog('Deleted ' + albumCount + ' album(s)');
      }
    }

    if (tracksCreated > 0) {
      await prisma.folderScan.create({
        data: {
          scanLength: elapsedSec,
          serverSettings: { connect: { id: settings.id } },
          newTracks: tracksCreated
        }
      });

      serverLog('Created ' + tracksCreated + ' track(s)');
    }

    if (count > 0 || tracksCreated > 0) {
      await updateCacheKey();
    }

    completeTask(
      definition,
      `Completed in ${elapsedSec}s - ${tracksCreated} new, ${count} removed`
    );
  } catch (err) {
    serverLog(`Library sync failed: ${err}`, 'error');
    failTask(definition, `Library sync failed: ${err}`);
  }
}

/**
 * Breaks up artist names that have multiple artists in them
 */
function breakFeatures(artistName: string): string[] {
  const regex = /(featuring|\+|feat\.|feat|Feat|Feat.|FEAT|FEAT.|Featuring|FEATURING|;) /g;
  const regexWithoutSpace =
    /(featuring|\+|feat\.|feat|Feat|Feat.|FEAT|FEAT.|Featuring|FEATURING|;)/g;
  const artistNameSplit = artistName
    .split(regex)
    .filter((artist) => artist !== '' && !artist.match(regexWithoutSpace));

  return artistNameSplit.map((artist) => artist.trim());
}

function sanitizeArtistName(artist: string) {
  return artist
    .replaceAll(',', '')
    .replaceAll("'", '')
    .replaceAll('&', 'and')
    .replaceAll('+', 'and')
    .trim()
    .toLowerCase();
}

async function checkDB(filePath: string, dir: string): Promise<boolean> {
  const track = await prisma.track.findUnique({ where: { filePath } });
  if (!track) {
    const data = await errorToNull(parseFile(filePath), `Error parsing file ${filePath}`, true);
    if (!data) {
      return false;
    }

    const allArtists =
      data.common.artists ?? (data.common.artist ? [data.common.artist] : undefined);

    if (!data.common.title || !allArtists || !data.common.album) {
      const missingData = [];
      if (!data.common.title) {
        missingData.push('title');
      }

      if (!allArtists) {
        missingData.push('artists');
      }

      if (!data.common.album) {
        missingData.push('album');
      }

      serverLog(
        `Couldn't get ${missingData.join(', ')} metadata from file: ${filePath}. Please provide the needed tags! (${missingData.join(', ')})`,
        'warn'
      );
      return false;
    }

    const artistSet = new Set<string>();
    const albumArtistName = data.common.albumArtist || breakFeatures(allArtists[0])[0];
    const allGenres = data.common.genres || [];
    const genres = cleanUpTags(allGenres);

    try {
      await prisma.$transaction(
        async (tx) => {
          const albumArtist = await tx.artist.upsert({
            where: { sanitized: sanitizeArtistName(albumArtistName) },
            create: { name: albumArtistName, sanitized: sanitizeArtistName(albumArtistName) },
            update: { updatedAt: new Date() }
          });

          allArtists.forEach((artist: string) => {
            breakFeatures(artist).forEach((a) => artistSet.add(a));
          });

          if (artistSet.size === 0) {
            artistSet.add(albumArtistName);
          }

          let album = await tx.album.findUnique({
            where: {
              title_albumArtistId: {
                title: data.common.album as string,
                albumArtistId: albumArtist.id
              }
            },
            include: {
              tracks: true
            }
          });

          if (!album) {
            const albumArt = await getAlbumArt(dir, data, albumArtist);
            album = await tx.album.create({
              data: {
                title: data.common.album as string,
                releaseDate: data.common.date?.split('-')[0] || data.common.year?.toString(),
                albumArtist: {
                  connect: { id: albumArtist.id }
                },
                albumArt: albumArt || null,
                albumArtId: albumArt ? crypto.randomUUID() : null
              },
              include: {
                tracks: true
              }
            });
          }

          await tx.track.create({
            data: {
              title: data.common.title as string,
              filePath,
              length: data.format.duration || 0,
              album: {
                connect: { id: album.id }
              },
              trackNumber: data.common.trackNumber || album.tracks.length + 1,
              discNumber: data.common.discNumber?.toString() || '1',
              artists: {
                connectOrCreate: Array.from(artistSet).map((artistName) => ({
                  where: { sanitized: sanitizeArtistName(artistName) },
                  create: { name: artistName, sanitized: sanitizeArtistName(artistName) }
                }))
              },
              tags: {
                connectOrCreate: genres.map((genre) => ({
                  where: { name: genre },
                  create: { name: genre }
                }))
              }
            }
          });
        },
        { maxWait: 5000, timeout: 10000 }
      );
    } catch (err) {
      serverLog(`Error creating/updating track: ${err}`, 'error');
      return false;
    }

    return true;
  } else {
    await prisma.track.update({
      where: { id: track.id },
      data: {
        updatedAt: new Date()
      }
    });
  }

  return false;
}

async function countFiles(dir: string): Promise<number> {
  let count = 0;
  const files = await readdir(dir);

  for (const file of files) {
    if (!isFileNameValid(file)) continue;
    const filePath = join(dir, file);
    const fileStat = await stat(filePath);

    if (fileStat.isDirectory()) {
      count += await countFiles(filePath);
    } else if (fileStat.isFile()) {
      const ext = file.split('.').pop()?.toLowerCase();
      if (ext && ALLOWED_MUSIC_FILE_EXTENSIONS.includes(ext)) {
        count++;
      }
    }
  }

  return count;
}

async function walk(dir: string) {
  const files = await readdir(dir);

  for (const file of files) {
    const filePath = join(dir, file);
    const fileStat = await stat(filePath);

    if (!isFileNameValid(file)) {
      continue;
    }
    const fileNameSplit = file.split('.');
    const extension = fileNameSplit[fileNameSplit.length - 1];

    if (fileStat.isDirectory()) {
      await walk(filePath);
    } else if (fileStat.isFile() && ALLOWED_MUSIC_FILE_EXTENSIONS.includes(extension)) {
      if (await checkDB(filePath, dir)) {
        tracksCreated++;
      }
      filesProcessed++;
      if (totalFiles > 0) {
        const progress = Math.round((filesProcessed / totalFiles) * 85);
        updateTask(definition, {
          progress,
          message: `Syncing ${filesProcessed}/${totalFiles} files.`
        });
      }
    }
  }
}

export default definition;
