<script lang="ts">
  import { backOut } from 'svelte/easing';
  import { scale } from 'svelte/transition';

  import { resolve } from '$app/paths';
  import { observeVisibility } from '#lib/actions/observeVisibility.ts';
  import { vibrate } from '#lib/actions/vibrate.ts';
  import ExpressiveShape from '#lib/components/ExpressiveShape.svelte';

  import RoundLabel from '~icons/ic/round-label';

  import type { PageData } from './$types';

  // Indexed by tier, from the tags with the fewest albums to the most
  const TONES = [
    {
      tile: 'bg-surface-variant text-on-surface',
      shape: 'text-primary/25'
    },
    {
      tile: 'bg-tertiary-container text-on-tertiary-container',
      shape: 'text-on-tertiary-container/15'
    },
    {
      tile: 'bg-primary-container text-on-primary-container',
      shape: 'text-on-primary-container/15'
    }
  ];

  interface Props {
    tag: PageData['tags'][0];
    index: number;
    /** Album count group, 0 for the fewest albums and 2 for the most */
    tier: 0 | 1 | 2;
  }

  let { tag, index, tier }: Props = $props();

  let visible = $state(false);
  const cappedDelay = $derived(Math.min(index * 30, 300));
  const tone = $derived(TONES[tier] ?? TONES[0]);
</script>

{#if visible}
  <a
    class={[
      'group focus-visible:outline-primary relative flex h-24 overflow-hidden rounded-[28px] p-4 transition-[border-radius,scale,filter] duration-300 ease-out hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.97] active:rounded-2xl',
      tone.tile
    ]}
    href={resolve(`/(app)/(authed)/tag/[id]`, { id: tag.id })}
    use:vibrate
    in:scale|global={{ duration: 400, easing: backOut, start: 0.85, delay: cappedDelay }}
  >
    <div class="z-10 flex min-w-0 flex-1 flex-col justify-between">
      <div
        class="line-clamp-2 pr-2 text-lg leading-tight font-extrabold tracking-tight wrap-break-word"
      >
        {tag.name}
      </div>
      <div class="truncate text-xs font-semibold opacity-75">
        {tag.albumCount} album{tag.albumCount !== 1 ? 's' : ''}
      </div>
    </div>
    <ExpressiveShape
      seed={tag.id}
      class="absolute -right-3 -bottom-6 size-22"
      shapeClass={tone.shape}
    >
      <RoundLabel
        class="-translate-x-1 -translate-y-1 -rotate-12 text-3xl transition-transform duration-500 group-hover:rotate-0"
      />
    </ExpressiveShape>
  </a>
{:else}
  <div
    class="h-24 w-full opacity-0"
    use:observeVisibility={{ onVisible: () => (visible = true) }}
    aria-hidden="true"
  ></div>
{/if}
