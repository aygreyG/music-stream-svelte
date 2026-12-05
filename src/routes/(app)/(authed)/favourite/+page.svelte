<script lang="ts">
  import { flip } from 'svelte/animate';
  import { fade } from 'svelte/transition';

  import CollectionLayout from '$lib/components/CollectionLayout.svelte';
  import PlaylistImage from '$lib/components/PlaylistImage.svelte';
  import TrackRow from '$lib/components/TrackRow.svelte';
  import { getAudioPlayer, type PlaybackContext } from '$lib/states/audioPlayer.svelte';

  import HeartFill from '~icons/iconamoon/heart-fill';

  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  const audioPlayer = getAudioPlayer();
  const playbackContext = $derived<PlaybackContext>({
    type: 'favourites',
    id: 'favourites',
    title: 'Favourites'
  });
</script>

<div class="flex h-full w-full flex-col">
  <CollectionLayout tracks={data.favouriteTracks} context={playbackContext}>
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
      {#if data.favouriteTracks.length > 0}
        {data.favouriteTracks.length} track{data.favouriteTracks.length !== 1 ? 's' : ''}
      {/if}
    {/snippet}

    {#each data.favouriteTracks as track, index (track.id)}
      <div
        class={['w-full flex-none', index === data.favouriteTracks.length - 1 && 'pb-2']}
        animate:flip={{ duration: 250 }}
      >
        <TrackRow
          handleClick={() => {
            audioPlayer.playTrack(data.favouriteTracks, index, true, playbackContext);
          }}
          {track}
          user={data.user}
          delay={250 + index * 30}
        />
      </div>
    {:else}
      <div in:fade|global={{ duration: 250 }} class="px-4 text-center text-xl">
        You haven't added any favourites yet. Use the heart icon on any track to add it here.
      </div>
    {/each}
  </CollectionLayout>
</div>
