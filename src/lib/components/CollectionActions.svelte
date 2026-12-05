<script lang="ts">
  import { toast } from 'svelte-sonner';
  import { quintOut } from 'svelte/easing';
  import { fly } from 'svelte/transition';

  import { vibrate } from '$lib/actions/vibrate';
  import {
    getAudioPlayer,
    undoAction,
    type PlaybackContext,
    type QueueTrack
  } from '$lib/states/audioPlayer.svelte';

  import RoundAddToQueue from '~icons/ic/round-add-to-queue';
  import RoundPause from '~icons/ic/round-pause';
  import RoundPlayArrow from '~icons/ic/round-play-arrow';
  import RoundQueuePlayNext from '~icons/ic/round-queue-play-next';
  import PlaylistShuffleFill from '~icons/iconamoon/playlist-shuffle-fill';

  interface Props {
    tracks: QueueTrack[];
    context: PlaybackContext;
    delay?: number;
    class?: string;
  }

  let { tracks, context, delay = 0, class: className = '' }: Props = $props();

  const player = getAudioPlayer();

  let isContextPlaying = $derived(
    player.playbackContext?.id === context.id &&
      player.playbackContext?.type === context.type &&
      player.currentEntry?.source === 'context'
  );
  let showPause = $derived(isContextPlaying && !player.paused);
  let disabled = $derived(tracks.length === 0);
  let trackCountLabel = $derived(`${tracks.length} track${tracks.length === 1 ? '' : 's'}`);

  function play() {
    if (isContextPlaying) {
      player.togglePlay();
    } else {
      player.playAll(tracks, context);
    }
  }

  function addToQueue() {
    player.addToQueue(tracks);
    toast.info(`Added ${trackCountLabel} to queue`);
  }

  function playNext() {
    const undo = player.playNextInQueue(tracks, context);
    toast.info(`${trackCountLabel} will play next`, undoAction(undo));
  }
</script>

<div
  class={['actions flex items-center', className]}
  in:fly|global={{ duration: 500, x: -20, easing: quintOut, delay }}
>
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
  <button
    class="action btn btn-tonal btn-icon"
    onclick={() => player.playShuffled(tracks, context)}
    {disabled}
    title="Shuffle play"
    aria-label="Shuffle play"
    use:vibrate
  >
    <PlaylistShuffleFill />
  </button>
  <button
    class="action btn btn-tonal btn-icon"
    onclick={playNext}
    {disabled}
    title="Play next"
    aria-label="Play next"
    use:vibrate
  >
    <RoundQueuePlayNext />
  </button>
  <button
    class="action btn btn-tonal btn-icon"
    onclick={addToQueue}
    {disabled}
    title="Add to queue"
    aria-label="Add to queue"
    use:vibrate
  >
    <RoundAddToQueue />
  </button>
</div>

<style>
  /* Sizes are driven by --p (0..1), set by a collapsing header; without one the buttons stay full size */
  .actions {
    gap: calc(0.5rem - var(--p, 0) * 0.125rem);
  }

  .action {
    --btn-size: calc(2.75rem - var(--p, 0) * 0.75rem);
    font-size: calc(1.25rem - var(--p, 0) * 0.25rem);
  }

  .play {
    gap: calc((1 - var(--p, 0)) * 0.375rem);
    padding-left: calc(0.875rem - var(--p, 0) * 0.55rem);
    padding-right: calc(1.25rem - var(--p, 0) * 0.925rem);
  }

  .play.square {
    --btn-radius: calc(var(--btn-h) / 4);
  }

  .play :global(.play-icon) {
    font-size: calc(1.5rem - var(--p, 0) * 0.375rem);
  }

  .label {
    max-width: calc((1 - var(--p, 0)) * 4rem);
    overflow: hidden;
    font-size: 1rem;
    white-space: nowrap;
    opacity: max(0, 1 - var(--p, 0) * 1.5);
  }
</style>
