const STORAGE_KEY = 'focus-flow:sessions:v1';

export function localDay(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function loadSessions(storage = globalThis.localStorage) {
  try {
    const sessions = JSON.parse(storage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(sessions)) return [];
    return sessions.filter((session) =>
      session && typeof session.id === 'string' && typeof session.task === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(session.day) && Number.isFinite(session.seconds) &&
      session.seconds > 0 && Number.isFinite(session.completedAt),
    ).slice(0, 100);
  } catch {
    return [];
  }
}

export function saveSession(session, storage = globalThis.localStorage) {
  const sessions = [session, ...loadSessions(storage)].slice(0, 100);
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  } catch {
    // Storage can be disabled or full; the timer must continue to work in memory.
  }
  return sessions;
}

export function clearSessions(storage = globalThis.localStorage) {
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // A blocked storage API is equivalent to an empty local history.
  }
}

export function todayStats(sessions, now = new Date()) {
  const today = localDay(now);
  const todaysSessions = sessions.filter((session) => session.day === today);
  return {
    count: todaysSessions.length,
    seconds: todaysSessions.reduce((total, session) => total + session.seconds, 0),
  };
}

export function formatTime(milliseconds) {
  const totalSeconds = Math.ceil(Math.max(0, milliseconds) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
