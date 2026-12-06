import { deviceInfo } from '#lib/states/deviceInfo.svelte.ts';

/** Transform seconds into a compact duration, e.g. "2h 5m" or "42 min" */
export function getCompactDuration(seconds: number) {
  if (!seconds) return '0 min';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
}

/** Transform seconds into a human readable format
 * @param seconds - The number of seconds to transform
 * @param maxIntervals - The maximum number of intervals to display, it can be max 7 (default is 2)
 */
export function getReadableTime(seconds: number, maxIntervals = 2) {
  if (seconds < 1) return 'less than a second';

  const intervals = {
    year: 31536000,
    month: 2592000,
    week: 604800,
    day: 86400,
    hour: 3600,
    minute: 60,
    second: 1
  };

  let counter = seconds;
  let result = '';
  let remaining = maxIntervals;

  for (const [key, value] of Object.entries(intervals)) {
    const interval = Math.floor(counter / value);

    if (interval > 0) {
      remaining--;
      result += `${interval} ${key}${interval > 1 ? 's' : ''} `;
      counter -= interval * value;
      if (remaining === 0) break;
    }
  }

  return result;
}

export function preventDefault(fn?: (event: Event) => void) {
  return function (event: Event) {
    event.preventDefault();
    fn?.(event);
  };
}

export function stopPropagation(fn?: (event: Event) => void) {
  return function (event: Event) {
    event.stopPropagation();
    fn?.(event);
  };
}

export function handleVibrate(pattern: number | number[] = 200, mute = false) {
  if (
    !mute &&
    navigator &&
    matchMedia('(prefers-reduced-motion: no-preference)').matches &&
    deviceInfo.isMobile.current &&
    'vibrate' in navigator
  ) {
    navigator.vibrate(pattern);
  }
}

export function getDarkModePreference() {
  const localStorageDarkMode = localStorage.getItem('darkMode');
  return localStorageDarkMode
    ? localStorageDarkMode === 'true'
    : !matchMedia('(prefers-color-scheme: light)').matches;
}

export function formatDate(date: Date | string, includeMs = false) {
  const d = new Date(date);
  const ms = includeMs ? `.${d.getMilliseconds()}` : '';
  return (
    d.toLocaleString('en-GB', {
      year: '2-digit',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }) + ms
  );
}

export function sortArtists<T extends { name: string }>(artists: T[], albumArtist?: string) {
  const sortedArtists = artists.toSorted((a, b) =>
    a.name.toLowerCase().localeCompare(b.name.toLowerCase())
  );

  if (!albumArtist) return sortedArtists;

  const albumArtistIndex = sortedArtists.findIndex(
    (artist) => artist.name.toLowerCase() === albumArtist.toLowerCase()
  );

  if (albumArtistIndex === -1) return sortedArtists;

  const [albumArtistObj] = sortedArtists.splice(albumArtistIndex, 1);
  sortedArtists.unshift(albumArtistObj);

  return sortedArtists;
}
