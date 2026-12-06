<script lang="ts">
  import { onMount } from 'svelte';
  import { cubicInOut, quintOut } from 'svelte/easing';
  import { fade, fly } from 'svelte/transition';

  import { resolve } from '$app/paths';
  import { vibrate } from '#lib/actions/vibrate.ts';
  import AlbumImage from '#lib/components/AlbumImage.svelte';
  import CollectionLayout from '#lib/components/CollectionLayout.svelte';
  import TrackRow from '#lib/components/TrackRow.svelte';
  import { getExpressiveScheme, schemeToCSS } from '#lib/materialColors.ts';
  import { ROLE } from '#lib/shared/consts.ts';
  import type { PlaybackContext } from '#lib/states/audioPlayer.svelte.ts';

  import RoundEdit from '~icons/ic/round-edit';
  import AlbumIcon from '~icons/iconamoon/music-album';

  import type { PageData } from './$types';
  import EditModal from './EditModal.svelte';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  let animate: boolean = $state(false);
  let editModalOpen: boolean = $state(false);
  const discInfo = $derived.by(() => {
    let multipleDiscs = false;
    const discChangeIndexes: number[] = [];
    let lastDiscNumber: number | null = null;

    data.album.tracks.forEach((track, index) => {
      const discNumber = parseInt(track.discNumber || '1', 10);
      if (lastDiscNumber === null) {
        lastDiscNumber = discNumber;
      } else if (discNumber !== lastDiscNumber) {
        multipleDiscs = true;
        discChangeIndexes.push(index);
        lastDiscNumber = discNumber;
      }
    });

    return {
      multipleDiscs,
      discChangeIndexes
    };
  });

  let queueTracks = $derived(data.album.tracks.map((t) => ({ ...t, album: data.album })));

  let playbackContext = $derived<PlaybackContext>({
    type: 'album',
    id: data.album.id,
    title: data.album.title
  });
  let schemeStyle = $state('');

  $effect(() => {
    if (data.album.id) {
      getExpressiveScheme(data.album.id, data.album.albumArtId).then((scheme) => {
        schemeStyle = schemeToCSS(scheme);
      });
    }
  });

  onMount(() => {
    animate = true;
  });
</script>

{#key data.album.id}
  <div
    class="bg-surface text-on-surface absolute top-0 left-0 flex h-full w-full flex-col overflow-hidden transition-colors duration-300"
    style={schemeStyle}
  >
    {#if animate}
      <div
        in:fade|global={{ duration: 500, easing: cubicInOut, delay: 100 }}
        class="absolute top-0 left-0 h-full w-full opacity-20 blur-xs"
      >
        <AlbumImage key={data.album.updatedAt.toISOString()} blur album={data.album} maxSize="s" />
      </div>
    {/if}
    <div class="to-surface flex h-full flex-col bg-radial from-transparent from-60%">
      <CollectionLayout tracks={queueTracks} context={playbackContext}>
        {#snippet image()}
          <div class="group h-full w-full">
            <AlbumImage key={data.album.updatedAt.toISOString()} album={data.album} />
            {#if data.user?.role !== ROLE.USER}
              <!-- Fades out while the header collapses -->
              <div
                class="pointer-events-none absolute inset-0 *:pointer-events-auto"
                style="opacity: max(0, 1 - var(--p, 0) * 2)"
              >
                <div
                  class="bg-surface-dim/80 absolute bottom-0 left-0 flex gap-2 rounded-tr-md rounded-bl-md backdrop-blur-xs transition-all group-hover:opacity-100 focus-within:opacity-100 sm:opacity-0"
                >
                  <button
                    use:vibrate
                    onclick={() => (editModalOpen = true)}
                    aria-label="Edit album art"
                  >
                    <RoundEdit
                      class="text-primary/70 hover:text-primary p-1 text-3xl transition-colors"
                    />
                  </button>
                </div>
              </div>
            {/if}
          </div>
        {/snippet}
        {#snippet title()}
          {data.album.title}
        {/snippet}
        {#snippet subtitle()}
          <a
            class="font-semibold hover:underline"
            href={resolve(`/(app)/(authed)/artist/[id]`, { id: data.album.albumArtistId })}
            use:vibrate
          >
            {data.album.albumArtist.name}
          </a>
        {/snippet}
        {#snippet details()}
          {#if data.album.releaseDate}
            <div>
              {data.album.releaseDate}
            </div>
          {/if}
          {#if data.tags}
            <div class="flex w-full gap-1.5 overflow-x-auto py-1 pr-6">
              {#each data.tags as tag (tag.id)}
                <a
                  href={resolve(`/(app)/(authed)/tag/[id]`, { id: tag.id })}
                  class="bg-primary/20 hover:bg-primary/30 text-primary h-fit rounded-md px-1.5 py-0.5 text-xs whitespace-nowrap transition-colors"
                  use:vibrate
                >
                  {tag.name}
                </a>
              {/each}
            </div>
          {/if}
        {/snippet}

        {#each data.album.tracks as track, index (track.id)}
          {#if track.discNumber !== null && discInfo.multipleDiscs && (index === 0 || discInfo.discChangeIndexes.includes(index))}
            <div
              in:fly|global={{ delay: 250 + index * 30, duration: 500, easing: quintOut, x: -20 }}
              class={['px-4 font-semibold', index !== 0 && 'mt-4']}
            >
              <AlbumIcon class="inline-block align-text-bottom font-normal" />
              Disc {track.discNumber}
            </div>
          {/if}
          <div class={['w-full flex-none', index === data.album.tracks.length - 1 && 'pb-2']}>
            <TrackRow
              showAlbumName={false}
              track={{ ...track, album: data.album }}
              delay={250 + index * 30}
              user={data.user}
              currentAlbumId={data.album.id}
            />
          </div>
        {/each}
      </CollectionLayout>
    </div>
    {#if editModalOpen}
      <EditModal onclose={() => (editModalOpen = false)} album={data.album} />
    {/if}
  </div>
{/key}
