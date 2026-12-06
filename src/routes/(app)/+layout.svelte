<script lang="ts">
  import { onMount, type Snippet } from 'svelte';

  import AudioPlayer from '#lib/components/AudioPlayer/index.ts';
  import NavBar from '#lib/components/NavBar.svelte';
  import { initDeviceInfo } from '#lib/states/deviceInfo.svelte.ts';

  import type { PageData } from './(authed)/$types';

  interface Props {
    data: PageData;
    children?: Snippet;
  }

  let { data, children }: Props = $props();

  onMount(() => {
    const cleanup = initDeviceInfo();
    return cleanup;
  });
</script>

<div class="flex h-full w-full flex-col gap-1">
  <div class="flex min-h-0 flex-1 gap-1">
    <NavBar user={data.user} appVersion={data.APP_VERSION} />
    <div
      id="app-main-panel"
      class="bg-surface relative h-full min-w-0 flex-1 overflow-hidden rounded-xl transition-colors duration-500"
    >
      {@render children?.()}
    </div>
  </div>
  <div class="h-44 flex-none sm:h-32">
    <AudioPlayer user={data.user} />
  </div>
</div>
