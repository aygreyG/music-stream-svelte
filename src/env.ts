import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (value: string | undefined) => value;

export const variables = defineEnvVars({
  MUSIC_PATH: {
    schema: optional,
    description: 'Root directory of the music library, used as the default on the setup page.'
  },
  NODE_ENV: {
    schema: optional
  }
});
