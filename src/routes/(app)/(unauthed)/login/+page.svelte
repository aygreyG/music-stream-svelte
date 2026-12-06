<script lang="ts">
  import { enhance } from '$app/forms';
  import { vibrate } from '#lib/actions/vibrate.ts';
  import { VIBRATION_PATTERNS } from '#lib/shared/consts.ts';
  import { handleVibrate } from '#lib/utils.ts';

  import RoundRefresh from '~icons/ic/round-refresh';

  import type { ActionData, PageData } from './$types';

  interface Props {
    data: PageData;
    form: ActionData;
  }

  let { data, form }: Props = $props();

  let loading = $state(false);
</script>

<div class="flex h-full flex-col items-center overflow-auto px-4">
  <h1 class="p-4 text-center text-xl font-bold">Login</h1>

  <form
    class="flex w-full max-w-lg flex-col gap-2 rounded-xl bg-zinc-600/10 p-4 transition-all"
    method="POST"
    action="?&redirect_to={data.redirectTo ?? ''}"
    use:enhance={() => {
      loading = true;
      return async ({ result, update }) => {
        await update({ reset: false });
        loading = false;
        const failed = result.type === 'failure' || result.type === 'error';
        handleVibrate(failed ? VIBRATION_PATTERNS.ERROR : VIBRATION_PATTERNS.CONFIRM);
      };
    }}
  >
    <label class="flex flex-col gap-1">
      <div class="text-sm font-bold">Username</div>
      <input class="input" name="username" required />
    </label>
    <label class="flex flex-col gap-1">
      <div class="text-sm font-bold">Password</div>
      <input class="input" type="password" name="password" required />
    </label>

    <button class="btn btn-filled mt-2 w-full" type="submit" use:vibrate disabled={loading}>
      {#if loading}
        <div class="flex items-center justify-center">
          <RoundRefresh class="animate-spin text-xl" />
        </div>
      {:else}
        Login
      {/if}
    </button>
    {#if form?.error}
      <div class="text-error text-sm font-bold">
        {`${form.error.charAt(0).toUpperCase()}${form.error.slice(1)}.`}
      </div>
    {/if}
  </form>
</div>
