import { cities, band } from './cities.mjs';

const loss = 'Forecast unavailable. Try again or open the labeled practice scenario.';
const action = (id, title, action, impact) => ({ id, title, action, impact });
const actions = {
  retime: action('retime', 'Move the flexible trip', 'Compare the lowest forecast hour with your original schedule. Check local advisories before going out.', 'Less time outside during a higher modeled pollution hour can reduce exposure. A lower reading can still be unhealthy.'),
  combine: action('combine', 'Combine two errands', 'If you need to drive today, group nearby stops into one trip and switch the engine off when parked.', 'One combined trip can cut duplicate distance and reduce idling emissions.'),
  transit: action('transit', 'Share the ride', 'Use transit or a shared ride for the longest part of a trip when a practical option is available.', 'Replacing a solo drive can reduce vehicle trips and tailpipe emissions.'),
  route: action('route', 'Choose a quieter route', 'For a necessary walking segment, use a simpler route away from busy roads where practical. Follow local guidance on outdoor activity.', 'Distance from congested traffic can reduce contact with immediate exhaust. Citywide AQI does not measure a particular street.'),
  remote: action('remote', 'Replace one trip', 'Move an eligible meeting, appointment or pickup arrangement online when the other person agrees.', 'An avoided trip means one less set of trip emissions and less time in traffic.'),
  filter: action('filter', 'Filter the room you use', 'If you already have a portable particle filter, run it in an occupied room according to its instructions. Avoid devices that intentionally produce ozone.', 'Particle filtration can remove airborne particles indoors. The forecast does not measure indoor air.'),
  'no-smoke': action('no-smoke', 'Pause indoor smoke sources', 'Skip incense and candles on smog days and avoid adding smoke indoors. Use a damp cloth to collect settled dust.', 'Reducing sources of smoke and resuspended dust reduces the particles you add indoors.'),
  'indoor-meet': action('indoor-meet', 'Move shared activity indoors', 'If the group can do it comfortably, move a flexible outdoor meetup to an appropriate indoor venue and check local advisories.', 'An indoor alternative can cut time outdoors during a pollution episode. Indoor conditions still vary.'),
  'shared-pickup': action('shared-pickup', 'Coordinate one pickup', 'Where it suits everyone, arrange one shared school or neighborhood pickup instead of several separate drives.', 'Fewer separate vehicle trips can reduce local emissions and congestion.'),
  'community-update': action('community-update', 'Share the forecast context', 'Tell your group the forecast source and time before deciding whether to rearrange an outdoor activity.', 'Sharing the context helps the group make one plan around the same forecast and local guidance.')
};

function snapshot(city, kind, current, hours) {
  const low = hours.reduce((best, next) => next.aqi < best.aqi ? next : best);
  return { city: cities[city][0], kind, current, hours, low, band: band(current.aqi)[0] };
}

export async function loadForecast(city, mode, signal) {
  if (!Object.hasOwn(cities, city) || !['live', 'demo'].includes(mode)) throw new Error('Choose a supported city.');
  const [, latitude, longitude, example] = cities[city];
  if (mode === 'demo') {
    const changes = [-6, -11, -23, -40, -54, -57, -50, -43, -31, -27, -19, -10];
    return snapshot(city, 'demo', { aqi: example, pm25: ({ delhi: 89, mumbai: 43, kolkata: 56, lucknow: 70, bengaluru: 21, chennai: 32, hyderabad: 38, kochi: 19 })[city], time: '08:00' },
      changes.map((change, i) => ({ aqi: Math.max(5, example + change), time: String(i + 9).padStart(2, '0') + ':00' })));
  }
  const query = new URLSearchParams({ latitude, longitude, current: 'us_aqi,pm2_5',
    hourly: 'us_aqi', forecast_days: '2', timezone: 'Asia/Kolkata' });
  const timeout = AbortSignal.timeout(12000);
  const response = await fetch('https://air-quality-api.open-meteo.com/v1/air-quality?' + query, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout
  }).catch(() => { throw new Error(loss); });
  if (!response.ok) throw new Error(loss);
  const { current, hourly } = await response.json();
  if (!Number.isFinite(current?.us_aqi) || typeof current.time !== 'string' ||
      !Array.isArray(hourly?.time) || !Array.isArray(hourly.us_aqi)) throw new Error(loss);
  const hours = hourly.time.map((time, i) => ({ time, aqi: hourly.us_aqi[i] }))
    .filter(h => h.time.slice(0, 13) > current.time.slice(0, 13) && Number.isFinite(h.aqi)).slice(0, 12);
  if (!hours.length) throw new Error(loss);
  return snapshot(city, 'live', { time: current.time, aqi: current.us_aqi, pm25: current.pm2_5 }, hours);
}

function choices(input, air) {
  const travel = {
    car: ['combine', 'transit'],
    transit: ['transit', 'route'],
    walk: ['route', 'transit'],
    remote: ['remote', 'combine']
  }[input.travel];
  if (input.flexible && air.low.aqi < air.current.aqi - 10) travel.unshift('retime');
  const home = air.current.aqi > 100 ? ['filter', 'no-smoke'] : ['no-smoke', 'filter'];
  const shared = input.household === 'family' ? ['shared-pickup', 'indoor-meet'] : ['community-update', 'indoor-meet'];
  if (air.current.aqi > 150) shared.reverse();
  return [travel, home, shared];
}


export async function plan(input, air, choose) {
  const allowed = choices(input, air);
  const baseline = allowed.map(group => group[0]);
  if (!choose) return { planner: 'rules', actions: baseline.map(id => actions[id]) };

  const options = [
    baseline,
    allowed.map(group => group[1]),
    [allowed[0].at(-1), baseline[1], allowed[2].at(-1)]
  ];
  const situation = [
    'City: ' + air.city + '. Current US AQI: ' + air.current.aqi + '. Lowest forecast US AQI: ' + air.low.aqi + '.',
    'Travel: ' + ({car: 'car or two-wheeler', transit: 'public transport', walk: 'on foot', remote: 'mostly at home'}[input.travel]) +
      '. Planning for: ' + input.household + '. Can reschedule: ' + (input.flexible ? 'yes' : 'no') + '.',
    ...options.map((ids, i) => 'ABC'[i] + '. ' + ids.map(id => actions[id].title).join('; '))
  ].join('\n');
  const prompt = 'Choose the best daily plan for the context below. Prefer feasible choices that reduce exposure and emissions. Answer with A, B, or C.\n\n' + situation;
  try {
    const response = (await choose(prompt)).trim();
    const letter = response.match(/^(?:Option\s+)?([ABC])(?:\b|$)/i)?.[1]?.toUpperCase();
    if (letter) return { planner: 'ai', actions: options['ABC'.indexOf(letter)].map(id => actions[id]),
      trace: { prompt, choice: letter } };
  } catch {
    // A failed download or incompatible model leaves the vetted plan available.
  }
  return { planner: 'fallback', actions: baseline.map(id => actions[id]) };
}
