<script lang="ts">
  import { flip } from 'svelte/animate';
  import { fade } from 'svelte/transition';

  import CollectionLayout from '#lib/components/CollectionLayout.svelte';
  import DragHandle from '#lib/components/DragHandle.svelte';
  import PlaylistImage from '#lib/components/PlaylistImage.svelte';
  import TrackRow from '#lib/components/TrackRow.svelte';
  import { getAudioPlayer, type PlaybackContext } from '#lib/states/audioPlayer.svelte.ts';
  import { createTrackReorder, Sortable } from '#lib/states/sortable.svelte.ts';

  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  const audioPlayer = getAudioPlayer();
  const playbackContext = $derived<PlaybackContext>({
    type: 'playlist',
    id: data.playlist.id,
    title: data.playlist.name
  });

  // Overridden optimistically until the reloaded data arrives
  let tracks = $derived(data.playlist.tracks);

  const sorter = new Sortable({
    count: () => tracks.length,
    onmove: createTrackReorder({
      get: () => tracks,
      set: (reordered) => (tracks = reordered),
      url: () => `/api/playlist/${data.playlist.id}/track`
    })
  });
</script>

<div class="flex h-full w-full flex-col">
  <CollectionLayout {tracks} context={playbackContext}>
    {#snippet image()}
      <div class="flex h-full w-full items-center justify-center">
        <PlaylistImage albumSet={data.albumSet} />
      </div>
    {/snippet}
    {#snippet title()}
      {data.playlist.name}
    {/snippet}
    {#snippet subtitle()}
      {#if tracks.length > 0}
        {tracks.length} track{tracks.length !== 1 ? 's' : ''}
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
          <TrackRow
            handleClick={() => {
              audioPlayer.playTrack(tracks, index, true, playbackContext);
            }}
            {track}
            user={data.user}
            currentPlaylistId={data.playlist.id}
            delay={250 + index * 30}
          >
            {#snippet leading()}
              {#if tracks.length > 1}
                <DragHandle
                  dragging={isDragged}
                  {...sorter.handleProps(track.id, index)}
                  aria-label="Reorder {track.title}"
                />
              {/if}
            {/snippet}
          </TrackRow>
        </div>
      {:else}
        <div in:fade|global={{ duration: 250 }} class="px-4 text-center text-xl">
          There are no tracks in this playlist.
        </div>
      {/each}
    </div>
  </CollectionLayout>
</div>
