import { json } from '@sveltejs/kit';

import { reorderFavourites } from '#lib/server/favourites.ts';
import { readReorderTrackIds } from '#lib/server/trackOrder.ts';

/** `trackIds` must list every favourite */
export const PATCH = async ({ request, locals }) => {
  if (!locals.user) {
    return new Response('Unauthorized', { status: 401 });
  }

  const trackIds = await readReorderTrackIds(request);

  if (!trackIds) {
    return new Response('Invalid trackIds', { status: 400 });
  }

  if (!(await reorderFavourites(locals.user.id, trackIds))) {
    return new Response('Track list does not match the favourites', { status: 409 });
  }

  return json({ success: true });
};
