<script lang="ts">
  import { Pane, PaneGroup, PaneResizer, type PaneAPI } from 'paneforge';
  import { onMount, tick } from 'svelte';
  import { cubicOut, quintOut } from 'svelte/easing';
  import { fade, fly } from 'svelte/transition';
  import Swiper from 'swiper';
  import { EffectCoverflow } from 'swiper/modules';

  import { vibrate } from '$lib/actions/vibrate';
  import type { SignedInUser } from '$lib/shared/types';
  import { getAudioPlayer, getContextHref } from '$lib/states/audioPlayer.svelte';
  import { deviceInfo } from '$lib/states/deviceInfo.svelte';

  import RoundKeyboardArrowDown from '~icons/ic/round-keyboard-arrow-down';
  import RoundLyrics from '~icons/ic/round-lyrics';
  import RoundPlaylistPlay from '~icons/ic/round-playlist-play';
  import RoundQueueMusic from '~icons/ic/round-queue-music';
  import RoundVolumeDown from '~icons/ic/round-volume-down';
  import RoundVolumeMute from '~icons/ic/round-volume-mute';
  import RoundVolumeOff from '~icons/ic/round-volume-off';
  import RoundVolumeUp from '~icons/ic/round-volume-up';

  import AlbumImage from '../AlbumImage.svelte';

  import 'swiper/css';
  import 'swiper/css/effect-coverflow';

  import { beforeNavigate, goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { handleVibrate, sortArtists } from '$lib/utils';

  import MarqueeText from '../MarqueeText.svelte';
  import ClearQueueModal from './ClearQueueModal.svelte';
  import Controls from './Controls.svelte';
  import Lyrics from './Lyrics.svelte';
  import ProgressBar from './ProgressBar.svelte';
  import Queue from './Queue.svelte';
  import SaveQueueModal from './SaveQueueModal.svelte';
  import Visualizer from './Visualizer.svelte';

  interface Props {
    user?: SignedInUser | null;
    onclose: () => void;
    onstop: () => void;
    currentTime?: number;
    duration?: number;
    currentString?: string;
    durationString?: string;
    repeat?: boolean;
    volume?: number;
    analyser?: AnalyserNode | null;
    bufferedRanges?: { start: number; end: number }[];
  }

  let {
    user = null,
    onclose,
    onstop,
    currentTime = $bindable(0),
    duration = 0,
    currentString = '--:--',
    durationString = '--:--',
    repeat = $bindable(false),
    volume = $bindable(0.3),
    analyser = null,
    bufferedRanges = []
  }: Props = $props();

  const audioPlayer = getAudioPlayer();

  let swiperContainer: HTMLDivElement | null = $state(null);
  let swiperInstance: Swiper | null = $state(null);
  let verticalSwiperEl: HTMLDivElement | null = $state(null);
  let verticalSwiper: Swiper | null = null;
  // The album art is the middle slide, so the progress starts halfway
  let verticalProgress = $state(0.5);
  let clampedProgress = $derived(Math.min(1, Math.max(0, verticalProgress)) || 0);
  let settling = $state(false);
  let prevSeekTime = $state(0);
  let lastPlayedIndex = $state(audioPlayer.currentIndex);
  let prevVolume = $state(0.3);
  let saveModalOpen = $state(false);
  let clearModalOpen = $state(false);

  // Lyrics panel state
  let lyricsOpen = $state(false);

  const MOBILE_VIEWS = ['queue', 'art', 'lyrics'] as const;
  type MobileView = (typeof MOBILE_VIEWS)[number];
  let mobileView = $state<MobileView>('art');
  let mobileLyricsView = $derived(mobileView === 'lyrics');
  // Mount the queue slightly before it is fully swiped into view, so the slide is not empty while swiping
  let mobileQueueMounted = $derived(mobileView === 'queue' || verticalProgress < 0.5);

  /** How "active" a dot is (0..1) based on the vertical swiper progress */
  function dotActivity(index: number) {
    const position = clampedProgress * (MOBILE_VIEWS.length - 1);
    return Math.max(0, 1 - Math.abs(position - index));
  }

  function setMobileView(view: MobileView) {
    settling = true;
    mobileView = view;
  }

  let contextHref = $derived(
    audioPlayer.playbackContext?.type !== 'album'
      ? getContextHref(audioPlayer.playbackContext)
      : null
  );

  let queuePane = $state<PaneAPI>();
  let lyricsPane = $state<PaneAPI>();

  function toggleQueue() {
    if (queuePane?.isCollapsed()) {
      queuePane?.expand();
      audioPlayer.fullScreenQueueOpen = true;
    } else {
      queuePane?.collapse();
      audioPlayer.fullScreenQueueOpen = false;
    }
  }

  function toggleLyrics() {
    if (lyricsPane?.isCollapsed()) {
      lyricsPane?.expand();
      lyricsOpen = true;
    } else {
      lyricsPane?.collapse();
      lyricsOpen = false;
    }
  }

  function updateVolume(e: WheelEvent) {
    volume = Math.max(0, Math.min(1, volume + (e.deltaY < 0 ? 0.05 : -0.05)));
  }

  onMount(() => {
    const initialIndex = audioPlayer.currentIndex;
    if (!swiperContainer) return;

    swiperInstance = new Swiper(swiperContainer, {
      modules: [EffectCoverflow],
      effect: 'coverflow',
      grabCursor: true,
      centeredSlides: true,
      slidesPerView: 1.4,
      spaceBetween: 8,
      coverflowEffect: {
        rotate: 15,
        stretch: 0,
        depth: 100,
        modifier: 2,
        slideShadows: false
      },
      initialSlide: initialIndex,
      speed: 400,
      on: {
        slideChangeTransitionEnd: (sw) => {
          const newIndex = sw?.activeIndex ?? 0;
          if (newIndex !== lastPlayedIndex) {
            lastPlayedIndex = newIndex;
            audioPlayer.playAtIndex(newIndex);
            handleVibrate(1);
          }
        },
        touchEnd: (sw) => {
          const newIndex = sw?.activeIndex ?? 0;
          if (newIndex !== lastPlayedIndex) {
            lastPlayedIndex = newIndex;
            audioPlayer.playAtIndex(newIndex);
            handleVibrate(1);
          }
        }
      }
    });

    if (swiperInstance.activeIndex !== initialIndex) {
      swiperInstance.slideTo(initialIndex, 0, false);
    }

    // Panes can be restored as expanded from the saved layout
    tick().then(() => {
      if (queuePane) audioPlayer.fullScreenQueueOpen = !queuePane.isCollapsed();
      if (lyricsPane) lyricsOpen = !lyricsPane.isCollapsed();
    });

    // Initialize vertical swiper on mobile only (avoids clipping coverflow depth on desktop)
    if (
      deviceInfo.isMobile.current &&
      window.matchMedia('(max-width: 639px)').matches &&
      verticalSwiperEl
    ) {
      verticalSwiper = new Swiper(verticalSwiperEl, {
        direction: 'vertical',
        initialSlide: MOBILE_VIEWS.indexOf('art'),
        slidesPerView: 1,
        speed: 280,
        resistanceRatio: 0.5,
        wrapperClass: 'v-swiper-wrapper',
        slideClass: 'v-swiper-slide',
        spaceBetween: 50,
        noSwipingSelector: '.lyrics-scroll-zone, .queue-scroll-zone',
        on: {
          progress: (_sw, progress) => {
            verticalProgress = progress;
          },
          touchStart: () => {
            settling = false;
          },
          touchEnd: () => {
            settling = true;
          },
          slideChangeTransitionEnd: (sw) => {
            settling = false;
            const view = MOBILE_VIEWS[sw.activeIndex] ?? 'art';
            if (view !== mobileView) {
              mobileView = view;
              handleVibrate(1);
            }
          }
        }
      });
    }

    return () => {
      if (swiperInstance) swiperInstance.destroy();
      if (verticalSwiper) verticalSwiper.destroy();
    };
  });

  let lastEntriesKey = audioPlayer.entries.map((e) => e.uid).join(',');

  // Sync the coverflow when the queue or the current track changes externally
  $effect(() => {
    if (!swiperInstance) return;
    const entriesKey = audioPlayer.entries.map((e) => e.uid).join(',');
    const targetIndex = audioPlayer.currentIndex;

    tick().then(() => {
      if (!swiperInstance || swiperInstance.destroyed) return;
      const entriesChanged = entriesKey !== lastEntriesKey;
      if (entriesChanged) {
        lastEntriesKey = entriesKey;
        swiperInstance.update();
      }
      if (swiperInstance.activeIndex !== targetIndex) {
        lastPlayedIndex = targetIndex;
        swiperInstance.slideTo(targetIndex, entriesChanged ? 0 : 400);
      }
    });
  });

  // Keep vertical swiper in sync when the mobile view is changed programmatically
  $effect(() => {
    const target = MOBILE_VIEWS.indexOf(mobileView);
    if (verticalSwiper && verticalSwiper.activeIndex !== target) {
      verticalSwiper.slideTo(target, 280);
    }
  });

  beforeNavigate((navigation) => {
    if (navigation.type === 'popstate') {
      navigation.cancel();
      onclose();
    }
  });
</script>

{#snippet trackInfo()}
  <div class="mx-auto h-24 w-full max-w-sm px-4">
    {#if audioPlayer.currentTrack}
      {#key audioPlayer.currentTrack.id}
        <div
          class="absolute inset-x-0 text-center"
          in:fade|global={{ duration: 300, easing: quintOut, delay: 150 }}
          out:fade|global={{ duration: 200, easing: quintOut }}
        >
          <MarqueeText indefinite speed={40} class="text-2xl">
            <h1 class="text-on-surface text-2xl font-bold">
              {audioPlayer.currentTrack.title}
            </h1>
          </MarqueeText>
          <div class="text-on-surface-variant truncate text-lg">
            {#each sortArtists(audioPlayer.currentTrack.artists, audioPlayer.currentTrack.album.albumArtist.name) as artist, index (artist.id)}
              {@const shouldHaveComma =
                audioPlayer.currentTrack.artists.length > 1 &&
                index != audioPlayer.currentTrack.artists.length - 1}
              <button
                onclick={() => {
                  goto(resolve(`/(app)/(authed)/artist/[id]`, { id: artist.id }));
                  onclose();
                }}
                class={[shouldHaveComma && 'mr-1']}
              >
                {artist.name}{#if shouldHaveComma},{/if}
              </button>
            {/each}
          </div>
          <button
            onclick={() => {
              goto(
                resolve(`/(app)/(authed)/album/[id]`, {
                  id: audioPlayer.currentTrack!.album.id
                })
              );
              onclose();
            }}
            class="text-on-surface-variant mt-1 block w-full truncate text-base"
          >
            {audioPlayer.currentTrack.album.title}
          </button>
        </div>
      {/key}
    {/if}
  </div>
{/snippet}

<div
  id="fullscreen-player"
  class="bg-surface fixed inset-0 z-100 flex flex-col"
  in:fly={{ y: 100, duration: 300, easing: cubicOut }}
  out:fly={{ y: 100, duration: 300, easing: cubicOut }}
>
  <!-- Header -->
  <div class="z-10 flex items-center justify-between p-4 pb-0">
    <!-- Left: queue toggle (desktop) + playing context (mobile) -->
    <div class="flex items-center max-sm:max-w-1/3">
      <button
        onclick={toggleQueue}
        class={[
          'active:text-primary hidden p-2 text-xl transition-colors sm:flex',
          audioPlayer.fullScreenQueueOpen ? 'text-primary' : 'text-on-surface-variant'
        ]}
        aria-label="Toggle queue"
        use:vibrate
      >
        <RoundQueueMusic />
      </button>
      {#if audioPlayer.playbackContext && contextHref}
        <a
          href={contextHref}
          onclick={onclose}
          class="text-on-surface-variant line-clamp-1 text-sm tracking-wide sm:hidden"
          use:vibrate
          title={audioPlayer.playbackContext.title}
        >
          <RoundPlaylistPlay class="inline align-top text-lg" />
          {audioPlayer.playbackContext.title}
        </a>
      {/if}
    </div>

    <div
      class="text-on-surface absolute left-1/2 -translate-x-1/2 text-sm font-semibold tracking-wide"
    >
      Now Playing
    </div>

    <!-- Right: lyrics toggle (desktop), queue toggle (mobile) + close -->
    <div class="flex items-center gap-1">
      <button
        onclick={toggleLyrics}
        class={[
          'active:text-primary hidden p-2 text-lg transition-colors sm:flex',
          lyricsOpen ? 'text-primary' : 'text-on-surface-variant'
        ]}
        aria-label="Toggle lyrics"
        use:vibrate
      >
        <RoundLyrics />
      </button>
      <button
        onclick={onclose}
        class="text-on-surface-variant active:text-primary rounded-full p-2 text-3xl transition-colors"
        aria-label="Close full screen player"
        use:vibrate
      >
        <RoundKeyboardArrowDown />
      </button>
    </div>
  </div>

  <PaneGroup direction="horizontal" autoSaveId="fullscreen-player" class="min-h-0 flex-1">
    <!-- Left: queue panel (desktop) -->
    {#if !deviceInfo.isMobile.current}
      <Pane
        bind:this={queuePane}
        defaultSize={0}
        minSize={20}
        maxSize={40}
        collapsible={true}
        collapsedSize={0}
        order={1}
        onCollapse={() => (audioPlayer.fullScreenQueueOpen = false)}
        onExpand={() => (audioPlayer.fullScreenQueueOpen = true)}
        class="min-h-0 min-w-0 overflow-hidden"
      >
        <div class="bg-surface z-10 flex h-full w-full flex-col rounded-tr-xl pb-4 pl-4">
          <div class="bg-surface-container/60 flex min-h-0 flex-1 flex-col rounded-xl">
            {#if audioPlayer.fullScreenQueueOpen}
              <Queue
                onsave={() => (saveModalOpen = true)}
                onclear={() => (clearModalOpen = true)}
                onnavigate={onclose}
              />
            {/if}
          </div>
        </div>
      </Pane>
      <PaneResizer
        class="hover:after:bg-primary/40 data-active:after:bg-primary/80 z-10 after:absolute after:inset-0 after:w-1 after:rounded-full after:transition-colors after:content-['']"
      />
    {/if}

    <!-- Center: main content -->
    <Pane defaultSize={50} minSize={33} order={2} class="min-h-0 min-w-0">
      <div class="flex h-full min-w-0 flex-1 flex-col">
        <Visualizer
          {analyser}
          class="pointer-events-none absolute inset-x-0 bottom-0 h-32 w-full opacity-15 motion-reduce:hidden"
        />

        <div class="flex min-h-0 flex-1 flex-col items-center justify-center max-sm:py-2">
          <div class="flex w-full max-w-lg items-center max-sm:min-h-0 max-sm:flex-1">
            <!-- Vertical dot indicators — left outer side, mobile only -->
            <div
              class="bg-surface/50 absolute left-1 z-10 flex flex-col items-center justify-center gap-2 self-center rounded-full p-2 backdrop-blur-md sm:hidden"
            >
              {#each MOBILE_VIEWS as view, index (view)}
                {#if view === 'art' || deviceInfo.isMobile.current}
                  <button
                    onclick={() => setMobileView(view)}
                    style="--a: {dotActivity(index)}"
                    class={['dot w-1.5 flex-none rounded-full', settling && 'dot-settle']}
                    aria-label={view === 'art'
                      ? 'Show album art'
                      : view === 'lyrics'
                        ? 'Show lyrics'
                        : 'Show queue'}
                  ></button>
                {/if}
              {/each}
            </div>

            <div class="relative min-w-0 flex-1 max-sm:h-full">
              <div
                bind:this={verticalSwiperEl}
                role="region"
                aria-label={mobileView === 'art'
                  ? 'Album art (swipe down for the queue, up for lyrics)'
                  : mobileView === 'lyrics'
                    ? 'Lyrics'
                    : 'Queue'}
                class="w-full max-sm:h-full max-sm:overflow-y-clip max-sm:rounded-2xl"
              >
                <div class="v-swiper-wrapper max-sm:h-full">
                  {#if deviceInfo.isMobile.current}
                    <!-- Slide 0: queue — mobile only -->
                    <div class="v-swiper-slide relative flex flex-col pl-5 sm:hidden">
                      <div class="min-h-0 flex-1 mask-b-from-90%">
                        {#if mobileQueueMounted}
                          <Queue
                            compact
                            onsave={() => (saveModalOpen = true)}
                            onclear={() => (clearModalOpen = true)}
                            onnavigate={onclose}
                          />
                        {/if}
                      </div>
                      <!-- Swipe area: the list itself scrolls instead of swiping -->
                      <div
                        class="flex h-7 flex-none items-center justify-center"
                        aria-hidden="true"
                      >
                        <div class="bg-on-surface-variant/40 h-1 w-10 rounded-full"></div>
                      </div>
                    </div>
                  {/if}

                  <!-- Slide 1: coverflow album art (default) -->
                  <div
                    class="v-swiper-slide max-sm:flex max-sm:flex-col max-sm:items-center max-sm:justify-center max-sm:gap-6"
                  >
                    <div
                      bind:this={swiperContainer}
                      class="swiper fullscreen-swiper w-full max-w-lg max-sm:py-4"
                    >
                      <div class="swiper-wrapper items-center">
                        {#each audioPlayer.entries as entry, index (entry.uid)}
                          <div class="swiper-slide">
                            <div
                              class="h-md:max-sm:max-w-60 h-sm:max-sm:max-w-48 relative mx-auto aspect-square w-full max-w-70 sm:max-w-80"
                            >
                              <div
                                class={[
                                  'bg-primary pointer-events-none absolute -inset-1 rounded-3xl blur-lg transition-all duration-500',
                                  index === audioPlayer.currentIndex && mobileView === 'art'
                                    ? 'opacity-25'
                                    : 'opacity-0'
                                ]}
                              ></div>
                              <div
                                class={[
                                  'relative aspect-square w-full overflow-hidden rounded-2xl transition-all duration-300',
                                  index !== audioPlayer.currentIndex && 'scale-90 opacity-40'
                                ]}
                              >
                                <AlbumImage album={entry.track.album} />
                              </div>
                            </div>
                          </div>
                        {/each}
                      </div>
                    </div>
                    <div class="w-full sm:hidden">
                      {@render trackInfo()}
                    </div>
                  </div>

                  {#if deviceInfo.isMobile.current}
                    <!-- Slide 2: lyrics — mobile only -->
                    <div
                      class="v-swiper-slide relative flex flex-col items-center justify-center sm:hidden"
                    >
                      <!-- Same box the lyrics had before the swiper filled the full height; the bottom padding fits the delay controls -->
                      <div class="aspect-[1.4] max-h-85 w-full py-8 pl-4.5">
                        <div class="absolute inset-x-0 top-0 z-10 h-1/3"></div>
                        {#if mobileLyricsView}
                          <Lyrics
                            trackId={audioPlayer.currentTrack?.id ?? null}
                            {currentTime}
                            autoScroll={mobileLyricsView}
                          />
                        {/if}
                      </div>
                      {#if mobileLyricsView}
                        <div in:fade={{ duration: 100 }} class="mt-6 w-full">
                          {@render trackInfo()}
                        </div>
                      {/if}
                    </div>
                  {/if}
                </div>
              </div>
            </div>
          </div>

          <!-- Track info -->
          <div class="mt-8 w-full max-w-sm max-sm:hidden">
            {@render trackInfo()}
          </div>
        </div>

        <div class="w-full px-6 py-2">
          <ProgressBar
            class="mx-auto max-w-3xl"
            {currentString}
            {bufferedRanges}
            {duration}
            {durationString}
            bind:currentTime
            bind:prevSeekTime
          />
        </div>

        <div
          class="@container relative z-10 flex items-center justify-center pb-12 sm:pt-4 sm:pb-8"
        >
          <Controls bind:repeat {onstop} />
          <div
            class="hidden w-24 items-center gap-2 @md:absolute @lg:right-4 @lg:flex @xl:right-12 @3xl:w-40"
            onwheel={updateVolume}
          >
            <button
              onclick={() => {
                if (volume === 0) {
                  volume = prevVolume;
                } else {
                  prevVolume = volume;
                  volume = 0;
                }
              }}
              aria-label="Mute"
              use:vibrate
            >
              {#if volume === 0}
                <RoundVolumeOff class="text-primary text-2xl transition-colors duration-500" />
              {:else if volume < 0.3}
                <RoundVolumeMute class="text-primary text-2xl transition-colors duration-500" />
              {:else if volume < 0.7}
                <RoundVolumeDown class="text-primary text-2xl transition-colors duration-500" />
              {:else}
                <RoundVolumeUp class="text-primary text-2xl transition-colors duration-500" />
              {/if}
            </button>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              bind:value={volume}
              class="styled-range h-4! w-24"
              aria-label="Volume bar"
            />
          </div>
        </div>
      </div>
    </Pane>

    {#if !deviceInfo.isMobile.current}
      <!-- Right: lyrics panel (desktop) -->
      <PaneResizer
        class="hover:after:bg-primary/40 data-active:after:bg-primary/80 z-10 after:absolute after:inset-0 after:w-1 after:-translate-x-full after:rounded-full after:transition-colors after:content-['']"
      />
      <Pane
        bind:this={lyricsPane}
        defaultSize={0}
        minSize={25}
        maxSize={60}
        collapsible={true}
        collapsedSize={0}
        order={3}
        onCollapse={() => (lyricsOpen = false)}
        onExpand={() => (lyricsOpen = true)}
        class="min-h-0 min-w-0 overflow-hidden"
      >
        <div class="bg-surface z-10 flex h-full w-full flex-col rounded-tl-xl pr-4 pb-4">
          <div class="bg-surface-container/60 flex min-h-0 flex-1 overflow-hidden rounded-xl">
            {#if lyricsOpen}
              <Lyrics
                trackId={audioPlayer.currentTrack?.id ?? null}
                {currentTime}
                autoScroll={true}
              />
            {/if}
          </div>
        </div>
      </Pane>
    {/if}
  </PaneGroup>

  {#if saveModalOpen}
    <div class="absolute inset-0 z-50">
      <SaveQueueModal {user} onclose={() => (saveModalOpen = false)} onnavigate={onclose} />
    </div>
  {/if}

  {#if clearModalOpen}
    <div class="absolute inset-0 z-50">
      <ClearQueueModal onclose={() => (clearModalOpen = false)} />
    </div>
  {/if}
</div>

<style lang="postcss">
  @reference "../../../app.css";

  .fullscreen-swiper {
    overflow: visible;
  }

  .fullscreen-swiper :global(.swiper-wrapper) {
    align-items: center;
    overflow: visible !important;
  }

  .fullscreen-swiper :global(.swiper-slide) {
    overflow: visible !important;
    transition:
      opacity 0.3s ease,
      transform 0.3s ease;
  }

  .fullscreen-swiper :global(.swiper-slide-active) {
    z-index: 10;
  }

  /*
    Custom classes for the vertical Swiper to avoid colliding with Swiper's
    built-in .swiper-wrapper / .swiper-slide rules.
  */
  :global(.v-swiper-wrapper) {
    display: flex;
    flex-direction: column;
    width: 100%;
    will-change: transform;
  }

  :global(.v-swiper-slide) {
    flex-shrink: 0;
    width: 100%;
    position: relative;
  }

  .dot {
    height: calc(0.375rem + 0.875rem * var(--a));
    background-color: color-mix(
      in oklab,
      var(--primary, #d4c3ff) calc(var(--a) * 100%),
      color-mix(in oklab, var(--on-surface, #f1dfff) 30%, transparent)
    );
  }

  .dot-settle {
    transition:
      height 280ms ease,
      background-color 280ms ease;
  }
</style>
