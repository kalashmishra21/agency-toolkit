import { describe, expect, it } from 'vitest';
import { findBestSlot, findCommonSlot, findFreeBlocks } from './meetingSlots';

describe('Level 1: free blocks', () => {
  it('returns the whole day for empty or irrelevant blocks', () => {
    const fullDay = [{ start: 540, end: 1080 }];
    expect(findFreeBlocks([])).toEqual(fullDay);
    expect(findFreeBlocks([
      { start: 480, end: 540 }, { start: 1080, end: 1140 }, { start: 600, end: 600 },
    ])).toEqual(fullDay);
  });

  it('handles unsorted, nested, overlapping and touching blocks without reordering input', () => {
    const busy = Object.freeze([
      { start: 700, end: 720 }, { start: 600, end: 660 },
      { start: 615, end: 625 }, { start: 650, end: 700 },
    ]);
    expect(findFreeBlocks(busy)).toEqual([{ start: 540, end: 600 }, { start: 720, end: 1080 }]);
  });

  it('clips busy time at both edges and handles a fully booked day', () => {
    expect(findFreeBlocks([{ start: 500, end: 600 }, { start: 960, end: 1200 }]))
      .toEqual([{ start: 600, end: 960 }]);
    expect(findFreeBlocks([{ start: 0, end: 1440 }])).toEqual([]);
  });

  it('rejects reversed blocks and fractional minutes', () => {
    expect(() => findFreeBlocks([{ start: 600, end: 599 }])).toThrow(RangeError);
    expect(() => findFreeBlocks([{ start: 600.5, end: 620 }])).toThrow(RangeError);
  });
});

describe('Level 2: earliest common slot', () => {
  it('skips a short gap and returns exactly the requested duration', () => {
    expect(findCommonSlot([
      [{ start: 569, end: 600 }], [{ start: 590, end: 630 }], [],
    ], 30)).toEqual({ start: 630, end: 660 });
  });

  it('accepts exact fits including a meeting ending at closing time', () => {
    expect(findCommonSlot([[], []], 540)).toEqual({ start: 540, end: 1080 });
    expect(findCommonSlot([[{ start: 540, end: 1050 }], []], 30))
      .toEqual({ start: 1050, end: 1080 });
  });

  it('returns null for no participants, excessive duration or disjoint availability', () => {
    expect(findCommonSlot([], 30)).toBeNull();
    expect(findCommonSlot([[]], 541)).toBeNull();
    expect(findCommonSlot([[{ start: 540, end: 800 }], [{ start: 800, end: 1080 }]], 1))
      .toBeNull();
  });

  it('rejects invalid durations', () => {
    for (const duration of [0, -1, 1.5, NaN, Infinity]) {
      expect(() => findCommonSlot([[]], duration)).toThrow(RangeError);
    }
  });
});

describe('Level 3: maximum attendance', () => {
  it('counts only people free for the entire meeting and breaks ties by earliest start', () => {
    const schedules = [
      [{ start: 555, end: 1080 }],
      [{ start: 540, end: 555 }, { start: 570, end: 1080 }],
      [],
      [{ start: 540, end: 600 }, { start: 630, end: 660 }],
    ];
    expect(findBestSlot(schedules, 30)).toEqual({ start: 600, end: 630, availableCount: 2 });
  });

  it('returns null when nobody can attend', () => {
    expect(findBestSlot([[{ start: 541, end: 1080 }]], 2)).toBeNull();
    expect(findBestSlot([], 30)).toBeNull();
  });

  it('handles 500 people with 30 blocks each, with and without a common slot', () => {
    const schedules = Array.from({ length: 500 }, () => [
      ...Array.from({ length: 29 }, (_, i) => ({ start: 540 + i * 10, end: 545 + i * 10 })),
      { start: 830, end: 900 },
    ]);
    expect(findCommonSlot(schedules, 60)).toEqual({ start: 900, end: 960 });

    for (const busy of schedules.slice(0, 50)) busy[29].end = 1080;
    expect(findCommonSlot(schedules, 60)).toBeNull();
    expect(findBestSlot(schedules, 60)).toEqual({ start: 900, end: 960, availableCount: 450 });
  });
});
