const CACHE_PREFIX="brta-power-ratings-";
const CACHE_NAME=CACHE_PREFIX+"shell-vtd-10a-club-premiers";
const SHELL_FILES=["web/models/wdta-music-calibration.js?v=10a-wdta-skill","web/models/music.js?v=10a-wdta-skill","web/models/music-calibration.js?v=explorer-career","data/associations.json","assets/associations/brta/logo-vtd.png","web/styles/vtd.css?v=10a-finals-identity","web/features/vtd-directory.js?v=10a-finals-identity","web/features/vtd-explorer.js?v=10a-finals-identity","assets/vtd/custom.webp","web/features/vtd-archive.js?v=10a-automatic","assets/vtd/light-mark.webp","assets/vtd/dark-mark.webp","assets/vtd/brta.webp","assets/vtd/icon-180.png?v=vtd-home","assets/vtd/icon-192.png?v=vtd-home","assets/vtd/icon-512.png?v=vtd-home","web/styles/career-history.css?v=explorer-career","web/features/career-history.js?v=10a-wdta-skill","web/features/following-results.js?v=99j-2","web/features/skill-comparison.js?v=wdta-grade-rules","web/models/career-report.js?v=10a-wdta-skill","web/features/player-following.js?v=10-layout","web/features/player-rating-controls.js?v=wdta-grade-rules","web/models/player-careers.js?v=10a-automatic","web/features/players.js?v=10a-laws-finals","web/styles/players.css?v=10a-laws-finals","web/features/tutorials.js?v=vtd-maintenance","web/styles/tutorials.css?v=914","web/features/navigation.js?v=10a-finals-identity","web/styles/navigation.css?v=10a-finals-identity","web/styles/racquet-club.css?v=9112","web/models/racquet-club.js?v=9123b","web/features/racquet-club.js?v=vtd-maintenance","extras/past-software/releases.js?v=9111","web/optional/round-zero.js?v=9111","extras/9013/tools/metrics.json","assets/display-index.json","web/optional/archive-calculator.js?v=vtd-maintenance","web/styles/release91.css?v=10a-laws-finals","web/models/site-routes.js?v=10-layout","web/models/finals-race.js?v=10a-laws-finals","web/features/site-routes.js?v=vtd-maintenance","web/features/finals-race.js?v=10a-laws-finals","web/features/fixture-details.js?v=vtd-maintenance","web/features/scoreline-vault.js?v=vtd-live-parity","web/workers/finals-race-worker.js?v=10a-automatic","web/themes/theme-calendar/presets.js?v=9014","web/features/theme-calendar.js?v=vtd-maintenance","web/styles/archive-secret.css?v=9113","web/features/archive-secret.js?v=9113","web/styles/model-vault.css?v=91011","web/features/model-vault.js?v=10a-finals-identity","web/models/clubs-backend.js?v=99b","web/core/activity.js?v=10-directory","web/models/clubs.js?v=explorer-career","web/features/clubs.js?v=10a-club-premiers","web/styles/clubs.css?v=10a-club-premiers","web/features/model-comparison.js?v=99c","web/models/export-853.js?v=10a-archive-copy-2","web/features/export-853.js?v=wdta-grade-rules","web/styles/update853.css?v=8544","web/models/orchestra.js?v=wdta-exact-scorelines","web/models/orchestra-fit.js?v=8521","web/models/orchestra-bundle.json?v=8543","web/models/orchestra-history.json?v=8521","web/models/competition-formats.js?v=10a-wdta","web/models/association-import.js?v=8521","web/models/lineups.js?v=wdta-rehearsal","web/features/standings-history.js?v=99b","web/styles/update841.css?v=99j-1","web/models/standings.js?v=10a-laws-finals","web/features/round-simulation.js?v=wdta-exact-scorelines","web/features/release84.js?v=99b","web/styles/update84.css?v=vtd-maintenance","web/styles/classic.css?v=99b","web/features/classic-ui.js?v=8521","web/features/reading-pages.js?v=vtd-maintenance","web/styles/update831.css?v=8521","web/models/rm4.js?v=wdta-exact-scorelines","web/models/rm4-engine.js?v=wdta-rehearsal","web/models/rm4-frozen.json?v=8521","web/features/rm4-ui.js?v=wdta-exact-scorelines","web/models/score-formats.js?v=vtd-maintenance","web/models/refinement.js?v=8521", "web/styles/refinement.css?v=10a-preview-2", "web/features/pair-search.js?v=vtd-maintenance", "web/features/team-explorer.js?v=99b",  "web/features/extras-refinement.js?v=8521","web/core/dialogs.js?v=vtd-maintenance","web/models/search-commands.js?v=8521","web/models/theme-studio.js?v=9014","web/features/search-commands.js?v=wdta-rehearsal","web/features/theme-studio.js?v=9014","web/optional/deeds-data.js?v=8521","web/features/model-relay.js?v=8524","web/features/mini-updates.js?v=91","web/styles/mini-updates.css?v=99999","web/optional/deeds.js?v=8521","web/features/club-map.js?v=10-directory","web/styles/studio.css?v=8521","web/vendor/leaflet/leaflet.js?v=8521","web/vendor/leaflet/leaflet.css?v=8521","web/optional/orthography.js?v=8521","web/optional/lexicon.js?v=10-layout","web/optional/lexicon.css?v=8521","web/styles/site.css?v=99i","web/styles/style.css?v=99i","web/styles/future.css?v=10a-preview-2","./","index.html","data.js","manifest.webmanifest","web/workers/rating-worker.js?v=wdta-archive","assets/kavac-display.woff?v=8521","assets/sequence-impact.mp3","assets/gong.mp3","assets/brta-icon-180.png?v=8521","assets/brta-icon-192.png", "assets/brta-icon-192.png?v=8521","manifest.webmanifest?v=vtd-home","web/optional/collection.css?v=8521","web/styles/custom-sections.css?v=99b","web/styles/player-search.css?v=99c","web/styles/team-lab.css?v=8521","web/styles/changelog.css?v=99c","web/optional/ambient.css?v=8521","web/styles/layout.css?v=10a-preview-2","web/styles/polish.css?v=8521","assets/brta-logo.png?v=8521","data.js?v=8521","web/models/player-display.js?v=10a-archive-copy-2","web/models/prediction.js?v=wdta-exact-scorelines","web/optional/records.js?v=8521","web/models/rating-history.js?v=99c","web/models/custom-section-model.js?v=10a-archive-copy-2","web/models/custom-section-tools.js?v=10a-archive-copy-2","web/features/custom-sections.js?v=10a-archive-copy-2","web/features/player-search.js?v=990t","web/models/team-lab.js?v=990t","web/features/team-lab-ui.js?v=990t","web/features/changelog-data.js?v=10a-archive-copy-2","web/features/changelog.js?v=vtd-10-and-1","web/optional/parameters.js?v=8521","web/optional/presentation.js?v=8521","web/models/layout-model.js?v=wdta-grade-rules","web/features/maps.js?v=10-mobile-maps","web/features/waiting-game.js?v=990t","web/core/app.js?v=10a-archive-copy-2","web/core/layout.js?v=10a-laws-finals","web/features/confetti.js?v=8521","web/features/archive.js?v=vtd-maintenance","web/optional/sequence.js?v=8521","web/optional/controls.js?v=9113","web/models/lab-model.js?v=99j-3","web/features/labs.js?v=10a-preview-2","web/core/polish.js?v=99b","web/core/pwa.js?v=standalone-updates","web/models/fixture-records.js?v=10a-finals-identity","web/features/latest-round.js?v=99e","web/features/following.js?v=vtd-maintenance","web/features/share-cards.js?v=10-layout","web/features/competition-formats.js?v=wdta-grade-rules","web/styles/results.css?v=99b"];
const scopedUrl=path=>new URL(path,self.registration.scope).href;
self.addEventListener("install",event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE_NAME);
    await cache.addAll(SHELL_FILES.map(path=>new Request(scopedUrl(path),{cache:"reload"})));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate",event=>{
  event.waitUntil((async()=>{
    const names=await caches.keys();
    await Promise.all(names.filter(name=>name.startsWith(CACHE_PREFIX)&&name!==CACHE_NAME).map(name=>caches.delete(name)));
    await self.clients.claim();
  })());
});
async function networkFirst(request){
  let cache;
  try{cache=await caches.open(CACHE_NAME)}catch{}
  const url=new URL(request.url);
  const versionedCode=url.searchParams.has('v')&&/\.(?:js|css)$/.test(url.pathname);
  const cached=async()=>{
    try {
      return await cache?.match(request)||(versionedCode?undefined:await cache?.match(request,{ignoreSearch:true}));
    } catch { return undefined; }
  };
  try{
    const response=await fetch(request,request.mode==="navigate"?{cache:"no-cache"}:undefined);
    if(response.ok){
      // Quota/private-mode cache failures must never discard a valid network response.
      try{await cache?.put(request,response.clone())}catch{}
      return response;
    }
    return await cached()||response;
  }catch{}
  const hit=await cached();if(hit)return hit;
  // HTML is only a navigation fallback. it is never valid JavaScript, CSS or JSON.
  if(request.mode==="navigate"){
    try{const shell=await cache?.match(scopedUrl("index.html"));if(shell)return shell}catch{}
  }
  return new Response("You are offline. Reconnect to open Victorian Tennis Directory.",{status:503,headers:{"Content-Type":"text/plain; charset=utf-8"}});
}
self.addEventListener("fetch",event=>{
  const request=event.request;
  if(request.method!=="GET")return;
  const url=new URL(request.url);
  const scope=new URL(self.registration.scope);
  if(url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
  if(url.pathname.startsWith(scope.pathname+"extras/past-software/"))return;
  if(request.mode==="navigate"){event.respondWith(networkFirst(request));return}
  if(!/\.(?:js|json(?:\.gz)?|css|png|jpe?g|webp|webmanifest|woff2?|mp3)$/.test(url.pathname))return;
  event.respondWith(networkFirst(request));
});
/* BRTA Power Ratings 9.9g */
