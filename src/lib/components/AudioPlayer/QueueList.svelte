<script lang="ts">
  import { quintOut } from 'svelte/easing';
  import { fly, slide } from 'svelte/transition';

  import { vibrate } from '$lib/actions/vibrate';
  import type { QueueEntry } from '$lib/states/audioPlayer.svelte';
  import { handleVibrate } from '$lib/utils';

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

  const AUTOSCROLL_EDGE = 56;
  const AUTOSCROLL_SPEED = 10;

  let listEl: HTMLDivElement | null = $state(null);
  let dragUid: string | null = $state(null);
  let dragStartIndex = $state(0);
  let dragTargetIndex = $state(0);
  let dragOffset = $state(0);
  let rowStep = $state(0);
  // Disables the shifting transitions for the frame in which the move gets committed
  let settling = $state(false);

  let startPointerY = 0;
  let lastPointerY = 0;
  let startScrollTop = 0;
  let scrollEl: HTMLElement | null = null;
  let autoScrollFrame: number | null = null;

  function getScrollParent(el: HTMLElement | null): HTMLElement | null {
    let node = el?.parentElement ?? null;
    while (node) {
      const { overflowY } = getComputedStyle(node);
      if (
        (overflowY === 'auto' || overflowY === 'scroll') &&
        node.scrollHeight > node.clientHeight
      ) {
        return node;
      }
      node = node.parentElement;
    }
    return null;
  }

  function updateDrag() {
    const scrollDelta = (scrollEl?.scrollTop ?? 0) - startScrollTop;
    dragOffset = lastPointerY - startPointerY + scrollDelta;
    const target = dragStartIndex + Math.round(dragOffset / (rowStep || 1));
    const clamped = Math.max(0, Math.min(entries.length - 1, target));
    if (clamped !== dragTargetIndex) {
      dragTargetIndex = clamped;
      handleVibrate(1);
    }
  }

  function autoScroll() {
    if (!dragUid) return;
    if (scrollEl) {
      const rect = scrollEl.getBoundingClientRect();
      if (lastPointerY < rect.top + AUTOSCROLL_EDGE) {
        scrollEl.scrollTop -= AUTOSCROLL_SPEED;
        updateDrag();
      } else if (lastPointerY > rect.bottom - AUTOSCROLL_EDGE) {
        scrollEl.scrollTop += AUTOSCROLL_SPEED;
        updateDrag();
      }
    }
    autoScrollFrame = requestAnimationFrame(autoScroll);
  }

  function onHandlePointerDown(e: PointerEvent, uid: string, index: number) {
    if (!sortable || !listEl || e.button !== 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);

    const rows = listEl.querySelectorAll<HTMLElement>('[data-queue-row]');
    const first = rows[0]?.getBoundingClientRect();
    const second = rows[1]?.getBoundingClientRect();
    rowStep = first && second ? second.top - first.top : (first?.height ?? 56);

    scrollEl = getScrollParent(listEl);
    startScrollTop = scrollEl?.scrollTop ?? 0;
    startPointerY = e.clientY;
    lastPointerY = e.clientY;
    dragStartIndex = index;
    dragTargetIndex = index;
    dragOffset = 0;
    dragUid = uid;
    handleVibrate(1);
    autoScrollFrame = requestAnimationFrame(autoScroll);
  }

  function onHandlePointerMove(e: PointerEvent) {
    if (!dragUid) return;
    lastPointerY = e.clientY;
    updateDrag();
  }

  function endDrag(commit: boolean) {
    if (!dragUid) return;
    if (autoScrollFrame !== null) cancelAnimationFrame(autoScrollFrame);
    autoScrollFrame = null;

    const uid = dragUid;
    const target = dragTargetIndex;
    const moved = target !== dragStartIndex;

    settling = true;
    dragUid = null;
    dragOffset = 0;
    if (commit && moved) {
      onmove?.(uid, target);
    }
    requestAnimationFrame(() => {
      settling = false;
    });
  }

  function onHandleKeyDown(e: KeyboardEvent, uid: string, index: number) {
    if (!sortable) return;
    if (e.key === 'ArrowUp' && index > 0) {
      e.preventDefault();
      onmove?.(uid, index - 1);
    } else if (e.key === 'ArrowDown' && index < entries.length - 1) {
      e.preventDefault();
      onmove?.(uid, index + 1);
    }
  }

  function shiftFor(index: number) {
    if (!dragUid || index === dragStartIndex) return 0;
    if (dragStartIndex < dragTargetIndex && index > dragStartIndex && index <= dragTargetIndex) {
      return -rowStep;
    }
    if (dragStartIndex > dragTargetIndex && index < dragStartIndex && index >= dragTargetIndex) {
      return rowStep;
    }
    return 0;
  }
</script>

<div bind:this={listEl} class="flex flex-col gap-1" role="list">
  {#each entries as entry, index (entry.uid)}
    {@const isDragged = dragUid === entry.uid}
    <div
      data-queue-row
      role="listitem"
      class={[
        'group/row',
        isDragged ? 'z-20' : 'z-0',
        !isDragged && !settling && 'transition-transform duration-200 ease-out'
      ]}
      style:transform={`translateY(${isDragged ? dragOffset : shiftFor(index)}px)`}
      in:fly={{ x: -12, duration: 250, easing: quintOut }}
      out:slide={{ duration: dragUid || settling ? 0 : 200, easing: quintOut }}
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
              onpointerdown={(e) => onHandlePointerDown(e, entry.uid, index)}
              onpointermove={onHandlePointerMove}
              onpointerup={() => endDrag(true)}
              onpointercancel={() => endDrag(false)}
              onkeydown={(e) => onHandleKeyDown(e, entry.uid, index)}
              onclick={(e) => e.stopPropagation()}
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
