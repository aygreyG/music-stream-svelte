<script lang="ts">
  import { toast } from 'svelte-sonner';
  import { flip } from 'svelte/animate';
  import { fade } from 'svelte/transition';

  import { invalidate } from '$app/navigation';
  import CollectionLayout from '$lib/components/CollectionLayout.svelte';
  import PlaylistImage from '$lib/components/PlaylistImage.svelte';
  import TrackRow from '$lib/components/TrackRow.svelte';
  import { getAudioPlayer, type PlaybackContext } from '$lib/states/audioPlayer.svelte';
  import { Sortable } from '$lib/states/sortable.svelte';

  import RoundDragIndicator from '~icons/ic/round-drag-indicator';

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
  let saveRequest = 0;

  async function moveTrack(trackId: string, toIndex: number) {
    const previous = tracks;
    const moved = previous.find((t) => t.id === trackId);
    if (!moved) return;

    const reordered = previous.filter((t) => t.id !== trackId);
    reordered.splice(toIndex, 0, moved);
    tracks = reordered;

    const request = ++saveRequest;
    const res = await fetch(`/api/playlist/${data.playlist.id}/track`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackIds: reordered.map((t) => t.id) })
    }).catch(() => null);

    // A newer move will reload the data
    if (request !== saveRequest) return;

    if (!res?.ok) {
      toast.error('Could not save the new track order');
      tracks = previous;
    }
    await invalidate('load:main');
  }

  const sorter = new Sortable({
    count: () => tracks.length,
    onmove: moveTrack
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
                <button
                  class={[
                    'flex w-8 touch-none items-center justify-center text-lg transition-opacity',
                    isDragged
                      ? 'text-primary cursor-grabbing'
                      : 'cursor-grab opacity-50 group-hover:opacity-100'
                  ]}
                  {...sorter.handleProps(track.id, index)}
                  title="Drag to reorder (or use arrow keys)"
                  aria-label="Reorder {track.title}"
                >
                  <RoundDragIndicator />
                </button>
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
