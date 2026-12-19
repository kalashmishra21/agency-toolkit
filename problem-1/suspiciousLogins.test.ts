import { describe, expect, it } from 'vitest';
import { findSuspiciousUsers, hasSuspiciousLogins, LoginDetector } from './suspiciousLogins';

describe('Level 1: sorted logins for one user', () => {
  it('handles fewer than three logins', () => {
    expect(hasSuspiciousLogins([])).toBe(false);
    expect(hasSuspiciousLogins([10, 20])).toBe(false);
  });

  it('includes the 600-second boundary and simultaneous logins', () => {
    expect(hasSuspiciousLogins([0, 300, 600])).toBe(true);
    expect(hasSuspiciousLogins([8, 8, 8])).toBe(true);
  });

  it('excludes 601 seconds and finds a later qualifying triple', () => {
    expect(hasSuspiciousLogins([0, 300, 601])).toBe(false);
    expect(hasSuspiciousLogins([0, 700, 800, 900])).toBe(true);
  });
});

describe('Level 3: live detection', () => {
  it('flags only when a user crosses the limit', () => {
    const detector = new LoginDetector();
    expect(detector.recordLogin({ userId: 'a', at: 0 })).toBe(false);
    expect(detector.recordLogin({ userId: 'b', at: 1 })).toBe(false);
    expect(detector.recordLogin({ userId: 'a', at: 300 })).toBe(false);
    expect(detector.recordLogin({ userId: 'a', at: 600 })).toBe(true);
    expect(detector.recordLogin({ userId: 'a', at: 600 })).toBe(false);
    expect(detector.recordLogin({ userId: 'a', at: 1201 })).toBe(false);
    expect(detector.recordLogin({ userId: 'a', at: 1201 })).toBe(false);
    expect(detector.recordLogin({ userId: 'a', at: 1201 })).toBe(true);
  });

  it('supports custom limits and an inclusive zero-second window', () => {
    const detector = new LoginDetector(2, 0);
    expect(detector.recordLogin({ userId: 'a', at: 5 })).toBe(false);
    expect(detector.recordLogin({ userId: 'a', at: 5 })).toBe(true);
    expect(detector.recordLogin({ userId: 'a', at: 5 })).toBe(false);
    expect(detector.recordLogin({ userId: 'a', at: 6 })).toBe(false);
    expect(new LoginDetector(1).recordLogin({ userId: 'a', at: 0 })).toBe(true);
  });

  it('drops idle users and rejects unsupported input', () => {
    const detector = new LoginDetector();
    detector.recordLogin({ userId: 'old', at: 0 });
    detector.recordLogin({ userId: 'new', at: 601 });
    expect(detector.activeUserCount).toBe(1);
    expect(() => detector.recordLogin({ userId: 'old', at: 600 })).toThrow(RangeError);
    expect(() => new LoginDetector(0)).toThrow(RangeError);
    expect(() => new LoginDetector(3, -1)).toThrow(RangeError);
  });

  it('keeps detection correct after a million logins for one user', () => {
    const detector = new LoginDetector();
    let alerts = 0;
    for (let at = 0; at < 1_000_000; at++) {
      if (detector.recordLogin({ userId: 'a', at })) alerts++;
    }
    expect(alerts).toBe(1);
    expect(detector.activeUserCount).toBe(1);
  });

  it('matches a simple counting oracle across interleaved users and window edges', () => {
    const detector = new LoginDetector(4, 7);
    const history = new Map<string, number[]>();
    let seed = 12345;
    let at = 0;

    for (let index = 0; index < 2_000; index++) {
      seed = (seed * 16807) % 2147483647;
      at += seed % 3;
      const userId = `user-${seed % 5}`;
      const previous = history.get(userId) ?? [];
      const recentCount = previous.filter(time => at - time <= 7).length;
      const expected = recentCount === 3;
      expect(detector.recordLogin({ userId, at })).toBe(expected);
      previous.push(at);
      history.set(userId, previous);
    }
  });
});

describe('Level 2: unordered logins for many users', () => {
  it('handles empty input and interleaved users', () => {
    expect(findSuspiciousUsers([])).toEqual([]);
    expect(findSuspiciousUsers([
      { userId: 'b', at: 601 }, { userId: 'a', at: 600 },
      { userId: 'b', at: 0 }, { userId: 'a', at: 0 },
      { userId: 'b', at: 300 }, { userId: 'a', at: 300 },
    ])).toEqual(['a']);
  });

  it('returns each matching user once in stable order', () => {
    expect(findSuspiciousUsers([
      { userId: 'z', at: 4 }, { userId: 'a', at: 9 },
      { userId: 'z', at: 4 }, { userId: 'a', at: 9 },
      { userId: 'z', at: 4 }, { userId: 'a', at: 9 },
    ])).toEqual(['a', 'z']);
  });
});
