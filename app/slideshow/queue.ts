export type Playback = {
  approved: readonly string[];
  queue: string[] | null;
  playing: boolean;
};

function shuffled(photos: readonly string[], lastShown?: string) {
  const deck = [...photos];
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

export function syncApprovals(playback: Playback, approved: string[]): Playback {
  if (playback.queue === null) return { ...playback, approved, queue: shuffled(approved) };

  const previous = new Set(playback.approved);
  // The API lists photos oldest to newest by approval time.
  const added = approved.filter((id) => !previous.has(id)).reverse();
  if (!added.length && approved.length === previous.size) return playback;

  const available = new Set(approved);
  const remaining = playback.queue.filter((id) => available.has(id));

  if (!added.length && !remaining.length) return { ...playback, approved, queue: shuffled(approved) };

  if (!playback.playing && remaining.length && remaining[0] === playback.queue[0]) {
    const [current, ...rest] = remaining;
    return { ...playback, approved, queue: [current, ...added, ...rest] };
  }
  return { ...playback, approved, queue: [...added, ...remaining] };
}

export function advanceSlide(playback: Playback, current: string): Playback {
  const queue = playback.queue;
  if (!playback.playing || !queue || queue[0] !== current) return playback;
  if (queue.length > 1) return { ...playback, queue: queue.slice(1) };
  return { ...playback, queue: shuffled(playback.approved, current) };
}
