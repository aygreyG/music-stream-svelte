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
      csp: {
        mode: 'auto',
        directives: {
          'default-src': ['self'],
          'script-src': ['self'],
          // Components use inline style attributes
          'style-src': ['self', 'unsafe-inline'],
          // Cover Art Archive previews in the album art picker redirect to archive.org
          'img-src': [
            'self',
            'data:',
            'blob:',
            'https://coverartarchive.org',
            'https://*.archive.org'
          ],
          'media-src': ['self', 'blob:'],
          'font-src': ['self', 'data:'],
          'connect-src': ['self'],
          'worker-src': ['self'],
          'manifest-src': ['self'],
          'object-src': ['none'],
          'base-uri': ['self'],
          'form-action': ['self'],
          'frame-ancestors': ['none']
        }
      },
      compilerOptions: {
        runes: true
      }
    }),
    Icons({ compiler: 'svelte', autoInstall: true })
  ]
});
