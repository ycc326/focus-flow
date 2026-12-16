const MINUTE = 60_000;

function validMinutes(value, name) {
  if (!Number.isFinite(value) || value < 1 || value > 180) {
    throw new RangeError(`${name} must be between 1 and 180 minutes`);
  }
  return value;
}

/** A monotonic-friendly timer. Injecting `now` makes every transition testable. */
export class FocusTimer {
  #now;
  #listeners = new Set();
  #endsAt = null;

  constructor({ focusMinutes = 25, breakMinutes = 5, now = () => Date.now() } = {}) {
    this.focusMinutes = validMinutes(focusMinutes, 'focusMinutes');
    this.breakMinutes = validMinutes(breakMinutes, 'breakMinutes');
    this.#now = now;
    this.mode = 'focus';
    this.status = 'idle';
    this.remainingMs = this.durationMs;
  }

  get durationMs() {
    return (this.mode === 'focus' ? this.focusMinutes : this.breakMinutes) * MINUTE;
  }

  get snapshot() {
    return Object.freeze({
      mode: this.mode,
      status: this.status,
      remainingMs: this.remainingMs,
      durationMs: this.durationMs,
    });
  }

  subscribe(listener) {
    this.#listeners.add(listener);
    listener(this.snapshot);
    return () => this.#listeners.delete(listener);
  }

  #emit(type) {
    const snapshot = this.snapshot;
    for (const listener of this.#listeners) listener(snapshot, { type });
  }

  start() {
    if (this.status === 'running') return;
    if (this.status === 'completed') throw new Error('Move to the next interval before starting again');
    this.#endsAt = this.#now() + this.remainingMs;
    this.status = 'running';
    this.#emit('start');
  }

  pause() {
    if (this.status !== 'running') return;
    this.tick();
    if (this.status !== 'running') return;
    this.status = 'paused';
    this.#endsAt = null;
    this.#emit('pause');
  }

  tick(at = this.#now()) {
    if (this.status !== 'running') return this.snapshot;
    this.remainingMs = Math.max(0, this.#endsAt - at);
    if (this.remainingMs > 0) {
      this.#emit('tick');
      return this.snapshot;
    }
    this.status = 'completed';
    this.#endsAt = null;
    this.#emit('complete');
    return this.snapshot;
  }

  reset() {
    this.status = 'idle';
    this.remainingMs = this.durationMs;
    this.#endsAt = null;
    this.#emit('reset');
  }

  next() {
    if (this.status !== 'completed') throw new Error('The current interval is not complete');
    this.mode = this.mode === 'focus' ? 'break' : 'focus';
    this.reset();
  }

  selectMode(mode) {
    if (!['focus', 'break'].includes(mode)) throw new RangeError(`Unknown mode: ${mode}`);
    if (this.status === 'running') throw new Error('Pause or reset before changing modes');
    this.mode = mode;
    this.reset();
  }

  configure({ focusMinutes = this.focusMinutes, breakMinutes = this.breakMinutes }) {
    if (this.status === 'running') throw new Error('Pause or reset before changing durations');
    this.focusMinutes = validMinutes(focusMinutes, 'focusMinutes');
    this.breakMinutes = validMinutes(breakMinutes, 'breakMinutes');
    this.reset();
  }
}
