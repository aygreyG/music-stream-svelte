import { tick } from 'svelte';
import { toast } from 'svelte-sonner';
import type { Attachment } from 'svelte/attachments';

import { invalidate } from '$app/navigation';
import { handleVibrate } from '#lib/utils.ts';

const AUTOSCROLL_EDGE = 56;
const AUTOSCROLL_SPEED = 10;

interface SortableOptions {
  count: () => number;
  onmove: (id: string, toIndex: number) => void;
}

function getScrollParent(el: HTMLElement): HTMLElement | null {
  let node = el.parentElement;
  while (node) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

/**
 * Drag and keyboard reordering for a vertical list: attach `list` to the element whose children
 * are the rows, translate each row by `offsetFor` and spread `handleProps` on its drag handle.
 */
export class Sortable {
  dragId: string | null = $state(null);
  /** Set for the frame the move is committed in, to skip transitions */
  settling = $state(false);

  #startIndex = $state(0);
  #targetIndex = $state(0);
  #offset = $state(0);
  #rowStep = $state(0);

  #options: SortableOptions;
  #listEl: HTMLElement | null = null;
  #scrollEl: HTMLElement | null = null;
  #startPointerY = 0;
  #lastPointerY = 0;
  #startScrollTop = 0;
  #frame: number | null = null;

  constructor(options: SortableOptions) {
    this.#options = options;
  }

  list: Attachment<HTMLElement> = (node) => {
    this.#listEl = node;
    return () => {
      this.#end(false);
      this.#listEl = null;
    };
  };

  offsetFor(id: string, index: number) {
    if (!this.dragId) return 0;
    if (id === this.dragId) return this.#offset;

    const from = this.#startIndex;
    const to = this.#targetIndex;
    if (from < to && index > from && index <= to) return -this.#rowStep;
    if (from > to && index < from && index >= to) return this.#rowStep;
    return 0;
  }

  handleProps(id: string, index: number) {
    return {
      onpointerdown: (e: PointerEvent) => this.#start(e, id, index),
      onpointermove: (e: PointerEvent) => this.#move(e),
      onpointerup: () => this.#end(true),
      onpointercancel: () => this.#end(false),
      onkeydown: (e: KeyboardEvent) => this.#keydown(e, id, index),
      onclick: (e: MouseEvent) => e.stopPropagation(),
      ondblclick: (e: MouseEvent) => e.stopPropagation()
    };
  }

  #updateDrag() {
    const scrollDelta = (this.#scrollEl?.scrollTop ?? 0) - this.#startScrollTop;
    this.#offset = this.#lastPointerY - this.#startPointerY + scrollDelta;
    const target = this.#startIndex + Math.round(this.#offset / (this.#rowStep || 1));
    const clamped = Math.max(0, Math.min(this.#options.count() - 1, target));
    if (clamped !== this.#targetIndex) {
      this.#targetIndex = clamped;
      handleVibrate(1);
    }
  }

  #autoScroll = () => {
    const scrollEl = this.#scrollEl;
    if (scrollEl) {
      const rect = scrollEl.getBoundingClientRect();
      // scroll-padding-top marks content overlaying the container, e.g. a header
      const top = rect.top + (parseFloat(getComputedStyle(scrollEl).scrollPaddingTop) || 0);
      const direction =
        this.#lastPointerY < top + AUTOSCROLL_EDGE
          ? -1
          : this.#lastPointerY > rect.bottom - AUTOSCROLL_EDGE
            ? 1
            : 0;
      if (direction) {
        scrollEl.scrollTop += direction * AUTOSCROLL_SPEED;
        this.#updateDrag();
      }
    }
    this.#frame = requestAnimationFrame(this.#autoScroll);
  };

  #start(e: PointerEvent, id: string, index: number) {
    if (!this.#listEl || e.button !== 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);

    const [first, second] = [...this.#listEl.children].map((row) => row.getBoundingClientRect());
    this.#rowStep = second ? second.top - first.top : (first?.height ?? 0);

    this.#scrollEl = getScrollParent(this.#listEl);
    this.#startScrollTop = this.#scrollEl?.scrollTop ?? 0;
    this.#startPointerY = this.#lastPointerY = e.clientY;
    this.#startIndex = this.#targetIndex = index;
    this.#offset = 0;
    this.dragId = id;
    handleVibrate(1);
    this.#frame = requestAnimationFrame(this.#autoScroll);
  }

  #move(e: PointerEvent) {
    if (!this.dragId) return;
    this.#lastPointerY = e.clientY;
    this.#updateDrag();
  }

  #end(commit: boolean) {
    if (!this.dragId) return;
    if (this.#frame !== null) cancelAnimationFrame(this.#frame);
    this.#frame = null;

    if (commit && this.#targetIndex !== this.#startIndex) {
      this.#options.onmove(this.dragId, this.#targetIndex);
    }
    this.settling = true;
    this.dragId = null;
    this.#offset = 0;
    requestAnimationFrame(() => (this.settling = false));
  }

  #keydown(e: KeyboardEvent, id: string, index: number) {
    const toIndex = e.key === 'ArrowUp' ? index - 1 : e.key === 'ArrowDown' ? index + 1 : -1;
    if (toIndex < 0 || toIndex >= this.#options.count()) return;

    e.preventDefault();
    const handle = e.currentTarget as HTMLElement;
    this.#options.onmove(id, toIndex);
    // Moving the row in the DOM drops focus
    tick().then(() => handle.focus());
  }
}

interface TrackReorderOptions<T> {
  get: () => T[];
  set: (tracks: T[]) => void;
  /** PATCH endpoint taking the full `trackIds` order */
  url: () => string;
}

/** Moves a track optimistically and saves the new order, rolling back if saving fails */
export function createTrackReorder<T extends { id: string }>(options: TrackReorderOptions<T>) {
  let saveRequest = 0;

  return async (trackId: string, toIndex: number) => {
    const previous = options.get();
    const moved = previous.find((t) => t.id === trackId);
    if (!moved) return;

    const reordered = previous.filter((t) => t.id !== trackId);
    reordered.splice(toIndex, 0, moved);
    options.set(reordered);

    const request = ++saveRequest;
    const res = await fetch(options.url(), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackIds: reordered.map((t) => t.id) })
    }).catch(() => null);

    // A newer move will reload the data
    if (request !== saveRequest) return;

    if (!res?.ok) {
      toast.error('Could not save the new track order');
      options.set(previous);
    }
    await invalidate('load:main');
  };
}
