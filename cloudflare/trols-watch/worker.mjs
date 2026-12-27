const REPO = "affluendo1/victorian-tennis-directory";
const GITHUB = `https://api.github.com/repos/${REPO}/actions`;
const SOURCE = `https://raw.githubusercontent.com/${REPO}/`;
const DAY_MS = 86_400_000;
const WDTA_TICK_MINUTES = 15;
const WDTA_REFRESH_INTERVAL = 60 * 60_000;
const REFRESH_WORKFLOW = "refresh-associations.yml";
const REFRESH_STATE = "vtd:refresh:pending";
const watchers = {
  brta: { legacyStateKey: "state", legacyManifest: "trols-watch.json", workflow: "fast-results.yml", limit: 24, minutes: 1 },
  wdta: { legacyStateKey: "wdta-state", legacyManifest: "wdta-trols-watch.json", workflow: "wdta-current-trial.yml", limit: 12, minutes: WDTA_TICK_MINUTES },
};
const localDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Australia/Melbourne" });
const manifestKey = ([section, , season]) => `${season}/${section}`;

export function targets(sections, now, { limit, minutes } = watchers.brta) {
  const today = Date.parse(localDate.format(now));
  const eligible = sections.filter(([, , , dates]) =>
    dates.some(date => {
      const age = today - Date.parse(date);
      return age >= 0 && age <= 4 * DAY_MS;
    }),
  );
  const batches = Math.ceil(eligible.length / limit);
  const start = batches > 1 ? Math.floor(now / (minutes * 60_000)) % batches * limit : 0;
  return eligible.slice(start, start + limit);
}

export async function fingerprint(html) {
  // this table follows the season/section form. the form and the page chrome
  // can change without any fixture having changed.
  const table = html.match(/<\/form>\s*(?:<(?:br|hr)\b[^>]*>\s*)*<table\b[^>]*>([\s\S]*?)<\/table>/i)?.[1];
  const hasResults = table && /<th\b[^>]*>\s*Home Team/i.test(table);
  const noMatches = table && /<th\b[^>]*>\s*No Matches recorded\./i.test(table);
  if (!hasResults && !noMatches) throw new Error("TROLS result table missing");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(table));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function observe([section, daytime, season], request, association) {
  const response = await request(`https://www.trols.org.au/${association}/p_results.php`, {
    method: "POST",
    body: new URLSearchParams({ which: "1", style: "", daytime, season, section }),
    signal: AbortSignal.timeout(association === "wdta" ? 12_000 : 4000),
  });
  if (!response.ok) throw new Error(`TROLS returned HTTP ${response.status} for ${section}`);
  const html = await response.text();
  if (association === "wdta") {
    const attribute = (tag, name) => tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"))
      ?.slice(1).find(value => value !== undefined);
    const selects = [...html.matchAll(/<select\b([^>]*)>([\s\S]*?)<\/select>/gi)];
    for (const [name, expected] of Object.entries({ daytime, season, section })) {
      const select = selects.find(([, tag]) => attribute(tag, "id") === name || attribute(tag, "name") === name);
      const options = select ? [...select[2].matchAll(/<option\b([^>]*)>/gi)] : [];
      const selected = options.find(([, tag]) => /(?:^|\s)selected(?:\s|=|$)/i.test(tag));
      if (!selected || attribute(selected[1], "value") !== expected) {
        throw new Error(`TROLS returned the wrong ${name} for WDTA ${section}`);
      }
    }
  }
  return [`${season}/${section}`, await fingerprint(html), section];
}

async function dispatch(github, workflow, payload) {
  const response = await github(`/workflows/${workflow}/dispatches`, {
    method: "POST", body: JSON.stringify({ ...payload, return_run_details: true }),
  });
  if (!response.ok) throw new Error(`GitHub dispatch returned HTTP ${response.status}`);
  const { workflow_run_id: runId } = await response.json();
  if (!Number.isSafeInteger(runId)) throw new Error("GitHub dispatch did not return a run ID");
  return runId;
}

// One shared workflow per tick, even when both monitors have new results. An
// older run cannot acknowledge observations that were made after it started.
export function refreshDispatcher(env) {
  let started;
  return (github, sections) => {
    started ??= (async () => {
      const pending = await env.WATCH_STATE.get(REFRESH_STATE, "json");
      if (pending) {
        const response = await github(`/runs/${pending.runId}`);
        if (!response.ok) throw new Error(`Shared refresh status returned HTTP ${response.status}`);
        if ((await response.json()).status !== "completed") return null;
      }
      const inputs = { mode: "watch" };
      if (sections?.length) inputs.sections = sections.join(",");
      const runId = await dispatch(github, REFRESH_WORKFLOW, { ref: "main", inputs });
      await env.WATCH_STATE.put(REFRESH_STATE, JSON.stringify({ runId }));
      return runId;
    })();
    return started;
  };
}

async function watchManifest(request, association, ref) {
  const options = { signal: AbortSignal.timeout(5000) };
  const root = SOURCE + ref + "/";
  const response = await request(root + "data/" + association + "/watch/trols.json", options);
  if (response.status !== 404) return response;
  return request(root + "data/site/" + watchers[association].legacyManifest, options);
}

async function scanWDTA(env, now, request, github, state, stateKey, refresh) {
  const watcher = watchers.wdta;
  const ref = env.WDTA_WATCH_REF || "main";
  const manifest = await watchManifest(request, "wdta", ref);
  if (!manifest.ok) throw new Error(`WDTA manifest returned HTTP ${manifest.status}`);
  const entries = await manifest.json();
  const keys = new Set(entries.map(manifestKey));
  if (!keys.size || keys.size !== entries.length) throw new Error("Invalid or duplicate WDTA watch grades");

  const keepCurrent = digests => Object.fromEntries(Object.entries(digests ?? {}).filter(([key]) => keys.has(key)));
  const confirmed = keepCurrent(state.digests);
  const observed = keepCurrent(state.observed);
  let pending = state.pending;
  let lastDispatch = state.lastDispatch;
  const report = { checked: 0, total: entries.length, changed: [] };

  if (pending) {
    try {
      const response = await github(`/runs/${pending.runId}`);
      if (!response.ok) throw new Error(`WDTA run status returned HTTP ${response.status}`);
      const run = await response.json();
      if (run.status === "completed") {
        if (run.conclusion === "success") Object.assign(confirmed, keepCurrent(pending.digests));
        report.finished = pending.runId;
        report.conclusion = run.conclusion;
        pending = undefined;
      } else {
        report.waitingFor = pending.runId;
      }
    } catch (error) {
      report.statusError = error.message;
    }
  }

  const start = (state.cursor ?? 0) % entries.length;
  const count = Math.min(watcher.limit, entries.length);
  const batch = Array.from({ length: count }, (_, offset) => entries[(start + offset) % entries.length]);
  let attempted = 0;
  for (let i = 0; i < batch.length; i += 3) {
    const group = batch.slice(i, i + 3);
    const results = await Promise.allSettled(group.map(entry => observe(entry, request, "wdta")));
    attempted += group.length;
    for (const result of results) {
      if (result.status === "fulfilled") {
        const [key, digest] = result.value;
        observed[key] = digest;
        report.checked++;
      } else {
        console.warn(result.reason.message);
      }
    }
    if (results.some(result => result.status === "rejected" && /HTTP 429/.test(result.reason.message))) break;
  }

  const changed = Object.fromEntries(Object.entries(observed).filter(([key, digest]) => confirmed[key] !== digest));
  report.changed = Object.keys(changed).map(key => key.split("/")[1]);
  report.observed = Object.keys(observed).length;
  report.failed = attempted - report.checked;
  const initialSweepComplete = report.observed === entries.length;
  const cooledDown = now.getTime() - (lastDispatch ?? 0) >= WDTA_REFRESH_INTERVAL;
  if (!pending && !report.finished && report.changed.length && initialSweepComplete && cooledDown) {
    // Keep observations and make the next check retry if dispatch fails.
    try {
      const runId = ref === "main" && env.VTD_LEGACY_DISPATCH !== "1"
        ? await refresh(github)
        : await dispatch(github, watcher.workflow, { ref });
      if (runId) {
        pending = { runId, digests: changed };
        lastDispatch = now.getTime();
        report.dispatched = runId;
      } else {
        report.deferred = true;
      }
    } catch (error) {
      report.dispatchError = error.message;
    }
  }
  await env.WATCH_STATE.put(stateKey, JSON.stringify({
    digests: confirmed, observed, pending, lastDispatch, cursor: (start + attempted) % entries.length,
  }));
  if (report.dispatchError) throw new Error(report.dispatchError);
  if (!report.checked) throw new Error("No WDTA grade pages could be read in this batch");
  return report;
}

export async function check(env, now, request = fetch, association = "brta", refresh = refreshDispatcher(env)) {
  const watcher = watchers[association];
  if (!env.GITHUB_DISPATCH_TOKEN) throw new Error("GITHUB_DISPATCH_TOKEN is missing");
  const ref = association === "wdta" && env.WDTA_WATCH_REF;
  const suffix = ref && ref !== "main" ? ":" + ref : "";
  const stateKey = `vtd:${association}:state${suffix}`;
  const state = await env.WATCH_STATE.get(stateKey, "json") ??
    await env.WATCH_STATE.get(watcher.legacyStateKey + suffix, "json") ?? {};
  const github = (path, options = {}) => request(GITHUB + path, {
    ...options,
    headers: {
      Authorization: `Bearer ${env.GITHUB_DISPATCH_TOKEN}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2026-03-10",
      "User-Agent": "VTD-TROLS-Watcher",
    },
    signal: AbortSignal.timeout(8000),
  });
  if (association === "wdta") return scanWDTA(env, now, request, github, state, stateKey, refresh);
  const digests = state.digests ?? {};
  if (state.pending) {
    const response = await github(`/runs/${state.pending.runId}`);
    if (!response.ok) throw new Error(`GitHub run status returned HTTP ${response.status}`);
    const run = await response.json();
    if (run.status !== "completed") return { waitingFor: state.pending.runId };
    if (run.conclusion === "success") Object.assign(digests, state.pending.digests);
    else console.warn("Targeted sync did not succeed", state.pending.runId, run.conclusion);
    await env.WATCH_STATE.put(stateKey, JSON.stringify({ ...state, digests, pending: undefined }));
    // avoid a second write to the same KV key in the same tick.
    return { finished: state.pending.runId, conclusion: run.conclusion };
  }

  const manifest = await watchManifest(request, association, "main");
  if (!manifest.ok) throw new Error(`Manifest returned HTTP ${manifest.status}`);
  const entries = await manifest.json();
  const sections = targets(entries, now, watcher);
  const changed = {};
  const codes = [];
  let checked = 0;
  for (let start = 0; start < sections.length; start += 3) {
    const batch = await Promise.allSettled(sections.slice(start, start + 3).map(entry => observe(entry, request, association)));
    for (const result of batch) {
      if (result.status === "rejected") {
        console.warn(result.reason.message);
        continue;
      }
      const [key, digest, code] = result.value;
      checked++;
      if (digests[key] !== digest) {
        changed[key] = digest;
        codes.push(code);
      }
    }
    if (batch.some(result => result.status === "rejected" && /HTTP 429/.test(result.reason.message))) break;
  }
  if (sections.length && !checked) throw new Error("No eligible TROLS pages could be read");
  if (!codes.length) return { checked, changed: [] };

  const runId = env.VTD_LEGACY_DISPATCH === "1"
    ? await dispatch(github, watcher.workflow, { ref: "main", inputs: { sections: codes.join(",") } })
    : await refresh(github, codes);
  if (!runId) return { checked, changed: codes, deferred: true };
  await env.WATCH_STATE.put(stateKey, JSON.stringify({ digests, pending: { runId, digests: changed } }));
  return { checked, changed: codes, dispatched: runId };
}

export default {
  async scheduled(event, env) {
    const now = new Date(event.scheduledTime);
    const refresh = refreshDispatcher(env);
    const run = async association => console.log("VTD TROLS watcher", association, await check(env, now, fetch, association, refresh));
    const jobs = [run("brta")];
    if ((env.WDTA_WATCH_ENABLED ?? env.WDTA_TRIAL_ENABLED ?? "1") === "1" && now.getUTCMinutes() % WDTA_TICK_MINUTES === 0) jobs.push(run("wdta"));
    const results = await Promise.allSettled(jobs);
    const errors = results.filter(result => result.status === "rejected").map(result => result.reason);
    if (errors.length) throw new AggregateError(errors, errors.map(error => error.message).join("; "));
  },
};
