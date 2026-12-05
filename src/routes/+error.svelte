<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';

  import RoundKeyboardBackspace from '~icons/ic/round-keyboard-backspace';
</script>

<div class="bg-surface flex h-full flex-col items-center justify-center gap-4 rounded-xl">
  <h1 class="text-2xl font-bold">Ooops, something went wrong...</h1>
  <div class="flex flex-col items-center">
    <div>Error code: <span class="font-bold">{page.status}</span></div>
    {#if page.error?.message}
      <div>
        Error message: <span class="font-bold">{page.error.message}</span>
      </div>
    {/if}
  </div>
  <a class="btn btn-filled group" href={resolve('/')}>
    <RoundKeyboardBackspace class="transition-transform group-hover:translate-x-1" />
    Back to homepage
  </a>
</div>
