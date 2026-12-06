<script lang="ts">
  import type { Snippet } from 'svelte';
  import { toast } from 'svelte-sonner';
  import { quintOut } from 'svelte/easing';
  import { fly } from 'svelte/transition';

  import { vibrate } from '#lib/actions/vibrate.ts';
  import {
    getAudioPlayer,
    undoAction,
    type PlaybackContext,
    type QueueTrack
  } from '#lib/states/audioPlayer.svelte.ts';

  import RoundAddToQueue from '~icons/ic/round-add-to-queue';
  import RoundPause from '~icons/ic/round-pause';
  import RoundPlayArrow from '~icons/ic/round-play-arrow';
  import RoundQueuePlayNext from '~icons/ic/round-queue-play-next';
  import PlaylistShuffleFill from '~icons/iconamoon/playlist-shuffle-fill';

  interface Props {
    tracks: QueueTrack[];
    context: PlaybackContext;
    /** Appended to the row, inherits the action size */
    actions?: Snippet;
  }

  let { tracks, context, actions }: Props = $props();

  const player = getAudioPlayer();

  let isContextPlaying = $derived(
    player.playbackContext?.id === context.id && player.playbackContext.type === context.type
  );
  let showPause = $derived(isContextPlaying && !player.paused);
  let disabled = $derived(tracks.length === 0);
  let trackCountLabel = $derived(`${tracks.length} track${tracks.length === 1 ? '' : 's'}`);

  function play() {
    if (isContextPlaying) player.togglePlay();
    else player.playAll(tracks, context);
  }

  const secondaryActions = [
    {
      label: 'Shuffle play',
      icon: PlaylistShuffleFill,
      onclick: () => player.playShuffled(tracks, context)
    },
    {
      label: 'Play next',
      icon: RoundQueuePlayNext,
      onclick: () => {
        const undo = player.playNextInQueue(tracks, context);
        toast.info(`${trackCountLabel} will play next`, undoAction(undo));
      }
    },
    {
      label: 'Add to queue',
      icon: RoundAddToQueue,
      onclick: () => {
        player.addToQueue(tracks);
        toast.info(`Added ${trackCountLabel} to queue`);
      }
    }
  ];
</script>

<div class="actions flex items-center" in:fly|global={{ duration: 500, x: -20, easing: quintOut }}>
  <button
    class={['action play btn btn-filled', showPause && 'square']}
    onclick={play}
    {disabled}
    aria-label={showPause ? 'Pause' : 'Play all'}
    use:vibrate
  >
    {#if showPause}
      <RoundPause class="play-icon" />
      <span class="label">Pause</span>
    {:else}
      <RoundPlayArrow class="play-icon" />
      <span class="label">Play</span>
    {/if}
  </button>
  {#each secondaryActions as action (action.label)}
    <button
      class="action btn btn-tonal btn-icon"
      onclick={action.onclick}
      {disabled}
      title={action.label}
      aria-label={action.label}
      use:vibrate
    >
      <action.icon />
    </button>
  {/each}
  {@render actions?.()}
</div>

<style>
  /* --p (0..1) is set by the collapsing header */
  .actions {
    --action-size: 2.75rem;
    --action-size-collapsed: 2rem;
    --action-gap: 0.5rem;
    --action-gap-collapsed: 0.375rem;
    --play-label: 1;
    /* On the row so `actions` buttons inherit it */
    --btn-size: calc(
      var(--action-size) - var(--p, 0) * (var(--action-size) - var(--action-size-collapsed))
    );
    --btn-icon-text: calc(1.25rem - var(--p, 0) * 0.25rem);
    gap: calc(var(--action-gap) - var(--p, 0) * (var(--action-gap) - var(--action-gap-collapsed)));
  }

  /* 25rem is 450px, the root font is 18px */
  @container (max-width: 25rem) {
    .actions {
      --action-size: 2.5rem;
      --action-size-collapsed: 1.75rem;
      --action-gap: 0.375rem;
      --action-gap-collapsed: 0.25rem;
    }
  }

  @container (max-width: 22rem) {
    .actions {
      --play-label: 0;
    }
  }

  .play {
    --label-p: max(var(--p, 0), 1 - var(--play-label));
    gap: calc((1 - var(--label-p)) * 0.375rem);
    padding-left: calc(0.875rem - var(--label-p) * 0.875rem);
    padding-right: calc(1.25rem - var(--label-p) * 1.25rem);
    min-width: var(--btn-size);
  }

  .play.square {
    --btn-radius: calc(var(--btn-h) / 4);
  }

  .play :global(.play-icon) {
    font-size: calc(1.5rem - var(--p, 0) * 0.375rem);
  }

  .label {
    max-width: calc((1 - var(--label-p)) * 4rem);
    overflow: hidden;
    font-size: 1rem;
    white-space: nowrap;
    opacity: max(0, 1 - var(--label-p) * 1.5);
  }
</style>
