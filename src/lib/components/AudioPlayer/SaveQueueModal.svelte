<script lang="ts">
  import { toast } from 'svelte-sonner';

  import { goto, invalidate } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { vibrate } from '#lib/actions/vibrate.ts';
  import type { SignedInUser } from '#lib/shared/types.ts';
  import { getAudioPlayer } from '#lib/states/audioPlayer.svelte.ts';

  import RoundAdd from '~icons/ic/round-add';
  import RoundRefresh from '~icons/ic/round-refresh';

  import Modal from '../Modal.svelte';

  interface Props {
    user: SignedInUser | null;
    onclose: () => void;
    onnavigate?: () => void;
  }

  let { user, onclose, onnavigate }: Props = $props();

  const player = getAudioPlayer();

  function defaultName() {
    const date = new Date().toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
    return `Queue · ${date}`;
  }

  let name = $state(defaultName());
  let includeHistory = $state(true);
  let saving = $state<string | null>(null);

  let trackIds = $derived.by(() => {
    const list = includeHistory ? player.entries : player.entries.slice(player.currentIndex);
    return [...new Set(list.map((e) => e.track.id))];
  });

  function openPlaylistAction(id: string) {
    return {
      label: 'Open',
      onClick: () => {
        goto(resolve('/(app)/(authed)/playlist/[id]', { id }));
        onnavigate?.();
      }
    };
  }

  async function createPlaylist() {
    const playlistName = name.trim();
    if (!playlistName || trackIds.length === 0 || saving) return;
    saving = 'new';
    try {
      const res = await fetch('/api/playlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: playlistName, trackIds })
      });
      if (!res.ok) {
        toast.error('Could not save the queue');
        return;
      }
      const data = await res.json();
      await invalidate('load:main');
      toast.success(`Saved ${data.added} tracks to "${playlistName}"`, {
        action: openPlaylistAction(data.playlist.id)
      });
      onclose();
    } finally {
      saving = null;
    }
  }

  async function appendToPlaylist(playlistId: string, playlistName: string) {
    if (trackIds.length === 0 || saving) return;
    saving = playlistId;
    try {
      const res = await fetch(`/api/playlist/${playlistId}/track`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackIds })
      });
      if (!res.ok) {
        toast.error('Could not add the queue to the playlist');
        return;
      }
      const data = await res.json();
      await invalidate('load:main');
      toast.success(
        data.added > 0
          ? `Added ${data.added} track${data.added === 1 ? '' : 's'} to "${playlistName}"`
          : `Every track is already in "${playlistName}"`,
        { action: openPlaylistAction(playlistId) }
      );
      onclose();
    } finally {
      saving = null;
    }
  }
</script>

<Modal title="Save queue as playlist" {onclose}>
  <div class="flex flex-col gap-4 p-4">
    <form
      class="flex w-full gap-2"
      onsubmit={(e) => {
        e.preventDefault();
        createPlaylist();
      }}
    >
      <input
        class="input min-w-0 flex-1"
        type="text"
        autocomplete="off"
        placeholder="Playlist name"
        aria-label="Playlist name"
        bind:value={name}
        required
      />
      <button
        class="btn btn-filled"
        type="submit"
        disabled={!!saving || !name.trim() || trackIds.length === 0}
        use:vibrate
      >
        {#if saving === 'new'}
          <RoundRefresh class="animate-spin text-xl" />
        {:else}
          Create
        {/if}
      </button>
    </form>

    <label
      class="bg-surface-variant/40 text-on-surface flex cursor-pointer items-center gap-3 rounded-xl p-3 text-sm"
    >
      <input
        type="checkbox"
        bind:checked={includeHistory}
        class="text-primary focus:ring-primary ring-outline size-5 rounded-md border-none bg-transparent ring-2 focus:ring-offset-0"
      />
      <span class="flex-1">
        Include previously played tracks
        <span class="text-on-surface-variant block text-xs">
          {trackIds.length} unique track{trackIds.length === 1 ? '' : 's'} will be saved
        </span>
      </span>
    </label>

    {#if user && user.playlists.length > 0}
      <div class="flex flex-col gap-2">
        <div class="section-label px-1">Or add to an existing playlist</div>
        {#each user.playlists as playlist (playlist.id)}
          <button
            class="list-button"
            disabled={!!saving}
            onclick={() => appendToPlaylist(playlist.id, playlist.name)}
            use:vibrate
          >
            <span class="line-clamp-1 flex-1">{playlist.name}</span>
            <span class="text-xs font-semibold opacity-60">({playlist.tracks.length})</span>
            {#if saving === playlist.id}
              <RoundRefresh class="flex-none animate-spin text-xl" />
            {:else}
              <RoundAdd class="flex-none text-xl opacity-40" />
            {/if}
          </button>
        {/each}
      </div>
    {/if}
  </div>
</Modal>
