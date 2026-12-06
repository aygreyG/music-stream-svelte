import { getContext, setContext } from 'svelte';

import { resolve } from '$app/paths';

import type { Prisma } from '../../generated/prisma-client/client';

export type QueueTrack = Prisma.TrackGetPayload<{
  select: {
    id: true;
    title: true;
    artists: {
      select: {
        id: true;
        name: true;
      };
    };
    album: {
      select: {
        id: true;
        title: true;
        albumArtist: {
          select: {
            id: true;
            name: true;
          };
        };
        albumArtId: true;
        albumArt: true;
      };
    };
  };
}>;

export type PlaybackContextType = 'album' | 'playlist' | 'favourites' | 'artist' | 'other';

/**
 * Describes where the tracks of the current context came from (e.g. "Playing from album X").
 */
export type PlaybackContext = {
  title: string;
  id: string;
  type?: PlaybackContextType;
  /** Tracks added during playback go next instead of last */
  newTracksFirst?: boolean;
};

/**
 * Upcoming entries are ordered by source: the rest of the album/playlist (`context`),
 * then tracks added with "Add to queue" (`queue`).
 */
type QueueEntrySource = 'context' | 'queue';

const SOURCE_ORDER: QueueEntrySource[] = ['context', 'queue'];

function groupBySource(list: QueueEntry[]) {
  return SOURCE_ORDER.map((source) => list.filter((e) => e.source === source));
}

export type QueueEntry = {
  uid: string;
  track: QueueTrack;
  source: QueueEntrySource;
  /** Only set for `context` entries */
  context: PlaybackContext | null;
};

/** Without an id it matches every context of that type (e.g. favourites) */
type ContextMatcher = Pick<PlaybackContext, 'type'> & { id?: string };

function matchesContext(context: PlaybackContext | null, matcher: ContextMatcher) {
  return !!context && context.type === matcher.type && (!matcher.id || context.id === matcher.id);
}

let uidCounter = 0;
function nextUid() {
  uidCounter += 1;
  return `q${uidCounter}`;
}

/** Strips extra data (e.g. `album.tracks`) so the queue does not hold onto and proxy it */
function toQueueTrack(track: QueueTrack): QueueTrack {
  return {
    id: track.id,
    title: track.title,
    artists: track.artists.map((a) => ({ id: a.id, name: a.name })),
    album: {
      id: track.album.id,
      title: track.album.title,
      albumArtId: track.album.albumArtId,
      albumArt: track.album.albumArt,
      albumArtist: { id: track.album.albumArtist.id, name: track.album.albumArtist.name }
    }
  };
}

function toEntries(
  tracks: QueueTrack | QueueTrack[],
  source: QueueEntrySource,
  context: PlaybackContext | null = null
): QueueEntry[] {
  return [tracks].flat().map((track) => ({
    uid: nextUid(),
    track: toQueueTrack(track),
    source,
    context: source === 'context' ? context : null
  }));
}

/** Toast options with an "Undo" button for the result of `playNextInQueue` */
export function undoAction(undo: (() => void) | null) {
  return undo ? { action: { label: 'Undo', onClick: undo } } : undefined;
}

export function getContextHref(context: PlaybackContext | null) {
  if (!context) return null;

  switch (context.type) {
    case 'favourites':
      return resolve('/(app)/(authed)/favourite');
    case 'album':
      return resolve('/(app)/(authed)/album/[id]', { id: context.id });
    case 'artist':
      return resolve('/(app)/(authed)/artist/[id]', { id: context.id });
    case 'playlist':
      return resolve('/(app)/(authed)/playlist/[id]', { id: context.id });
    default:
      return null;
  }
}

function createAudioPlayer() {
  let paused: boolean = $state(true);
  let entries: QueueEntry[] = $state([]);
  let currentIndex: number = $state(0);
  let fullScreenQueueOpen = $state(false);

  const currentEntry = $derived<QueueEntry | null>(entries[currentIndex] ?? null);
  const currentTrack = $derived<QueueTrack | null>(currentEntry?.track ?? null);
  const hasNext = $derived(currentIndex < entries.length - 1);
  const hasPrevious = $derived(currentIndex > 0);

  const history = $derived(entries.slice(0, currentIndex));
  const upcoming = $derived(entries.slice(currentIndex + 1));
  const nextFromContext = $derived(upcoming.filter((e) => e.source === 'context'));
  const laterInQueue = $derived(upcoming.filter((e) => e.source === 'queue'));
  const playbackContext = $derived(
    currentEntry?.source === 'context' ? currentEntry.context : null
  );
  /** Differs from `playbackContext` after "Play next" until the new context starts */
  const upcomingContext = $derived(nextFromContext[0]?.context ?? playbackContext);

  function normalize(list: QueueEntry[], index: number) {
    return [...list.slice(0, index + 1), ...groupBySource(list.slice(index + 1)).flat()];
  }

  /** Replaces the context with the given tracks, queued tracks are kept */
  function playTrack(
    tracks: QueueTrack[],
    index: number,
    instant: boolean = true,
    context: PlaybackContext | null = null
  ) {
    if (tracks.length === 0) return;
    entries = [...toEntries(tracks, 'context', context), ...laterInQueue];
    currentIndex = Math.max(0, Math.min(index, tracks.length - 1));
    if (instant) paused = false;
  }

  function playAll(tracks: QueueTrack[], context: PlaybackContext | null = null) {
    playTrack(tracks, 0, true, context);
  }

  function playShuffled(tracks: QueueTrack[], context: PlaybackContext | null = null) {
    const shuffled = [...tracks];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    playTrack(shuffled, 0, true, context);
  }

  /** When nothing is loaded, the tracks are loaded paused instead of being queued */
  function loadIfEmpty(newEntries: QueueEntry[]) {
    if (currentEntry) return false;
    entries = newEntries;
    currentIndex = 0;
    paused = true;
    return true;
  }

  function addToQueue(tracks: QueueTrack | QueueTrack[]) {
    const newEntries = toEntries(tracks, 'queue');
    if (newEntries.length === 0 || loadIfEmpty(newEntries)) return;
    entries = [...entries, ...newEntries];
  }

  /**
   * Replaces the rest of the context with the given tracks, queued tracks are kept.
   * @returns an undo function, or null if there was nothing to replace
   */
  function playNextInQueue(
    tracks: QueueTrack | QueueTrack[],
    context: PlaybackContext | null = null
  ) {
    const newEntries = toEntries(tracks, 'context', context);
    if (newEntries.length === 0 || loadIfEmpty(newEntries)) return null;

    const replaced = nextFromContext;
    entries = [...entries.slice(0, currentIndex + 1), ...newEntries, ...laterInQueue];

    return () => {
      const added = new Set(newEntries.map((e) => e.uid));
      const after = entries.slice(currentIndex + 1).filter((e) => !added.has(e.uid));
      entries = normalize(
        [...entries.slice(0, currentIndex + 1), ...replaced, ...after],
        currentIndex
      );
    };
  }

  /** "Play next" for an entry that is already in the queue */
  function playEntryNext(uid: string) {
    const entry = entries.find((e) => e.uid === uid);
    if (!entry || entry === currentEntry) return null;

    if (entry.source === 'context') {
      moveEntry(uid, 0, 'context');
      return null;
    }
    removeEntry(uid);
    return playNextInQueue(entry.track);
  }

  function playNext() {
    if (hasNext) currentIndex++;
  }

  /** Played queue entries that become upcoming again are put back after the context */
  function jumpBack(index: number) {
    entries = normalize(entries, index);
    currentIndex = index;
  }

  function playPrevious() {
    if (currentIndex > 0) jumpBack(currentIndex - 1);
  }

  /** Skipped context entries become history, skipped queued entries are dropped */
  function playAtIndex(index: number) {
    if (index < 0 || index >= entries.length || index === currentIndex) return;

    if (index < currentIndex) {
      jumpBack(index);
      return;
    }

    const passed = entries.slice(currentIndex + 1, index).filter((e) => e.source === 'context');
    entries = [...entries.slice(0, currentIndex + 1), ...passed, ...entries.slice(index)];
    currentIndex = currentIndex + passed.length + 1;
  }

  function playEntry(uid: string) {
    playAtIndex(entries.findIndex((e) => e.uid === uid));
  }

  function togglePlay() {
    if (currentTrack) paused = !paused;
  }

  function stopAndClear() {
    paused = true;
    currentIndex = 0;
    entries = [];
  }

  function removeEntry(uid: string) {
    const index = entries.findIndex((e) => e.uid === uid);
    if (index === -1) return;
    if (entries.length === 1) return stopAndClear();

    entries = entries.filter((e) => e.uid !== uid);
    // When removing the current entry, the next one takes its place
    if (index < currentIndex || currentIndex === entries.length) currentIndex--;
  }

  /** Moves an upcoming entry to `toSectionIndex` inside the section of the given source */
  function moveEntry(uid: string, toSectionIndex: number, source: QueueEntrySource) {
    const entry = entries.find((e) => e.uid === uid);
    if (!entry || entry === currentEntry) return;

    const remaining = entries.filter((e) => e.uid !== uid);
    const fromIndex = entries.indexOf(entry);
    const newCurrentIndex = fromIndex < currentIndex ? currentIndex - 1 : currentIndex;
    const before = remaining.slice(0, newCurrentIndex + 1);
    const after = remaining.slice(newCurrentIndex + 1);
    const sections = groupBySource(after);
    const section = sections[SOURCE_ORDER.indexOf(source)];
    section.splice(Math.max(0, toSectionIndex), 0, { ...entry, source });
    entries = [...before, ...sections.flat()];
    currentIndex = newCurrentIndex;
  }

  /** Removes every upcoming entry added with "Add to queue" */
  function clearQueue() {
    entries = entries.filter((e, i) => i <= currentIndex || e.source !== 'queue');
  }

  /** Removes everything that would play after the current track */
  function clearUpcoming() {
    entries = entries.slice(0, currentIndex + 1);
  }

  /** Keeps the context in sync, e.g. when a track is removed from the playing playlist */
  function removeTrackFromContext(trackId: string, matcher: ContextMatcher) {
    const list = entries.filter(
      (e, i) => i === currentIndex || e.track.id !== trackId || !matchesContext(e.context, matcher)
    );
    if (list.length === entries.length) return;
    const newIndex = list.indexOf(entries[currentIndex]);
    entries = list;
    currentIndex = Math.max(0, newIndex);
  }

  function addTrackToContext(track: QueueTrack, matcher: ContextMatcher) {
    if (!currentEntry || !matchesContext(upcomingContext, matcher)) return;
    const added = toEntries(track, 'context', upcomingContext);
    const list = upcomingContext?.newTracksFirst
      ? [...entries.slice(0, currentIndex + 1), ...added, ...entries.slice(currentIndex + 1)]
      : [...entries, ...added];
    entries = normalize(list, currentIndex);
  }

  /** E.g. new album art */
  function updateAlbum(albumId: string, data: Partial<QueueTrack['album']>) {
    for (const entry of entries) {
      if (entry.track.album.id === albumId) {
        entry.track.album = { ...entry.track.album, ...data };
      }
    }
  }

  return {
    togglePlay,
    playNext,
    playPrevious,
    playAtIndex,
    playEntry,
    playTrack,
    playAll,
    playShuffled,
    stopAndClear,
    addToQueue,
    playNextInQueue,
    playEntryNext,
    removeEntry,
    moveEntry,
    clearQueue,
    clearUpcoming,
    removeTrackFromContext,
    addTrackToContext,
    updateAlbum,
    get paused() {
      return paused;
    },
    set paused(value: boolean) {
      paused = value;
    },
    get currentTrack() {
      return currentTrack;
    },
    get currentEntry() {
      return currentEntry;
    },
    get entries() {
      return entries;
    },
    get currentIndex() {
      return currentIndex;
    },
    get history() {
      return history;
    },
    get nextFromContext() {
      return nextFromContext;
    },
    get laterInQueue() {
      return laterInQueue;
    },
    get hasNext() {
      return hasNext;
    },
    get hasPrevious() {
      return hasPrevious;
    },
    get playbackContext() {
      return playbackContext;
    },
    get upcomingContext() {
      return upcomingContext;
    },
    get fullScreenQueueOpen() {
      return fullScreenQueueOpen;
    },
    set fullScreenQueueOpen(value: boolean) {
      fullScreenQueueOpen = value;
    }
  };
}

const PLAYER_KEY = Symbol('audioPlayer');

export function setAudioPlayer() {
  return setContext(PLAYER_KEY, createAudioPlayer());
}

export function getAudioPlayer() {
  return getContext<ReturnType<typeof setAudioPlayer>>(PLAYER_KEY);
}
