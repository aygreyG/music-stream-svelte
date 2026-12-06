/** @returns null unless the body has a `trackIds` array of ids */
export async function readReorderTrackIds(request: Request): Promise<string[] | null> {
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || !('trackIds' in body)) return null;

  const { trackIds } = body;
  if (!Array.isArray(trackIds)) return null;
  if (!trackIds.every((id): id is string => typeof id === 'string' && id.length > 0)) return null;

  return trackIds;
}

/** Whether `trackIds` lists every one of `existingIds` exactly once */
export function isPermutation(trackIds: string[], existingIds: string[]) {
  const existing = new Set(existingIds);
  const requested = new Set(trackIds);
  return (
    requested.size === trackIds.length &&
    requested.size === existing.size &&
    trackIds.every((id) => existing.has(id))
  );
}
