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
};

/**
 * Upcoming entries are always ordered by source: `context` first, then `queue`.
 * - `context`: part of the album/playlist that is playing (or will play after "Play next")
 * - `queue`: added with "Add to queue", played after the rest of the context
 */
export type QueueEntrySource = 'context' | 'queue';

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

/** A context without an id matches every context of that type (e.g. favourites) */
export type ContextMatcher = Pick<PlaybackContext, 'type'> & { id?: string };

function matchesContext(context: PlaybackContext | null, matcher: ContextMatcher) {
  return !!context && context.type === matcher.type && (!matcher.id || context.id === matcher.id);
}

let uidCounter = 0;
function nextUid() {
  uidCounter += 1;
  return `q${uidCounter}`;
}

/**
 * Strips everything from the track that the player does not need (e.g. `album.tracks` from track rows),
 * so the queue does not hold onto (and proxy) unnecessary data.
 */
export function toQueueTrack(track: QueueTrack): QueueTrack {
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
  tracks: QueueTrack[],
  source: QueueEntrySource,
  context: PlaybackContext | null = null
): QueueEntry[] {
  return tracks.map((track) => ({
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
  /** The rest of the album/playlist */
  const nextFromContext = $derived(upcoming.filter((e) => e.source === 'context'));
  const laterInQueue = $derived(upcoming.filter((e) => e.source === 'queue'));
  /** The album/playlist the current track is played from */
  const playbackContext = $derived(
    currentEntry?.source === 'context' ? currentEntry.context : null
  );
  /** The album/playlist the upcoming context entries belong to, can differ from the playing one after "Play next" */
  const upcomingContext = $derived(nextFromContext[0]?.context ?? playbackContext);

  /** Keeps upcoming entries ordered by source, preserving the relative order inside each source */
  function normalize(list: QueueEntry[], index: number) {
    return [...list.slice(0, index + 1), ...groupBySource(list.slice(index + 1)).flat()];
  }

  function setEntries(list: QueueEntry[], index: number) {
    if (list.length === 0) {
      stopAndClear();
      return;
    }
    const safeIndex = Math.max(0, Math.min(index, list.length - 1));
    entries = normalize(list, safeIndex);
    currentIndex = safeIndex;
  }

  /**
   * Starts playing a list of tracks (an album, a playlist, ...) from the given index.
   * Tracks added with "Add to queue" are kept and play after the new context.
   */
  function playTrack(
    tracks: QueueTrack[],
    index: number,
    instant: boolean = true,
    context: PlaybackContext | null = null
  ) {
    if (tracks.length === 0) return;
    const safeIndex = Math.max(0, Math.min(index, tracks.length - 1));
    entries = [...toEntries(tracks, 'context', context), ...laterInQueue];
    currentIndex = safeIndex;
    if (instant) {
      paused = false;
    }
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

  /**
   * When nothing is loaded, the given tracks become the queue (paused, ready to play).
   * @returns true if the tracks were loaded as a fresh queue
   */
  function loadIfEmpty(
    tracks: QueueTrack[],
    source: QueueEntrySource,
    context: PlaybackContext | null = null
  ) {
    if (currentEntry) return false;
    entries = toEntries(tracks, source, context);
    currentIndex = 0;
    paused = true;
    return true;
  }

  /** Adds tracks to the very end, after the rest of the context */
  function addToQueue(tracks: QueueTrack | QueueTrack[]) {
    const list = Array.isArray(tracks) ? tracks : [tracks];
    if (list.length === 0 || loadIfEmpty(list, 'queue')) return;

    entries = [...entries, ...toEntries(list, 'queue')];
  }

  /**
   * Replaces the rest of the context with the given tracks, they play right after the current track.
   * Tracks added with "Add to queue" are kept.
   * @returns a function that restores the replaced context, or null if nothing was replaced
   */
  function playNextInQueue(
    tracks: QueueTrack | QueueTrack[],
    context: PlaybackContext | null = null
  ) {
    const list = Array.isArray(tracks) ? tracks : [tracks];
    if (list.length === 0 || loadIfEmpty(list, 'context', context)) return null;

    const replaced = nextFromContext;
    const newEntries = toEntries(list, 'context', context);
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
    if (currentIndex + 1 < entries.length) {
      currentIndex++;
    }
  }

  /** Moves back in the history, played queue entries that become upcoming are put back after the context */
  function jumpBack(index: number) {
    entries = normalize(entries, index);
    currentIndex = index;
  }

  function playPrevious() {
    if (currentIndex - 1 >= 0) {
      jumpBack(currentIndex - 1);
    }
  }

  /**
   * Jumps to an entry by its index. Skipped context entries become history,
   * skipped queued entries are dropped.
   */
  function playAtIndex(index: number) {
    if (index < 0 || index >= entries.length || index === currentIndex) return;

    if (index < currentIndex) {
      jumpBack(index);
      return;
    }

    const target = entries[index];
    const skipped = entries.slice(currentIndex + 1, index);
    const passed = skipped.filter((e) => e.source === 'context');

    entries = [
      ...entries.slice(0, currentIndex + 1),
      ...passed,
      target,
      ...entries.slice(index + 1)
    ];
    currentIndex = currentIndex + passed.length + 1;
  }

  function playEntry(uid: string) {
    playAtIndex(entries.findIndex((e) => e.uid === uid));
  }

  function togglePlay() {
    if (currentTrack) {
      paused = !paused;
    }
  }

  function stopAndClear() {
    paused = true;
    currentIndex = 0;
    entries = [];
  }

  function removeEntry(uid: string) {
    const index = entries.findIndex((e) => e.uid === uid);
    if (index === -1) return;

    const list = entries.filter((e) => e.uid !== uid);
    if (list.length === 0) {
      stopAndClear();
      return;
    }

    // When removing the current entry, the next one takes its place
    const newIndex = index < currentIndex ? currentIndex - 1 : currentIndex;
    setEntries(list, Math.min(newIndex, list.length - 1));
  }

  /**
   * Moves an upcoming entry to a new position inside its own section ("Next from" or "Later in queue").
   * @param toSectionIndex the index inside the target section
   * @param source the section the entry should end up in
   */
  function moveEntry(uid: string, toSectionIndex: number, source?: QueueEntrySource) {
    const entry = entries.find((e) => e.uid === uid);
    if (!entry || entry === currentEntry) return;

    const targetSource = source ?? entry.source;
    const remaining = entries.filter((e) => e.uid !== uid);
    const fromIndex = entries.indexOf(entry);
    const newCurrentIndex = fromIndex < currentIndex ? currentIndex - 1 : currentIndex;
    const before = remaining.slice(0, newCurrentIndex + 1);
    const after = remaining.slice(newCurrentIndex + 1);
    const sections = groupBySource(after);
    const section = sections[SOURCE_ORDER.indexOf(targetSource)];
    const moved = { ...entry, source: targetSource };

    section.splice(Math.max(0, Math.min(toSectionIndex, section.length)), 0, moved);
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

  /**
   * Keeps the context in sync with external changes (e.g. a track was removed from the playing playlist).
   * The current entry and manually queued entries are never removed.
   */
  function removeTrackFromContext(trackId: string, matcher: ContextMatcher) {
    const list = entries.filter(
      (e, i) => i === currentIndex || e.track.id !== trackId || !matchesContext(e.context, matcher)
    );
    if (list.length === entries.length) return;
    const newIndex = list.indexOf(entries[currentIndex]);
    entries = list;
    currentIndex = Math.max(0, newIndex);
  }

  /** Appends a track to the upcoming context, if it matches */
  function addTrackToContext(track: QueueTrack, matcher: ContextMatcher) {
    if (!currentEntry || !matchesContext(upcomingContext, matcher)) return;
    const newEntries = toEntries([track], 'context', upcomingContext);
    entries = normalize([...entries, ...newEntries], currentIndex);
  }

  /** Applies a change to every queued instance of an album (e.g. new album art) */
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
