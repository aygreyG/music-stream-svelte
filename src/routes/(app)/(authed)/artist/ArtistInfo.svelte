<script lang="ts">
  import { backOut } from 'svelte/easing';
  import { scale } from 'svelte/transition';

  import { resolve } from '$app/paths';
  import { observeVisibility } from '#lib/actions/observeVisibility.ts';
  import { vibrate } from '#lib/actions/vibrate.ts';
  import ExpressiveShape from '#lib/components/ExpressiveShape.svelte';
  import { hashString } from '#lib/shapes.ts';

  import RoundMusicNote from '~icons/ic/round-music-note';
  import MusicAlbumFill from '~icons/iconamoon/music-album-fill';

  import type { Prisma } from '../../../../generated/prisma-client/client';

  type ArtistInfoType = Prisma.ArtistGetPayload<{
    select: { id: true; name: true; _count: { select: { albums: true; tracks: true } } };
  }>;

  const TONES = [
    { shape: 'text-primary-container', text: 'text-on-primary-container' },
    { shape: 'text-tertiary-container', text: 'text-on-tertiary-container' },
    { shape: 'text-secondary', text: 'text-on-secondary' },
    { shape: 'text-inverse-primary', text: 'text-on-surface' }
  ];

  interface Props {
    artist: ArtistInfoType;
    index: number;
  }

  let { artist, index }: Props = $props();

  let visible = $state(false);
  const cappedDelay = $derived(Math.min(index * 30, 300));
  const tone = $derived(TONES[hashString(artist.name) % TONES.length]);

  // Names with more words than this fall back to the first two initials
  const MAX_INITIALS = 5;

  const initials = $derived.by(() => {
    const words = artist.name.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word));
    const letters = words
      .slice(0, words.length <= MAX_INITIALS ? MAX_INITIALS : 2)
      .map((word) => Array.from(word).find((char) => /[\p{L}\p{N}]/u.test(char)) ?? '');
    return letters.join('').toUpperCase() || '?';
  });
</script>

{#if visible}
  <a
    class="group bg-surface-container hover:bg-surface-variant/70 focus-visible:outline-primary flex h-full items-center gap-3 rounded-[28px] p-3 pr-4 transition-[border-radius,scale,background-color] duration-300 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.97] active:rounded-2xl"
    href={resolve(`/(app)/(authed)/artist/[id]`, { id: artist.id })}
    in:scale|global={{ duration: 400, easing: backOut, start: 0.85, delay: cappedDelay }}
    use:vibrate
  >
    <ExpressiveShape seed={artist.id} class="size-14 flex-none" shapeClass={tone.shape}>
      <span
        class={[
          'font-black tracking-tight',
          initials.length > 2 ? 'text-base' : 'text-lg',
          tone.text
        ]}
      >
        {initials}
      </span>
    </ExpressiveShape>
    <div class="flex min-w-0 flex-col gap-1">
      <div class="line-clamp-2 leading-tight font-bold wrap-break-word" title={artist.name}>
        {artist.name}
      </div>
      <div class="flex flex-wrap gap-1">
        {#if artist._count.albums > 0}
          <span
            class="bg-primary/15 text-primary inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold"
            title="{artist._count.albums} album{artist._count.albums !== 1 ? 's' : ''}"
          >
            <MusicAlbumFill class="text-sm" />
            {artist._count.albums}<span class="sr-only">
              album{artist._count.albums !== 1 ? 's' : ''}
            </span>
          </span>
        {/if}
        {#if artist._count.tracks > 0}
          <span
            class="bg-tertiary/15 text-tertiary inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold"
            title="{artist._count.tracks} track{artist._count.tracks !== 1 ? 's' : ''}"
          >
            <RoundMusicNote class="text-sm" />
            {artist._count.tracks}<span class="sr-only">
              track{artist._count.tracks !== 1 ? 's' : ''}
            </span>
          </span>
        {/if}
      </div>
    </div>
  </a>
{:else}
  <div
    class="h-full min-h-20 w-full opacity-0"
    use:observeVisibility={{ onVisible: () => (visible = true) }}
    aria-hidden="true"
  ></div>
{/if}
