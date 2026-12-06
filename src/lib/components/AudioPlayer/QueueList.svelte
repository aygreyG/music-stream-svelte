<script lang="ts">
  import { quintOut } from 'svelte/easing';
  import { fly, slide } from 'svelte/transition';

  import { vibrate } from '#lib/actions/vibrate.ts';
  import type { QueueEntry } from '#lib/states/audioPlayer.svelte.ts';
  import { Sortable } from '#lib/states/sortable.svelte.ts';

  import RoundClose from '~icons/ic/round-close';
  import RoundDragIndicator from '~icons/ic/round-drag-indicator';
  import RoundQueuePlayNext from '~icons/ic/round-queue-play-next';

  import QueueItem from './QueueItem.svelte';

  interface Props {
    entries: QueueEntry[];
    sortable?: boolean;
    compact?: boolean;
    onplay: (uid: string) => void;
    onremove: (uid: string) => void;
    onmove?: (uid: string, toIndex: number) => void;
    onplaynext?: (uid: string) => void;
  }

  let {
    entries,
    sortable = false,
    compact = false,
    onplay,
    onremove,
    onmove,
    onplaynext
  }: Props = $props();

  const sorter = new Sortable({
    count: () => entries.length,
    onmove: (uid, toIndex) => onmove?.(uid, toIndex)
  });
</script>

<div {@attach sorter.list} class="flex flex-col gap-1" role="list">
  {#each entries as entry, index (entry.uid)}
    {@const isDragged = sorter.dragId === entry.uid}
    <div
      role="listitem"
      class={[
        'group/row',
        isDragged ? 'z-20' : 'z-0',
        !isDragged && !sorter.settling && 'transition-transform duration-200 ease-out'
      ]}
      style:transform={`translateY(${sorter.offsetFor(entry.uid, index)}px)`}
      in:fly={{ x: -12, duration: 250, easing: quintOut }}
      out:slide={{ duration: sorter.dragId || sorter.settling ? 0 : 200, easing: quintOut }}
    >
      <QueueItem
        track={entry.track}
        {compact}
        dragging={isDragged}
        onclick={() => onplay(entry.uid)}
      >
        {#snippet actions()}
          {#if onplaynext && !compact}
            <button
              class="btn btn-sm btn-icon btn-ghost hidden group-focus-within/row:flex group-hover/row:flex"
              onclick={(e) => {
                e.stopPropagation();
                onplaynext(entry.uid);
              }}
              title="Play next"
              aria-label="Play {entry.track.title} next"
              use:vibrate
            >
              <RoundQueuePlayNext />
            </button>
          {/if}
          <button
            class={[
              'btn btn-sm btn-icon btn-ghost hover:text-error hover:bg-error/10',
              compact ? 'flex' : 'hidden group-focus-within/row:flex group-hover/row:flex'
            ]}
            onclick={(e) => {
              e.stopPropagation();
              onremove(entry.uid);
            }}
            title="Remove from queue"
            aria-label="Remove {entry.track.title} from queue"
            use:vibrate
          >
            <RoundClose />
          </button>
          {#if sortable}
            <button
              class={[
                'btn btn-sm btn-icon btn-ghost touch-none text-xl',
                isDragged ? 'text-primary cursor-grabbing' : 'cursor-grab'
              ]}
              {...sorter.handleProps(entry.uid, index)}
              title="Drag to reorder (or use arrow keys)"
              aria-label="Reorder {entry.track.title}"
            >
              <RoundDragIndicator />
            </button>
          {/if}
        {/snippet}
      </QueueItem>
    </div>
  {/each}
</div>
