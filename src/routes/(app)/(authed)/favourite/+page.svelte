<script lang="ts">
  import { flip } from 'svelte/animate';
  import { fade } from 'svelte/transition';

  import { vibrate } from '#lib/actions/vibrate.ts';
  import CollectionLayout from '#lib/components/CollectionLayout.svelte';
  import DragHandle from '#lib/components/DragHandle.svelte';
  import PlaylistImage from '#lib/components/PlaylistImage.svelte';
  import TrackRow from '#lib/components/TrackRow.svelte';
  import { getAudioPlayer, type PlaybackContext } from '#lib/states/audioPlayer.svelte.ts';
  import { createTrackReorder, Sortable } from '#lib/states/sortable.svelte.ts';

  import RoundDragIndicator from '~icons/ic/round-drag-indicator';
  import ClockFill from '~icons/iconamoon/clock-fill';
  import HeartFill from '~icons/iconamoon/heart-fill';

  import type { PageData } from './$types';

  type SortMode = 'latest' | 'custom';

  const SORT_COOKIE = 'favourites-sort';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  const audioPlayer = getAudioPlayer();
  // Overridden on toggle, the reloaded data reads the same cookie
  let sortMode = $derived<SortMode>(data.sortMode);

  let playbackContext = $derived<PlaybackContext>({
    type: 'favourites',
    id: 'favourites',
    title: 'Favourites',
    newTracksFirst: sortMode === 'latest'
  });

  // Overridden optimistically until the reloaded data arrives
  let customTracks = $derived(data.favouriteTracks);
  let tracks = $derived.by(() => {
    if (sortMode === 'custom') return customTracks;
    const rank = new Map(data.latestAddedIds.map((id, index) => [id, index]));
    return customTracks.toSorted((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
  });
  let reorderable = $derived(sortMode === 'custom' && tracks.length > 1);

  const sortOptions = {
    latest: { label: 'Latest added', icon: ClockFill, next: 'custom' },
    custom: { label: 'Custom order', icon: RoundDragIndicator, next: 'latest' }
  } as const;

  function setSortMode(mode: SortMode) {
    sortMode = mode;
    document.cookie = `${SORT_COOKIE}=${mode}; path=/; max-age=31536000; samesite=lax`;
  }

  const sorter = new Sortable({
    count: () => tracks.length,
    onmove: createTrackReorder({
      get: () => customTracks,
      set: (reordered) => (customTracks = reordered),
      url: () => '/api/favourite'
    })
  });
</script>

<div class="flex h-full w-full flex-col">
  <CollectionLayout {tracks} context={playbackContext}>
    {#snippet image()}
      <div class="flex h-full w-full items-center justify-center">
        {#if data.albumSet.length > 0}
          <PlaylistImage albumSet={data.albumSet} />
        {:else}
          <div class="bg-surface-variant/40 flex h-full w-full items-center justify-center">
            <HeartFill class="text-primary text-4xl" />
          </div>
        {/if}
      </div>
    {/snippet}
    {#snippet title()}
      Favourites
    {/snippet}
    {#snippet subtitle()}
      {#if tracks.length > 0}
        {tracks.length} track{tracks.length !== 1 ? 's' : ''}
      {/if}
    {/snippet}
    {#snippet actions()}
      {#if tracks.length > 1}
        {@const current = sortOptions[sortMode]}
        {@const next = sortOptions[current.next]}
        <button
          class="btn btn-tonal btn-icon"
          onclick={() => setSortMode(current.next)}
          title="Sorted by {current.label.toLowerCase()}, switch to {next.label.toLowerCase()}"
          aria-label="Sorted by {current.label.toLowerCase()}, switch to {next.label.toLowerCase()}"
          use:vibrate
        >
          <current.icon />
        </button>
      {/if}
    {/snippet}

    <div {@attach sorter.list} class="flex flex-none flex-col" role="list">
      {#each tracks as track, index (track.id)}
        {@const isDragged = sorter.dragId === track.id}
        <div
          role="listitem"
          class={[
            'relative w-full flex-none',
            index === tracks.length - 1 && 'pb-2',
            isDragged ? 'z-20' : 'z-0',
            !isDragged && !sorter.settling && 'transition-transform duration-200 ease-out'
          ]}
          style:transform={`translateY(${sorter.offsetFor(track.id, index)}px)`}
          animate:flip={{ duration: sorter.settling ? 0 : 250 }}
        >
          {#snippet dragHandle()}
            <DragHandle
              dragging={isDragged}
              {...sorter.handleProps(track.id, index)}
              aria-label="Reorder {track.title}"
            />
          {/snippet}
          <TrackRow
            handleClick={() => {
              audioPlayer.playTrack(tracks, index, true, playbackContext);
            }}
            {track}
            user={data.user}
            delay={250 + index * 30}
            leading={reorderable ? dragHandle : undefined}
          />
        </div>
      {:else}
        <div in:fade|global={{ duration: 250 }} class="px-4 text-center text-xl">
          You haven't added any favourites yet. Use the heart icon on any track to add it here.
        </div>
      {/each}
    </div>
  </CollectionLayout>
</div>
