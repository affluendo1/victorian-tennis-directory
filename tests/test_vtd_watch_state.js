'use strict';
const assert = require('node:assert/strict');

(async () => {
  const {check} = await import('../cloudflare/trols-watch/worker.mjs');
  const legacy = {digests: {'season/section': 'confirmed'}, pending: {runId: 42, digests: {'season/section': 'new'}}};
  const state = new Map([['state', legacy], ['wdta-state', {cursor: 2}]]);
  const env = {
    WATCH_STATE: {
      get: key => Promise.resolve(structuredClone(state.get(key))),
      put: (key, value) => Promise.resolve(state.set(key, JSON.parse(value))),
    },
    GITHUB_DISPATCH_TOKEN: 'local-test-only',
  };
  const now = new Date('2026-12-04T00:00:00.000Z');
  const request = async url => {
    assert.match(url, /\/runs\/42$/);
    return Response.json({status: 'completed', conclusion: 'success'});
  };
  assert.deepEqual(await check(env, now, request, 'brta'), {finished: 42, conclusion: 'success'});
  assert.deepEqual(state.get('vtd:brta:state'), {digests: {'season/section': 'new'}});
  assert.deepEqual(state.get('state'), legacy);
  assert.deepEqual(state.get('wdta-state'), {cursor: 2});

  const requests = [];
  const manifests = async url => {
    requests.push(url);
    return url.endsWith('data/brta/watch/trols.json') ? new Response(null, {status: 404}) : Response.json([]);
  };
  assert.deepEqual(await check(env, now, manifests, 'brta'), {checked: 0, changed: []});
  assert.match(requests[0], /\/data\/brta\/watch\/trols\.json$/);
  assert.match(requests[1], /\/data\/site\/trols-watch\.json$/);
  console.log('The VTD watcher preserves a pending legacy run, isolates association state and can read a legacy manifest.');
})().catch(error => { console.error(error); process.exitCode = 1; });
