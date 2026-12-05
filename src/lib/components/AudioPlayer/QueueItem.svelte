<script lang="ts">
  import type { Snippet } from 'svelte';

  import { vibrate } from '$lib/actions/vibrate';
  import type { QueueTrack } from '$lib/states/audioPlayer.svelte';
  import { sortArtists } from '$lib/utils';

  import AlbumImage from '../AlbumImage.svelte';

  interface Props {
    track: QueueTrack;
    active?: boolean;
    dragging?: boolean;
    compact?: boolean;
    onclick?: () => void;
    actions?: Snippet;
    leading?: Snippet;
  }

  let {
    track,
    active = false,
    dragging = false,
    compact = false,
    onclick,
    actions,
    leading
  }: Props = $props();
</script>

<div
  class={[
    'flex items-center gap-1 pr-1 transition-[background-color,box-shadow,border-radius,scale] duration-200',
    active && 'bg-primary-container text-on-primary-container',
    dragging
      ? 'bg-surface-container scale-102 rounded-lg shadow-xl'
      : ['rounded-2xl', !active && 'hover:bg-surface-variant/50']
  ]}
>
  <button
    class={[
      'flex min-w-0 flex-1 items-center gap-3 text-left',
      compact ? 'p-1.5' : 'p-2',
      active && 'cursor-default'
    ]}
    onclick={() => onclick?.()}
    title={track.title}
    use:vibrate
  >
    {@render leading?.()}
    <div
      class={[
        'flex-none overflow-clip transition-[border-radius] duration-300',
        compact ? 'size-9' : 'size-10',
        // Unlike rounded-full, a percentage can be transitioned
        active ? 'rounded-[50%]' : 'rounded-lg'
      ]}
    >
      <AlbumImage album={track.album} maxSize="s" />
    </div>
    <div class="flex min-w-0 flex-1 flex-col">
      <span
        class={[
          'truncate text-sm font-bold',
          active ? 'text-on-primary-container' : 'text-on-surface'
        ]}
      >
        {track.title}
      </span>
      <span
        class={[
          'truncate text-xs font-medium',
          active ? 'text-on-primary-container/80' : 'text-on-surface-variant'
        ]}
      >
        {sortArtists(track.artists, track.album.albumArtist.name)
          .map((a) => a.name)
          .join(', ')}
      </span>
    </div>
  </button>
  {@render actions?.()}
</div>
