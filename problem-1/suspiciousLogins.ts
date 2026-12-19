/** The input must be sorted from oldest to newest. */
export function hasSuspiciousLogins(times: readonly number[]): boolean {
  for (let index = 2; index < times.length; index++) {
    if (times[index] - times[index - 2] <= 600) return true;
  }
  return false;
}

export interface Login {
  userId: string;
  at: number;
}

/** Returns matching IDs in alphabetical order for a stable result. */
export function findSuspiciousUsers(logins: readonly Login[]): string[] {
  const timesByUser = new Map<string, number[]>();
  for (const { userId, at } of logins) {
    const times = timesByUser.get(userId) ?? [];
    times.push(at);
    timesByUser.set(userId, times);
  }

  const suspicious: string[] = [];
  for (const [userId, times] of timesByUser) {
    times.sort((left, right) => left - right);
    if (hasSuspiciousLogins(times)) suspicious.push(userId);
  }
  return suspicious.sort();
}

interface UserWindow {
  times: number[];
  head: number;
  count: number;
  lastSeen: number;
}

/** Processes logins in nondecreasing timestamp order. */
export class LoginDetector {
  private readonly users = new Map<string, UserWindow>();
  private lastTime = -Infinity;

  constructor(
    private readonly limit: number = 3,
    private readonly windowSeconds: number = 600,
  ) {
    if (!Number.isSafeInteger(limit) || limit < 1) {
      throw new RangeError('limit must be a positive integer');
    }
    if (!Number.isFinite(windowSeconds) || windowSeconds < 0) {
      throw new RangeError('windowSeconds must be a nonnegative number');
    }
  }

  get activeUserCount(): number {
    return this.users.size;
  }

  recordLogin({ userId, at }: Login): boolean {
    if (!Number.isFinite(at) || at < this.lastTime) {
      throw new RangeError('login time must be finite and nondecreasing');
    }
    this.lastTime = at;
    this.expireIdleUsers(at);

    const user = this.users.get(userId) ?? {
      times: new Array<number>(this.limit), head: 0, count: 0, lastSeen: at,
    };
    while (user.count > 0 && at - user.times[user.head] > this.windowSeconds) {
      user.head = (user.head + 1) % this.limit;
      user.count--;
    }

    const crossed = user.count === this.limit - 1;
    if (user.count === this.limit) {
      user.head = (user.head + 1) % this.limit;
      user.count--;
    }
    user.times[(user.head + user.count) % this.limit] = at;
    user.count++;
    user.lastSeen = at;

    // Map insertion order keeps the least recently seen user at the front.
    this.users.delete(userId);
    this.users.set(userId, user);
    return crossed;
  }

  private expireIdleUsers(at: number): void {
    for (const [userId, user] of this.users) {
      if (at - user.lastSeen <= this.windowSeconds) break;
      this.users.delete(userId);
    }
  }
}
