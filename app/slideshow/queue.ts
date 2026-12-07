import type { SlideshowPhoto } from "../photos/photo";

export type Playback = {
  photos: readonly SlideshowPhoto[];
  queue: string[] | null;
  playing: boolean;
};

function shuffled(photos: readonly SlideshowPhoto[], lastShown?: string) {
  const deck = photos.map(({ key }) => key);
  for (let index = deck.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1));
    [deck[index], deck[swap]] = [deck[swap], deck[index]];
  }
  if (deck.length > 1 && deck[0] === lastShown) {
    const swap = 1 + Math.floor(Math.random() * (deck.length - 1));
    [deck[0], deck[swap]] = [deck[swap], deck[0]];
  }
  return deck;
}

export function syncPhotos(playback: Playback, photos: SlideshowPhoto[]): Playback {
  if (playback.queue === null) return { ...playback, photos, queue: shuffled(photos) };

  const previous = new Set(playback.photos.map(({ key }) => key));
  // The API lists photos oldest to newest.
  const keys = photos.map(({ key }) => key);
  const added = keys.filter((key) => !previous.has(key)).reverse();
  if (!added.length && keys.length === previous.size) return playback;

  const available = new Set(keys);
  const remaining = playback.queue.filter((key) => available.has(key));

  if (!added.length && !remaining.length) return { ...playback, photos, queue: shuffled(photos) };

  if (!playback.playing && remaining.length && remaining[0] === playback.queue[0]) {
    const [current, ...rest] = remaining;
    return { ...playback, photos, queue: [current, ...added, ...rest] };
  }
  return { ...playback, photos, queue: [...added, ...remaining] };
}

export function advanceSlide(playback: Playback, current: string): Playback {
  const queue = playback.queue;
  if (!playback.playing || !queue || queue[0] !== current) return playback;
  if (queue.length > 1) return { ...playback, queue: queue.slice(1) };
  return { ...playback, queue: shuffled(playback.photos, current) };
}
