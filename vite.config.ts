import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import Icons from 'unplugin-icons/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    tailwindcss(),
    sveltekit({
      adapter: adapter({
        out: 'build',
        precompress: false,
        envPrefix: ''
      }),
      preprocess: vitePreprocess(),
      compilerOptions: {
        runes: true
      }
    }),
    Icons({ compiler: 'svelte', autoInstall: true })
  ]
});
