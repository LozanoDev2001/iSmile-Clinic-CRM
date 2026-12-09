import "server-only";

/**
 * In-process fan-out for open notification streams. It carries only a "check now" signal, never
 * notification content: each stream re-reads its own user's notifications through the access gate.
 * The database stays the source of truth, and every stream also re-checks on a timer, so a missed
 * signal only delays an update. Running several servers would need a shared channel (e.g. Redis
 * pub/sub) in place of this map; until then the timer keeps other instances correct within seconds.
 */
type Listener = () => void;

const MAX_STREAMS_PER_USER = 10;
const globalHub = globalThis as unknown as { notificationListeners?: Map<string, Set<Listener>> };
const listeners = (globalHub.notificationListeners ??= new Map());

/** Registers a stream for `userId`; returns the unsubscribe function, or null when the user has too many open. */
export function subscribe(userId: string, listener: Listener): (() => void) | null {
  const set = listeners.get(userId) ?? new Set<Listener>();
  if (set.size >= MAX_STREAMS_PER_USER) return null;
  set.add(listener);
  listeners.set(userId, set);
  return () => {
    set.delete(listener);
    if (!set.size) listeners.delete(userId);
  };
}

/** Tells these users' open streams to re-read their notifications. Call only after the change has committed. */
export function signal(userIds: Iterable<string>) {
  for (const id of new Set(userIds)) for (const listener of listeners.get(id) ?? []) listener();
}

export const openStreamCount = () => [...listeners.values()].reduce((n, s) => n + s.size, 0);
