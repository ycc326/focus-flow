import { FocusTimer } from './timer.js';
import { clearSessions, formatTime, loadSessions, saveSession, todayStats } from './storage.js';

const $ = (selector) => document.querySelector(selector);
const elements = {
  time: $('#time'), status: $('#status-label'), mode: $('#mode-label'), dial: $('.dial'),
  progress: $('#dial-progress'), start: $('#start'), reset: $('#reset'), next: $('#next'),
  task: $('#task'), focusDuration: $('#focus-duration'), breakDuration: $('#break-duration'),
  announcement: $('#announcement'), toast: $('#toast'), list: $('#session-list'),
  empty: $('#empty-history'), count: $('#session-count'), minutes: $('#focus-minutes'),
};

let sessions = loadSessions();
let toastTimeout;
const timer = new FocusTimer();

try {
  elements.task.value = localStorage.getItem('focus-flow:task') || '';
} catch { /* The application also works without persistent storage. */ }

function notify(message) {
  clearTimeout(toastTimeout);
  elements.toast.textContent = message;
  elements.toast.classList.add('visible');
  toastTimeout = setTimeout(() => elements.toast.classList.remove('visible'), 3500);
}

function renderHistory() {
  const stats = todayStats(sessions);
  elements.count.textContent = stats.count;
  elements.minutes.textContent = Math.round(stats.seconds / 60);
  elements.empty.hidden = sessions.length > 0;
  elements.list.replaceChildren();
  for (const session of sessions.slice(0, 5)) {
    const item = document.createElement('li');
    const dot = document.createElement('span');
    dot.className = 'session-dot';
    dot.setAttribute('aria-hidden', 'true');
    const task = document.createElement('span');
    task.textContent = `${session.task || '自由专注'} · ${Math.round(session.seconds / 60)} 分钟`;
    const time = document.createElement('time');
    time.dateTime = new Date(session.completedAt).toISOString();
    time.textContent = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit' }).format(session.completedAt);
    item.append(dot, task, time);
    elements.list.append(item);
  }
}

function render(snapshot) {
  const labels = {
    idle: '准备开始', running: snapshot.mode === 'focus' ? '保持专注' : '放松一下',
    paused: '稍作停留', completed: '本轮完成',
  };
  const isFocus = snapshot.mode === 'focus';
  elements.time.textContent = formatTime(snapshot.remainingMs);
  elements.status.textContent = labels[snapshot.status];
  elements.mode.textContent = isFocus ? '一段专注时光' : '让思绪自由散步';
  elements.dial.classList.toggle('break', !isFocus);
  elements.progress.style.strokeDashoffset = String(100 * (1 - snapshot.remainingMs / snapshot.durationMs));
  elements.start.innerHTML = snapshot.status === 'running'
    ? '<span aria-hidden="true">Ⅱ</span> 暂停'
    : `<span aria-hidden="true">▶</span> ${snapshot.status === 'paused' ? '继续' : isFocus ? '开始专注' : '开始休息'}`;
  elements.start.disabled = snapshot.status === 'completed';
  elements.next.hidden = snapshot.status !== 'completed';
  elements.next.innerHTML = `${isFocus ? '开始休息' : '再来一轮'} <span aria-hidden="true">→</span>`;
  elements.focusDuration.disabled = snapshot.status === 'running';
  elements.breakDuration.disabled = snapshot.status === 'running';
  for (const tab of document.querySelectorAll('[data-mode]')) {
    const active = tab.dataset.mode === snapshot.mode;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-pressed', String(active));
    tab.disabled = snapshot.status === 'running';
  }
  document.title = snapshot.status === 'running'
    ? `${formatTime(snapshot.remainingMs)} · ${isFocus ? '专注中' : '休息中'}`
    : 'Focus Flow · 留一点时间给当下';
}

timer.subscribe((snapshot, event) => {
  render(snapshot);
  if (event?.type !== 'complete') return;
  if (snapshot.mode === 'focus') {
    const now = new Date();
    sessions = saveSession({
      id: `${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
      task: elements.task.value.trim(), seconds: Math.round(snapshot.durationMs / 1000),
      day: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
      completedAt: now.getTime(),
    });
    renderHistory();
  }
  const message = snapshot.mode === 'focus' ? '这一轮完成了。现在，好好休息一下。' : '休息结束，准备好开始下一段专注了吗？';
  elements.announcement.textContent = message;
  notify(message);
});

elements.start.addEventListener('click', () => timer.status === 'running' ? timer.pause() : timer.start());
elements.reset.addEventListener('click', () => timer.reset());
elements.next.addEventListener('click', () => { timer.next(); timer.start(); });
for (const tab of document.querySelectorAll('[data-mode]')) {
  tab.addEventListener('click', () => timer.selectMode(tab.dataset.mode));
}
function updateDurations() {
  timer.configure({ focusMinutes: Number(elements.focusDuration.value), breakMinutes: Number(elements.breakDuration.value) });
}
elements.focusDuration.addEventListener('change', updateDurations);
elements.breakDuration.addEventListener('change', updateDurations);
elements.task.addEventListener('input', () => {
  try { localStorage.setItem('focus-flow:task', elements.task.value); } catch { /* Optional persistence. */ }
});
$('#clear-history').addEventListener('click', () => {
  if (!sessions.length || !window.confirm('清除当前浏览器中的所有专注记录？')) return;
  clearSessions();
  sessions = [];
  renderHistory();
});
document.addEventListener('keydown', (event) => {
  if (['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(document.activeElement?.tagName)) return;
  if (event.code === 'Space') {
    event.preventDefault();
    elements.start.click();
  } else if (event.key.toLowerCase() === 'r') {
    timer.reset();
  }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) timer.tick(); });
setInterval(() => timer.tick(), 250);
renderHistory();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
