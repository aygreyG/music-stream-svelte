import { defineParams } from '@sveltejs/kit/params';

import { isValidImageSize } from '#lib/shared/types.ts';

export const params = defineParams({
  imageSize: (param) => (isValidImageSize(param) ? param : undefined)
});
