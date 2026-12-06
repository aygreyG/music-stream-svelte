<script lang="ts">
  import { vibrate } from '#lib/actions/vibrate.ts';
  import { getAudioPlayer } from '#lib/states/audioPlayer.svelte.ts';

  import Modal from '../Modal.svelte';

  interface Props {
    onclose: () => void;
  }

  let { onclose }: Props = $props();

  const player = getAudioPlayer();

  let count = $derived(player.nextFromContext.length + player.laterInQueue.length);

  function clear() {
    player.clearUpcoming();
    onclose();
  }
</script>

<Modal title="Clear queue?" {onclose}>
  <div class="flex flex-col gap-4 p-5">
    <p class="text-on-surface-variant text-sm">
      {count} upcoming track{count === 1 ? '' : 's'} will be removed. The current track keeps playing.
    </p>
    <div class="flex justify-end gap-2">
      <button class="btn btn-text" onclick={onclose} use:vibrate> Cancel </button>
      <button class="btn btn-danger" onclick={clear} use:vibrate> Clear </button>
    </div>
  </div>
</Modal>
