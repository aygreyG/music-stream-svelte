<script lang="ts">
  import { flip } from 'svelte/animate';
  import { quintOut } from 'svelte/easing';
  import { fly } from 'svelte/transition';

  import scroll from '#lib/actions/scroll.svelte.ts';
  import SearchBar from '#lib/components/SearchBar.svelte';

  import type { PageData } from './$types';
  import TagInfo from './TagInfo.svelte';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  let searchString = $state('');
  let scrolledFromTop = $state(false);

  // Tertile cut points of the album counts across all tags, ties fall into the lower group.
  // Computed here instead of in the load, so a service worker cached payload can't miss it.
  const cuts = $derived.by(() => {
    const counts = data.tags.map((tag) => tag.albumCount).sort((a, b) => a - b);
    return {
      low: counts[Math.floor(counts.length / 3)] ?? 0,
      high: counts[Math.floor((counts.length * 2) / 3)] ?? 0
    };
  });

  function tierOf(albumCount: number): 0 | 1 | 2 {
    if (albumCount <= cuts.low) {
      return 0;
    }

    if (albumCount <= cuts.high) {
      return 1;
    }

    return 2;
  }

  let filtered = $derived(
    data.tags.filter((tag) => tag.name.toLowerCase().includes(searchString.toLowerCase()))
  );
</script>

<div class="@container absolute top-0 left-0 flex h-full w-full flex-col overflow-hidden">
  <div
    class="px-4 py-2 text-center text-xl font-bold"
    in:fly|global={{ duration: 500, y: -10, easing: quintOut }}
  >
    Tags
  </div>

  {#if data.tags.length === 0}
    <div class="p-4 pt-1 text-center text-xl font-bold">There are no tags.</div>
  {:else}
    <div
      class={[
        'flex w-full flex-col px-8 py-1 transition-shadow duration-300',
        scrolledFromTop && 'shadow-md'
      ]}
    >
      <SearchBar bind:value={searchString} />
    </div>

    <div
      class="grid grid-cols-1 gap-3 overflow-auto p-2 @xs:grid-cols-2 @2xl:grid-cols-4 @4xl:grid-cols-5 @7xl:grid-cols-6"
      use:scroll
      onscrolltopchange={(e) => (scrolledFromTop = e.detail.scrollTop > 0)}
    >
      {#each filtered as tag, index (tag.id)}
        <div animate:flip={{ duration: 100 }}>
          <TagInfo {tag} {index} tier={tierOf(tag.albumCount)} />
        </div>
      {/each}
    </div>
  {/if}
</div>
