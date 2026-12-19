export interface TimeBlock {
  start: number;
  end: number;
}

const dayStart = 9 * 60;
const dayEnd = 18 * 60;

export function findFreeBlocks(busy: readonly TimeBlock[]): TimeBlock[] {
  const free: TimeBlock[] = [];
  let cursor = dayStart;

  for (const { start, end } of [...busy].sort((a, b) => a.start - b.start)) {
    if (!Number.isInteger(start) || !Number.isInteger(end) || start > end) {
      throw new RangeError('Busy blocks require whole minutes with start <= end');
    }
    if (start === end || end <= cursor || start >= dayEnd) continue;

    if (start > cursor) free.push({ start: cursor, end: start });
    cursor = Math.min(end, dayEnd);
  }

  if (cursor < dayEnd) free.push({ start: cursor, end: dayEnd });
  return free;
}

type Schedules = readonly (readonly TimeBlock[])[];

export function findCommonSlot(schedules: Schedules, duration: number): TimeBlock | null {
  const best = findBestSlot(schedules, duration);
  if (!best || best.availableCount !== schedules.length) return null;
  return { start: best.start, end: best.end };
}

export function findBestSlot(
  schedules: Schedules,
  duration: number,
): (TimeBlock & { availableCount: number }) | null {
  if (!Number.isInteger(duration) || duration <= 0) {
    throw new RangeError('Duration must be a positive whole number of minutes');
  }
  if (!schedules.length || duration > dayEnd - dayStart) return null;

  const lastStart = dayEnd - duration;
  const changes = new Int32Array(lastStart - dayStart + 2);
  for (const busy of schedules) {
    for (const { start, end } of findFreeBlocks(busy)) {
      if (end - start < duration) continue;
      // Every start through end - duration fits, including that last minute.
      changes[start - dayStart]++;
      changes[end - duration + 1 - dayStart]--;
    }
  }

  let available = 0;
  let bestCount = 0;
  let bestStart = dayStart;
  for (let start = dayStart; start <= lastStart; start++) {
    available += changes[start - dayStart];
    if (available > bestCount) {
      bestCount = available;
      bestStart = start;
    }
  }
  if (bestCount === 0) return null;
  return { start: bestStart, end: bestStart + duration, availableCount: bestCount };
}
