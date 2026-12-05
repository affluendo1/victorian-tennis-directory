import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { fingerprint } from '../cloudflare/trols-watch/worker.mjs';

// Exercise the actual scheduled handler and KV in Workerd. Only GitHub and its
// input manifest are replaced locally. The dispatched scraper reads live TROLS.
const { Miniflare, Response } = createRequire(import.meta.url)('miniflare');
const run = promisify(execFile);
const repo = fileURLToPath(new URL('..', import.meta.url));
const [manifestFile, target, output] = process.argv.slice(2);
assert(manifestFile && target && output, 'Pass the watcher manifest, a current grade code and a capture output directory.');
const manifest = JSON.parse(await readFile(manifestFile, 'utf8'));
const entry = manifest.find(([grade]) => grade === target);
assert(entry, `Grade ${target} is absent from the watcher manifest`);
const [grade, competition, season, dates] = entry;
const key = `${season}/${grade}`;
const trigger = new Date(`${dates[0]}T00:00:00Z`);
const capture = resolve(output);
const runId = 1;
let dispatched, scrape, reads = 0;

const runtime = new Miniflare({
  modules: true,
  scriptPath: resolve(repo, 'cloudflare/trols-watch/worker.mjs'),
  compatibilityDate: '2026-01-01',
  kvNamespaces: ['WATCH_STATE'],
  bindings: { WDTA_TRIAL_ENABLED: '1', GITHUB_DISPATCH_TOKEN: 'local-test-only' },
  outboundService: async request => {
    try {
      const url = new URL(request.url);
      if (url.hostname === 'raw.githubusercontent.com') {
        return Response.json(url.pathname.endsWith('/data/wdta/watch/trols.json') ? [entry] : []);
      }
      if (url.hostname === 'www.trols.org.au') {
        assert.equal(url.pathname, '/wdta/p_results.php');
        assert.equal(request.method, 'POST');
        const body = new URLSearchParams(await request.text());
        assert.deepEqual(Object.fromEntries(body), { which: '1', style: '', daytime: competition, season, section: grade });
        reads++;
        const live = await fetch(url, { method: 'POST', body, signal: AbortSignal.timeout(10_000) });
        return new Response(await live.text(), { status: live.status });
      }
      assert.equal(url.hostname, 'api.github.com', 'Unexpected Worker request');
      if (url.pathname.endsWith('/refresh-associations.yml/dispatches')) {
        assert.equal(request.method, 'POST');
        assert.deepEqual(await request.json(), { ref: 'main', inputs: { mode: 'watch' }, return_run_details: true });
        assert.equal(dispatched, undefined, 'The unchanged grade triggered a second dispatch');
        dispatched = run('python', ['-m', 'scraper.trols_collect', '--associations', 'wdta', '--history', 'current',
          '--section-codes', grade, '--limit-clubs', '0', '--card-workers', '2', '--refresh', '--out', capture], { cwd: repo })
          .then(result => { scrape = { status: 'completed', conclusion: 'success' }; return result; })
          .catch(error => { scrape = { status: 'completed', conclusion: 'failure' }; return { error }; });
        return Response.json({ workflow_run_id: runId });
      }
      assert(url.pathname.endsWith(`/runs/${runId}`));
      return Response.json(scrape || { status: 'in_progress' });
    } catch (error) {
      console.error('Watcher test transport failed at', new URL(request.url).hostname, error);
      throw error;
    }
  },
});

try {
  const worker = await runtime.getWorker();
  const kv = await runtime.getKVNamespace('WATCH_STATE');
  const invoke = async hours => {
    const result = await worker.scheduled({ cron: '* * * * *', scheduledTime: new Date(+trigger + hours * 3_600_000) });
    assert.equal(result.outcome, 'ok');
    return kv.get('vtd:wdta:state', 'json');
  };
  const pending = await invoke(0);
  assert.equal(pending.pending.runId, runId);
  assert(!pending.digests[key]);
  assert(dispatched);
  const task = await dispatched;
  if (task.error) throw task.error;
  const recorded = JSON.parse(await readFile(resolve(capture, 'wdta/manifest.json'), 'utf8'));
  assert(recorded.finished && !recorded.errors.length && recorded.sections.length === 1);
  const [result] = recorded.sections;
  assert.equal(result.matches_collected, result.matches_available);
  const section = JSON.parse(await readFile(resolve(capture, 'wdta', result.path), 'utf8'));
  const digest = await fingerprint(await readFile(resolve(capture, 'wdta', section.results.raw_path), 'utf8'));
  assert.equal(digest, pending.pending.digests[key], 'TROLS changed between the watcher and scraper reads');
  const accepted = await invoke(0);
  assert.equal(accepted.pending, undefined);
  assert.equal(accepted.digests[key], digest);
  await invoke(1);
  assert.equal(reads, 3, 'WDTA must keep scanning during acknowledgement and cooldown');
  assert.equal(await kv.get('state'), null, 'The WDTA run changed BRTA state');
  console.log(`Scheduled Worker → live WDTA ${grade} → local dispatch → scraper → KV: ${result.matches_collected} scorecards validated.`);
} finally {
  await runtime.dispose();
}
