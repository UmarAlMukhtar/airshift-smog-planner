import assert from 'node:assert/strict';
import test from 'node:test';
import { loadForecast, plan } from './public/planner.mjs';

const input = { travel: 'car', household: 'family', flexible: true };
const forecast = await loadForecast('delhi', 'demo');

test('practice forecast identifies the lowest hour and each action has an impact', async () => {
  assert.equal(forecast.kind, 'demo');
  assert.equal(forecast.current.aqi, 183);
  assert.equal(forecast.low.aqi, 126);
  const result = await plan(input, forecast);
  assert.equal(result.planner, 'rules');
  assert.equal(result.actions.length, 3);
  assert.ok(result.actions.every(a => a.action && a.impact));
});

test('a model gets the user context and can select from vetted actions', async () => {
  const result = await plan(input, forecast, async prompt => {
    assert.match(prompt, /New Delhi.*183/);
    assert.match(prompt, /car or two-wheeler/);
    return 'B.';
  });
  assert.equal(result.planner, 'ai');
  assert.equal(result.trace.choice, 'B');
  assert.equal(result.actions[0].id, 'combine');
  assert.equal((await plan(input, forecast, async () => 'unparseable')).planner, 'fallback');
});

test('a fixed commute is never asked to shift its time', async () => {
  for (const choice of ['A', 'B', 'C']) {
    const result = await plan({ ...input, flexible: false }, forecast, async () => choice);
    assert.ok(result.actions.every(a => a.id !== 'retime'));
  }
});

test('unsupported cities and data modes are rejected before fetching', async () => {
  await assert.rejects(loadForecast('not-a-city', 'live'));
  await assert.rejects(loadForecast('delhi', 'unknown'));
});
