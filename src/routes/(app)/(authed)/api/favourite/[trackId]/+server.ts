import { json } from '@sveltejs/kit';

import { toggleFavourite } from '#lib/server/favourites.ts';

export const POST = async ({ params, locals }) => {
  if (!locals.user) {
    return new Response('Unauthorized', { status: 401 });
  }

  const favourited = await toggleFavourite(locals.user.id, params.trackId);

  if (favourited === null) {
    return new Response('Track not found', { status: 404 });
  }

  return json({ favourited });
};
