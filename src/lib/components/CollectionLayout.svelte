<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cubicInOut } from 'svelte/easing';
  import { fade } from 'svelte/transition';

  import scroll from '#lib/actions/scroll.svelte.ts';
  import type { PlaybackContext, QueueTrack } from '#lib/states/audioPlayer.svelte.ts';

  import CollectionActions from './CollectionActions.svelte';

  interface Props {
    tracks: QueueTrack[];
    context: PlaybackContext;
    image: Snippet;
    title: Snippet;
    subtitle?: Snippet;
    /** Extra information (release date, tags, ...), hidden when the header collapses */
    details?: Snippet;
    /** Buttons after the playback actions */
    actions?: Snippet;
    children: Snippet;
  }

  let { tracks, context, image, title, subtitle, details, actions, children }: Props = $props();

  let scrollTop = $state(0);
  let headerHeight = $state(0);
  let expandedHeight = $state(0);
  let collapsedHeight = $state(0);
  let titleEl = $state<HTMLElement>();
  let titleHeight = $state(0);
  let titleLines = $state(1);

  // The header shrinks exactly as much as the list scrolls
  let range = $derived.by(() => {
    if (!expandedHeight) return 1;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    return Math.max(1, expandedHeight - (collapsedHeight || 7 * rem));
  });
  let progress = $derived(Math.min(1, Math.max(0, scrollTop / range)));

  $effect(() => {
    if (!headerHeight) return;
    if (progress === 0) expandedHeight = headerHeight;
    else if (progress === 1) collapsedHeight = headerHeight;
  });

  // The expanded title never reflows, so its line count is stable while collapsing
  $effect(() => {
    if (!titleEl || !titleHeight) return;
    const lineHeight = parseFloat(getComputedStyle(titleEl).fontSize) * 1.2;
    titleLines = Math.max(1, Math.round(titleHeight / lineHeight));
  });
</script>

<div class="flex min-h-0 flex-1 flex-col" style:--p={progress} style:--title-lines={titleLines}>
  <!-- The header overlays the list, so collapsing it never resizes the scroll container -->
  <div
    bind:offsetHeight={headerHeight}
    class={[
      'collection-header @container absolute inset-x-0 top-0 z-10 transition-shadow',
      scrollTop > 10 && 'shadow-md'
    ]}
    in:fade|global={{ duration: 500, easing: cubicInOut }}
  >
    <div class="flex items-center gap-4">
      <div class="header-image flex-none overflow-clip rounded-md">
        {@render image()}
      </div>
      <div class="header-text flex min-w-0 flex-1 flex-col">
        <!-- Both copies keep a fixed font size and are scaled instead, so the text never rewraps while scrolling -->
        <div class="header-title relative font-bold">
          <div
            bind:this={titleEl}
            bind:offsetHeight={titleHeight}
            class="title-expanded line-clamp-2"
          >
            {@render title()}
          </div>
          <div class="title-collapsed absolute inset-x-0 top-0 line-clamp-1" aria-hidden="true">
            {@render title()}
          </div>
        </div>
        {#if subtitle}
          <div class="header-subtitle truncate">
            {@render subtitle()}
          </div>
        {/if}
        {#if details}
          <div class="header-details">
            {@render details()}
          </div>
        {/if}
      </div>
    </div>

    <div class="header-actions w-fit">
      <CollectionActions {tracks} {context} {actions} />
    </div>
  </div>

  <div
    class="isolate flex h-full flex-col overflow-auto"
    style:scroll-padding-top="{headerHeight}px"
    use:scroll
    onscrolltopchange={(e) => (scrollTop = e.detail.scrollTop)}
  >
    <div class="flex-none" style:height="{expandedHeight}px"></div>
    {@render children()}
  </div>
</div>

<style>
  .collection-header {
    --img: 6rem;
    /* Title sizes are unitless rem values so they can be divided into scale factors */
    --title: 1.5;
    --title-collapsed: 1.25;
    --title-scale: calc(1 - var(--p) * (1 - var(--title-collapsed) / var(--title)));
    --title-fade: clamp(0, var(--p) / 0.6, 1);
    --sub-size: 0.875rem;
    --sub-lh: 1.25rem;
    /* Collapsed action height (see CollectionActions) and its gap to the subtitle */
    --actions-h: 2rem;
    --actions-gap: 0.5rem;
    /* Collapsed, the image is exactly as tall as the title, subtitle and actions next to it */
    --img-collapsed: calc(
      var(--title-collapsed) * 1.2rem + var(--sub-lh) + var(--actions-gap) + var(--actions-h)
    );
    padding: calc(1rem - var(--p) * 0.25rem);
    background-color: color-mix(
      in oklab,
      var(--surface, #120b1a) calc(var(--p) * 85%),
      transparent
    );
    backdrop-filter: blur(calc(var(--p) * 12px));
  }

  @container (min-width: 28rem) {
    .collection-header {
      --img: 8rem;
      --title: 1.875;
    }
  }

  @container (min-width: 36rem) {
    .collection-header {
      --img: 10rem;
      --sub-size: 1rem;
      --sub-lh: 1.5rem;
    }
  }

  /* Matches CollectionActions; the header can't query itself, so this targets its children */
  @container (max-width: 25rem) {
    .header-image,
    .header-text,
    .header-actions {
      --actions-h: 1.75rem;
      --img-collapsed: calc(
        var(--title-collapsed) * 1.2rem + var(--sub-lh) + var(--actions-gap) + var(--actions-h)
      );
    }
  }

  .header-image {
    --size: calc(var(--img) - var(--p) * (var(--img) - var(--img-collapsed)));
    width: var(--size);
    height: var(--size);
  }

  .header-title {
    font-size: calc(var(--title) * var(--title-scale) * 1rem);
    line-height: 1.2;
    height: calc((var(--title-lines) - var(--p) * (var(--title-lines) - 1)) * 1.2em);
    overflow: hidden;
  }

  .title-expanded,
  .title-collapsed {
    transform-origin: left top;
  }

  /* Keeps the width it had when expanded, even as the shrinking image and padding free up room */
  .title-expanded {
    width: calc(100% - var(--p) * (var(--img) - var(--img-collapsed) + 0.5rem));
    font-size: calc(var(--title) * 1rem);
    transform: scale(var(--title-scale));
    opacity: calc(1 - var(--title-fade));
  }

  .title-collapsed {
    font-size: calc(var(--title-collapsed) * 1rem);
    transform: scale(calc(var(--title-scale) * var(--title) / var(--title-collapsed)));
    opacity: var(--title-fade);
  }

  .header-subtitle {
    font-size: var(--sub-size);
    line-height: var(--sub-lh);
  }

  .header-details {
    max-height: calc((1 - var(--p)) * 5rem);
    opacity: max(0, 1 - var(--p) * 2);
    overflow: hidden;
    font-size: var(--sub-size);
    line-height: var(--sub-lh);
  }

  /* Reserves the room the actions slide into below the subtitle */
  .header-text {
    padding-bottom: calc(var(--p) * (var(--actions-gap) + var(--actions-h)));
  }

  /* Below the header when expanded, next to the image under the subtitle when collapsed */
  .header-actions {
    margin-top: calc(0.75rem - var(--p) * (0.75rem + var(--actions-h)));
    margin-left: calc(var(--p) * (var(--img-collapsed) + 1rem));
  }
</style>
