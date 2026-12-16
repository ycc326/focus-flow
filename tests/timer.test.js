import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FocusTimer } from '../src/timer.js';
import { formatTime, loadSessions, localDay, saveSession, todayStats } from '../src/storage.js';

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) };
}

const session = { id: 'one', task: 'Write', day: '2026-12-16', seconds: 1500, completedAt: 1 };

test('starts, pauses and resumes without losing elapsed time', () => {
  let now = 10_000;
  const timer = new FocusTimer({ now: () => now });
  timer.start();
  now += 60_000;
  timer.tick();
  timer.pause();
  assert.equal(timer.snapshot.remainingMs, 24 * 60_000);
  now += 500_000;
  timer.tick();
  assert.equal(timer.snapshot.remainingMs, 24 * 60_000);
  timer.start();
  now += 24 * 60_000;
  timer.tick();
  assert.equal(timer.status, 'completed');
  assert.equal(timer.remainingMs, 0);
});

test('finishes exactly once when multiple ticks cross the deadline', () => {
  let now = 0;
  let completed = 0;
  const timer = new FocusTimer({ focusMinutes: 1, now: () => now });
  timer.subscribe((_, event) => { if (event?.type === 'complete') completed += 1; });
  timer.start();
  now = 120_000;
  timer.tick();
  timer.tick();
  timer.pause();
  assert.equal(completed, 1);
  timer.next();
  assert.equal(timer.mode, 'break');
  assert.equal(timer.remainingMs, 5 * 60_000);
  timer.start();
  assert.equal(timer.status, 'running');
});

test('reset and mode selection restore the correct duration', () => {
  const timer = new FocusTimer({ focusMinutes: 45, breakMinutes: 10, now: () => 0 });
  timer.selectMode('break');
  assert.equal(timer.snapshot.remainingMs, 600_000);
  timer.configure({ focusMinutes: 15, breakMinutes: 5 });
  timer.selectMode('focus');
  assert.equal(timer.snapshot.remainingMs, 900_000);
  timer.start();
  assert.throws(() => timer.configure({ focusMinutes: 20 }), /Pause or reset/);
  assert.throws(() => timer.selectMode('break'), /Pause or reset/);
  timer.reset();
  assert.equal(timer.status, 'idle');
});

test('rejects invalid state transitions and durations', () => {
  const timer = new FocusTimer();
  assert.throws(() => timer.next(), /not complete/);
  assert.throws(() => timer.selectMode('other'), /Unknown mode/);
  assert.throws(() => new FocusTimer({ focusMinutes: 0 }), /between 1 and 180/);
  assert.throws(() => new FocusTimer({ breakMinutes: Infinity }), /between 1 and 180/);
  timer.start();
  timer.start();
  assert.equal(timer.status, 'running', 'starting twice is idempotent');
});

test('unsubscribes listeners', () => {
  let calls = 0;
  const timer = new FocusTimer();
  const unsubscribe = timer.subscribe(() => { calls += 1; });
  timer.start();
  unsubscribe();
  timer.reset();
  assert.equal(calls, 2);
});

test('validates persisted data and survives broken storage', () => {
  const storage = memoryStorage({ 'focus-flow:sessions:v1': JSON.stringify([session, { id: 'bad' }]) });
  assert.deepEqual(loadSessions(storage), [session]);
  assert.deepEqual(loadSessions(memoryStorage({ 'focus-flow:sessions:v1': '{broken' })), []);
  assert.deepEqual(loadSessions({ getItem() { throw new Error('blocked'); } }), []);
});

test('stores the newest 100 sessions and calculates local-day totals', () => {
  const storage = memoryStorage();
  const saved = saveSession(session, storage);
  assert.deepEqual(saved, [session]);
  assert.deepEqual(todayStats([session, { ...session, id: 'two', seconds: 900 }], new Date(2026, 11, 16, 23)), { count: 2, seconds: 2400 });
  assert.equal(todayStats([session], new Date(2026, 11, 17)).count, 0);
  assert.equal(localDay(new Date(2026, 0, 2)), '2026-01-02');
  for (let index = 0; index < 120; index += 1) saveSession({ ...session, id: String(index) }, storage);
  assert.equal(loadSessions(storage).length, 100);
});

test('formats remaining time by rounding up', () => {
  assert.equal(formatTime(0), '00:00');
  assert.equal(formatTime(59_001), '01:00');
  assert.equal(formatTime(1_500_000), '25:00');
  assert.equal(formatTime(-1), '00:00');
});
