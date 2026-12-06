<script lang="ts">
  import { vibrate } from '#lib/actions/vibrate.ts';
  import { getAlbumArtUrl } from '#lib/shared/fetchAlbumArt.ts';
  import type { Release } from '#lib/shared/types.ts';

  interface Props {
    release: Release;
    onchoose: (releaseId: string) => void;
  }

  let { release, onchoose }: Props = $props();
  let showImage: boolean = $state(false);
</script>

<div class="flex w-40 flex-none flex-col items-center justify-center">
  <div class="bg-surface-variant/80 h-36 w-36 flex-none overflow-clip rounded-md">
    {#if showImage}
      <img
        class="h-full w-full object-cover"
        src={getAlbumArtUrl(release.id)}
        alt="Art for {release.title}"
      />
    {/if}
  </div>
  <div class="text-center">{release['artist-credit'].map((ac) => ac.artist.name).join(', ')}</div>
  <div>{release.title}</div>
  <div class="m-2 flex flex-wrap justify-center gap-1">
    <button
      class="btn btn-sm btn-tonal"
      onclick={() => (showImage = true)}
      disabled={showImage}
      use:vibrate={{ mute: showImage }}
    >
      Show Image
    </button>
    <button class="btn btn-sm btn-filled" onclick={() => onchoose(release.id)} use:vibrate>
      Choose Image
    </button>
  </div>
</div>
