<script lang="ts">
  import type { Snippet } from 'svelte';

  import { hashString, SHAPES } from '#lib/shapes.ts';

  interface Props {
    /** Picks the shape, the same seed always gives the same shape */
    seed: string;
    class?: string;
    /** Classes for the shape itself, its fill is currentColor */
    shapeClass?: string;
    children?: Snippet;
  }

  let { seed, class: className = '', shapeClass = '', children }: Props = $props();

  const shape = $derived(SHAPES[hashString(seed) % SHAPES.length]);
</script>

<div class={['flex items-center justify-center', className]}>
  <svg
    class={[
      'expressive-shape pointer-events-none absolute inset-0 size-full overflow-visible',
      shapeClass
    ]}
    style:--shape-turn="{shape.turn}deg"
    viewBox="0 0 100 100"
    aria-hidden="true"
  >
    <path d={shape.path} fill="currentColor" />
  </svg>
  <div class="relative flex items-center justify-center">
    {@render children?.()}
  </div>
</div>

<style>
  .expressive-shape {
    transition:
      rotate 700ms cubic-bezier(0.34, 1.56, 0.64, 1),
      scale 500ms cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  @media (prefers-reduced-motion: no-preference) {
    :global(.group:hover) .expressive-shape,
    :global(.group:focus-visible) .expressive-shape {
      rotate: var(--shape-turn);
      scale: 1.08;
    }
  }
</style>
