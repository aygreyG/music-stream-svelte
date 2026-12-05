<script lang="ts">
  import { flip } from 'svelte/animate';
  import { fade } from 'svelte/transition';

  import CollectionLayout from '$lib/components/CollectionLayout.svelte';
  import PlaylistImage from '$lib/components/PlaylistImage.svelte';
  import TrackRow from '$lib/components/TrackRow.svelte';
  import { getAudioPlayer, type PlaybackContext } from '$lib/states/audioPlayer.svelte';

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
</script>

<div class="flex h-full w-full flex-col">
  <CollectionLayout tracks={data.playlist.tracks} context={playbackContext}>
    {#snippet image()}
      <div class="flex h-full w-full items-center justify-center">
        <PlaylistImage albumSet={data.albumSet} />
      </div>
    {/snippet}
    {#snippet title()}
      {data.playlist.name}
    {/snippet}
    {#snippet subtitle()}
      {#if data.playlist.tracks.length > 0}
        {data.playlist.tracks.length} track{data.playlist.tracks.length !== 1 ? 's' : ''}
      {/if}
    {/snippet}

    {#each data.playlist.tracks as track, index (track.id)}
      <div
        class={['w-full flex-none', index === data.playlist.tracks.length - 1 && 'pb-2']}
        animate:flip={{ duration: 250 }}
      >
        <TrackRow
          handleClick={() => {
            audioPlayer.playTrack(data.playlist.tracks, index, true, playbackContext);
          }}
          {track}
          user={data.user}
          currentPlaylistId={data.playlist.id}
          delay={250 + index * 30}
        />
      </div>
    {:else}
      <div in:fade|global={{ duration: 250 }} class="px-4 text-center text-xl">
        There are no tracks in this playlist.
      </div>
    {/each}
  </CollectionLayout>
</div>
