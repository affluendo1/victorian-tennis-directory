import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
const { Miniflare, Response } = createRequire(import.meta.url)('miniflare');
const registry = JSON.parse(readFileSync('data/associations.json'));
const profile = registry.associations.find(a=>a.id==='wdta');
const entries = JSON.parse(readFileSync(profile.current_base + 'trols-watch.json'));
const grades = new Map(entries.map(row=>[row[2]+'/'+row[0],row]));
let applications = 0;
const manifestReads = new Set();
const liveReads = new Set();
const runtime = new Miniflare({
  modules: true,
  scriptPath: resolve('cloudflare/trols-watch/worker.mjs'),
  compatibilityDate: '2026-01-01',
  kvNamespaces: ['WATCH_STATE'],
  bindings: { WDTA_TRIAL_ENABLED: '1', GITHUB_DISPATCH_TOKEN: 'local-test-only' },
  outboundService: async request => {
    const url = new URL(request.url);
    if (url.hostname === 'raw.githubusercontent.com') {
      manifestReads.add(url.pathname);
      return Response.json(url.pathname.endsWith('/data/wdta/watch/trols.json') ? entries : []);
    }
    if (url.hostname === 'www.trols.org.au') {
      assert.equal(url.pathname, '/wdta/p_results.php');
      const body = new URLSearchParams(await request.text());
      const key = body.get('season') + '/' + body.get('section');
      assert.equal(body.get('daytime'), grades.get(key)[1]);
      const source = await fetch(url, { method: 'POST', body, signal: AbortSignal.timeout(10_000) });
      if (source.ok) liveReads.add(key);
      return new Response(await source.text(), {status:source.status});
    }
    assert.equal(url.hostname, 'api.github.com');
    if (url.pathname.endsWith('/refresh-associations.yml/dispatches')) {
      applications++;
      assert.deepEqual(await request.json(), { ref: 'main', inputs: { mode: 'watch' }, return_run_details: true });
      return Response.json({workflow_run_id:applications});
    }
    assert(url.pathname.endsWith('/runs/' + applications));
    return Response.json({status:'completed',conclusion:'success'});
  },
});
try {
  const worker = await runtime.getWorker();
  const kv = await runtime.getKVNamespace('WATCH_STATE');
  const now = Date.parse('2026-12-02T00:00:00Z');
  const ticks = Math.ceil(entries.length/12);
  let state = {};
  for (let i=0;i<ticks*3;i++) {
    const event = await worker.scheduled({cron:'* * * * *',scheduledTime:new Date(now+ i*900000)});
    state = await kv.get('vtd:wdta:state','json') || {};
    console.log('tick',i+1,event.outcome,Object.keys(state.observed||{}).length,'of',entries.length);
    if (Object.keys(state.digests||{}).length === entries.length) break;
  }
  assert.deepEqual(new Set(Object.keys(state.digests||{})),new Set(grades.keys()));
  assert.deepEqual(liveReads,new Set(grades.keys()));
  assert.equal(applications,1);
  assert.equal(await kv.get('state'),null);
  console.log('Workerd read and confirmed all',entries.length,'current grades with live TROLS responses and simulated GitHub dispatch.');
} finally {
  await runtime.dispose();
}
