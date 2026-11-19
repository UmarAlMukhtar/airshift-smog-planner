import { cities, band } from './cities.mjs';
import { loadForecast, plan } from './planner.mjs';

const el = id => document.getElementById(id);
const city = el('city');
const form = el('planner-form');
const submit = el('plan-button');
const switchMode = el('switch-mode');
let mode = 'live';
let forecastRequest;
let planRequest;
let currentForecast;
let aiWorker;

for (const [key, [name]] of Object.entries(cities)) city.add(new Option(name, key));

function choose(prompt, signal) {
  return new Promise((resolve, reject) => {
    const worker = aiWorker ??= new Worker(new URL('./ai-worker.mjs', import.meta.url), { type: 'module' });
    const cleanup = () => {
      clearTimeout(timeout);
      signal.removeEventListener('abort', stop);
      worker.onmessage = null;
      worker.onerror = null;
    };
    const stop = () => {
      cleanup();
      worker.terminate();
      if (aiWorker === worker) aiWorker = undefined;
      reject(new Error('Model unavailable.'));
    };
    const timeout = setTimeout(stop, 150000);
    worker.onerror = stop;
    worker.onmessage = ({ data }) => {
      if (data.error || typeof data.text !== 'string') return stop();
      cleanup();
      resolve(data.text);
    };
    signal.addEventListener('abort', stop, { once: true });
    worker.postMessage(prompt);
  });
}

function time(value) {
  return value?.split('T').at(-1)?.slice(0, 5) || '—';
}

function make(tag, content, className) {
  const node = document.createElement(tag);
  if (content) node.textContent = content;
  if (className) node.className = className;
  return node;
}

function showForecast(snapshot) {
  el('aqi').textContent = snapshot.current.aqi;
  el('band').textContent = snapshot.band;
  el('pm').textContent = Number.isFinite(snapshot.current.pm25) ? snapshot.current.pm25 + ' µg/m³' : 'Unavailable';
  el('timestamp').textContent = (snapshot.kind === 'demo' ? 'Practice · ' : 'Forecast · ') + time(snapshot.current.time);
  el('lowest').textContent = 'Lowest at ' + time(snapshot.low.time) + ' · AQI ' + snapshot.low.aqi;
  const trend = el('trend');
  trend.style.setProperty('--count', snapshot.hours.length);
  const maximum = Math.max(...snapshot.hours.map(h => h.aqi), 1);
  trend.replaceChildren(...snapshot.hours.map(hour => {
    const bar = make('li');
    bar.dataset.band = band(hour.aqi)[1];
    if (hour.time === snapshot.low.time) bar.className = 'low';
    bar.setAttribute('aria-label', time(hour.time) + ', AQI ' + hour.aqi + ', ' + band(hour.aqi)[0]);
    const column = make('i');
    column.setAttribute('aria-hidden', 'true');
    column.style.setProperty('--height', Math.max(7, hour.aqi * 100 / maximum) + '%');
    bar.append(make('strong', String(hour.aqi)), column, make('span', time(hour.time)));
    return bar;
  }));
  el('reading').hidden = false;
}

async function refresh() {
  forecastRequest?.abort();
  planRequest?.abort();
  const controller = new AbortController();
  forecastRequest = controller;
  currentForecast = undefined;
  el('results').hidden = true;
  el('reading').hidden = true;
  el('plan-status').textContent = '';
  submit.disabled = true;
  switchMode.textContent = mode === 'live' ? 'Try a practice scenario' : 'Return to live forecast';
  el('mode-label').textContent = mode === 'live' ? 'Modeled forecast' : 'Practice · simulated data';
  el('forecast-status').textContent = 'Loading the air outlook…';
  try {
    const snapshot = await loadForecast(city.value, mode, controller.signal);
    if (forecastRequest !== controller) return;
    currentForecast = snapshot;
    showForecast(snapshot);
    el('forecast-status').textContent = '';
    submit.disabled = false;
  } catch (error) {
    if (!controller.signal.aborted) el('forecast-status').textContent = error.message;
  }
}

city.addEventListener('change', refresh);
switchMode.addEventListener('click', () => {
  mode = mode === 'live' ? 'demo' : 'live';
  refresh();
});

form.addEventListener('change', () => {
  planRequest?.abort();
  el('results').hidden = true;
  el('plan-status').textContent = '';
  submit.disabled = !currentForecast;
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!currentForecast) return;
  const controller = new AbortController();
  planRequest = controller;
  const data = new FormData(form);
  const input = { city: city.value, mode, travel: data.get('travel'), household: data.get('household'), flexible: data.has('flexible') };
  submit.disabled = true;
  el('results').hidden = true;
  const ai = data.has('ai');
  el('plan-status').textContent = ai ? 'Preparing the on-device model and selecting actions…' : 'Building your routine…';
  try {
    const result = await plan(input, currentForecast, ai ? prompt => choose(prompt, controller.signal) : undefined);
    if (controller.signal.aborted) return;
    const labels = ['Travel', 'At home', 'Together'];
    el('plan-source').textContent = (mode === 'demo' ? 'Practice scenario · ' : '') +
      (result.planner === 'ai' ? 'AI-selected actions' : 'Rules-based plan');
    const trace = el('ai-trace');
    trace.hidden = !result.trace;
    trace.open = false;
    if (result.trace) {
      el('ai-prompt').textContent = result.trace.prompt;
      el('ai-choice').textContent = 'Model selected option ' + result.trace.choice + '.';
    }
    el('steps').replaceChildren(...result.actions.map((action, index) => {
      const card = make('article', '', 'step');
      card.append(make('p', labels[index], 'eyebrow'), make('h3', action.title),
        make('p', action.action), make('p', action.impact, 'impact'));
      return card;
    }));
    el('results').hidden = false;
    el('plan-status').textContent = result.planner === 'fallback' ?
      'AI was unavailable or returned an unreadable choice. A rules-based routine is ready below.' :
      'Your routine is ready below.';
  } catch (error) {
    if (!controller.signal.aborted) el('plan-status').textContent = error.message;
  } finally {
    if (!controller.signal.aborted) submit.disabled = false;
  }
});

refresh();
