<script lang="ts">
  import { getAudioPlayer } from '#lib/states/audioPlayer.svelte.ts';
  import { deviceInfo } from '#lib/states/deviceInfo.svelte.ts';

  interface Props {
    currentString: string;
    durationString: string;
    prevSeekTime: number;
    duration?: number;
    currentTime?: number;
    bufferedRanges: { start: number; end: number }[];
    class?: string;
  }

  let {
    currentString,
    durationString,
    duration,
    currentTime = $bindable(0),
    prevSeekTime = $bindable(0),
    bufferedRanges = [],
    class: className = ''
  }: Props = $props();

  const audioPlayer = getAudioPlayer();
</script>

<div class={['flex items-center justify-between gap-2 whitespace-nowrap sm:order-2', className]}>
  <div class={['timer', !audioPlayer.currentTrack && 'opacity-0']}>
    {currentString}
  </div>
  <div class="flex w-full items-center justify-between overflow-clip rounded-full">
    <input
      class="styled-range z-10 w-full opacity-85"
      type="range"
      min="0"
      max={duration || 0}
      step="0.01"
      bind:value={currentTime}
      disabled={!duration}
      aria-label="Progress bar"
      oninput={() => {
        if (
          navigator &&
          'vibrate' in navigator &&
          matchMedia('(prefers-reduced-motion: no-preference)').matches &&
          deviceInfo.isMobile.current &&
          currentTime &&
          Math.abs(currentTime - prevSeekTime) > 0.5
        ) {
          prevSeekTime = currentTime;
          navigator.vibrate(1);
        }
      }}
    />
    {#if duration}
      {#each bufferedRanges as range (range.start)}
        <div
          class="bg-primary/50 absolute h-4 blur-[2px]"
          style="width: {((range.end - range.start) / duration) * 100}%; left: {(range.start /
            duration) *
            100}%;"
        ></div>
      {/each}
    {/if}
  </div>
  <div class={['timer', !audioPlayer.currentTrack && 'opacity-0']}>
    {durationString}
  </div>
</div>

<style lang="postcss">
  @reference "../../../app.css";

  .timer {
    @apply font-mono font-bold transition-opacity;
  }
</style>
