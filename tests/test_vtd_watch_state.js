'use strict';
const assert = require('node:assert/strict');

(async () => {
  const {check, fingerprint, refreshDispatcher} = await import('../cloudflare/trols-watch/worker.mjs');
  const resultsHtml = '<form></form><hr size="1"><table><tr><th>Home Team</th></tr><tr><td>A vs B</td></tr></table>';
  const emptyHtml = '<form></form><hr size="1"><table align="center"><tr><th class="sr">No Matches recorded.</td></tr></table>';
  const emptyDigest = await fingerprint(emptyHtml);
  assert.equal(emptyDigest, await fingerprint(emptyHtml));
  assert.notEqual(emptyDigest, await fingerprint(resultsHtml));
  await assert.rejects(() => fingerprint('<html><body>Unavailable</body></html>'), /TROLS result table missing/);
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
  let dispatches = 0;
  let complete = false;
  const github = async (path, options) => {
    if (path.startsWith('/runs/')) {
      return Response.json({ status: complete ? 'completed' : 'in_progress' });
    }
    assert.equal(path, '/workflows/refresh-associations.yml/dispatches');
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), {
      ref: 'main', inputs: { mode: 'watch', sections: 'UA001' }, return_run_details: true,
    });
    return Response.json({ workflow_run_id: ++dispatches });
  };
  const refresh = refreshDispatcher(env);
  assert.deepEqual(await Promise.all([refresh(github, ['UA001']), refresh(github)]), [1, 1]);
  assert.equal(dispatches, 1);
  assert.equal(await refreshDispatcher(env)(github), null);
  complete = true;
  assert.equal(await refreshDispatcher(env)(github, ['UA001']), 2);
  console.log('The VTD watcher preserves a pending legacy run, isolates association state and can read a legacy manifest.');
})().catch(error => { console.error(error); process.exitCode = 1; });
