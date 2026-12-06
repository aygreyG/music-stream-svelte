<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements';

  import RoundDragIndicator from '~icons/ic/round-drag-indicator';

  interface Props extends HTMLButtonAttributes {
    dragging: boolean;
  }

  let { dragging, ...rest }: Props = $props();
</script>

<button
  class={[
    'flex w-8 touch-none items-center justify-center text-lg transition-opacity',
    dragging ? 'text-primary cursor-grabbing' : 'cursor-grab opacity-50 group-hover:opacity-100'
  ]}
  title="Drag to reorder (or use arrow keys)"
  {...rest}
>
  <RoundDragIndicator />
</button>
