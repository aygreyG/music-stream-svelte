<script lang="ts">
  import { onMount } from 'svelte';
  import { toast } from 'svelte-sonner';
  import { quintOut } from 'svelte/easing';
  import { slide } from 'svelte/transition';

  import { vibrate } from '#lib/actions/vibrate.ts';
  import { getAudioPlayer, getContextHref, undoAction } from '#lib/states/audioPlayer.svelte.ts';

  import RoundArrowDropDown from '~icons/ic/round-arrow-drop-down';
  import RoundClearAll from '~icons/ic/round-clear-all';
  import RoundPlaylistAdd from '~icons/ic/round-playlist-add';
  import HistoryFill from '~icons/iconamoon/history-fill';

  import QueueItem from './QueueItem.svelte';
  import QueueList from './QueueList.svelte';

  interface Props {
    compact?: boolean;
    onsave?: () => void;
    /** Replaces clearing right away, e.g. to ask for confirmation */
    onclear?: () => void;
    onnavigate?: () => void;
  }

  let { compact = false, onsave, onclear, onnavigate }: Props = $props();

  const CONTEXT_PAGE_SIZE = 100;
  const TOP_FADE = 16;

  const player = getAudioPlayer();

  let scrollEl: HTMLDivElement | null = $state(null);
  let nowPlayingEl: HTMLDivElement | null = $state(null);
  let historyOpen = $state(false);
  let scrollTop = $state(0);
  let contextLimit = $state(CONTEXT_PAGE_SIZE);

  let contextHref = $derived(getContextHref(player.upcomingContext));
  let visibleContext = $derived(player.nextFromContext.slice(0, contextLimit));
  let hasUpcoming = $derived(player.nextFromContext.length + player.laterInQueue.length > 0);

  function scrollToNowPlaying() {
    if (!scrollEl || !nowPlayingEl) return;
    scrollEl.scrollTo({ top: nowPlayingEl.offsetTop - 8, behavior: 'instant' });
  }

  function playQueuedNext(uid: string) {
    const entry = player.laterInQueue.find((e) => e.uid === uid);
    const undo = player.playEntryNext(uid);
    if (entry) toast.info(`"${entry.track.title}" will play next`, undoAction(undo));
  }

  onMount(scrollToNowPlaying);
</script>

<div class="@container flex h-full min-h-0 w-full flex-col">
  <div
    class={[
      'queue-swipe-zone flex flex-none items-center gap-2',
      compact ? 'px-2 pb-2' : 'p-3 pb-2'
    ]}
  >
    <h2 class="text-on-surface flex-1 text-lg font-bold">Queue</h2>
    {#if onsave}
      <button
        class="btn btn-tonal pr-4 pl-3 @max-3xs:w-(--btn-h) @max-3xs:px-0"
        onclick={onsave}
        disabled={!player.currentEntry}
        title="Save queue as playlist"
        use:vibrate
      >
        <RoundPlaylistAdd class="text-lg" />
        <span class="@max-3xs:hidden">Save</span>
      </button>
    {/if}
    {#if hasUpcoming}
      <button
        class="btn btn-icon btn-ghost"
        onclick={() => (onclear ? onclear() : player.clearUpcoming())}
        title="Clear everything up next"
        aria-label="Clear everything up next"
        use:vibrate
      >
        <RoundClearAll />
      </button>
    {/if}
  </div>

  <div
    bind:this={scrollEl}
    class={[
      'queue-scroll-zone flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain mask-t-from-[calc(100%-var(--top-fade))]',
      compact ? 'px-1 pb-4' : 'px-2 pb-4'
    ]}
    style:--top-fade="{Math.min(scrollTop / TOP_FADE, 1) * 10}%"
    onscroll={(e) => (scrollTop = e.currentTarget.scrollTop)}
  >
    {#if player.history.length > 0}
      <div class="flex-none">
        <button
          class="section-label hover:text-on-surface flex min-h-8 w-full items-center gap-2 rounded-full px-2 transition-colors"
          onclick={() => (historyOpen = !historyOpen)}
          aria-expanded={historyOpen}
          use:vibrate
        >
          <HistoryFill class="text-sm" />
          <span class="flex-1 text-left">Previously played ({player.history.length})</span>
          <RoundArrowDropDown
            class={['text-xl transition-transform duration-300', historyOpen && 'rotate-180']}
          />
        </button>
        {#if historyOpen}
          <div transition:slide={{ duration: 250, easing: quintOut }} class="pb-2">
            <QueueList
              entries={player.history}
              {compact}
              onplay={player.playEntry}
              onremove={player.removeEntry}
            />
          </div>
        {/if}
      </div>
    {/if}

    {#if player.currentEntry}
      <div bind:this={nowPlayingEl} class="flex-none pb-2">
        <div class="section-label flex min-h-8 items-center gap-2 px-2">Now playing</div>
        <QueueItem track={player.currentEntry.track} active {compact} />
      </div>
    {/if}

    {#if player.nextFromContext.length > 0}
      <div class="flex-none pb-2">
        <div class="section-label flex min-h-8 items-center gap-2 px-2">
          <span class="min-w-0 flex-1 truncate">
            Next from:
            {#if player.upcomingContext && contextHref}
              <a
                href={contextHref}
                class="text-on-surface tracking-normal normal-case hover:underline"
                onclick={() => onnavigate?.()}
              >
                {player.upcomingContext.title}
              </a>
            {:else}
              <span class="text-on-surface tracking-normal normal-case">
                {player.upcomingContext?.title ?? 'Current queue'}
              </span>
            {/if}
          </span>
        </div>
        <QueueList
          entries={visibleContext}
          sortable
          {compact}
          onplay={player.playEntry}
          onremove={player.removeEntry}
          onmove={(uid, index) => player.moveEntry(uid, index, 'context')}
          onplaynext={(uid) => player.moveEntry(uid, 0, 'context')}
        />
        {#if player.nextFromContext.length > contextLimit}
          <button
            class="btn btn-sm btn-text mx-auto mt-2 flex"
            onclick={() => (contextLimit += CONTEXT_PAGE_SIZE)}
            use:vibrate
          >
            Show more ({player.nextFromContext.length - contextLimit} left)
          </button>
        {/if}
      </div>
    {/if}

    {#if player.laterInQueue.length > 0}
      <div class="flex-none pb-2" transition:slide={{ duration: 250, easing: quintOut }}>
        <div class="section-label flex min-h-8 items-center gap-2 px-2">
          <span class="min-w-0 flex-1 truncate">Later in queue</span>
          <button class="btn btn-sm btn-text" onclick={() => player.clearQueue()} use:vibrate>
            Clear
          </button>
        </div>
        <QueueList
          entries={player.laterInQueue}
          sortable
          {compact}
          onplay={player.playEntry}
          onremove={player.removeEntry}
          onmove={(uid, index) => player.moveEntry(uid, index, 'queue')}
          onplaynext={playQueuedNext}
        />
      </div>
    {/if}

    {#if !hasUpcoming}
      <div class="text-on-surface-variant px-4 py-6 text-center text-sm text-balance">
        Nothing up next. Use “Add to queue” on any track, album or playlist to line it up here.
      </div>
    {/if}
  </div>
</div>
