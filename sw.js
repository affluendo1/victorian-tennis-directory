const CACHE_PREFIX="vtd-directory-";
const LEGACY_CACHE_PREFIX="brta-power-ratings-";
const CACHE_NAME=CACHE_PREFIX+"shell-maintenance-dec11";
const SHELL_FILES=["Definitely nothing here/web/features/player-heading.js","Definitely nothing here/web/features/brand-message.js","Definitely nothing here/web/optional/return-scene.js","Definitely nothing here/web/features/random-layout.js","web/core/extras-access.js","web/core/storage-migration.js","web/models/associations/wdta/music.js?v=neutralisation-2","web/models/music.js?v=neutralisation-2","web/models/associations/brta/music.js?v=neutralisation-2","data/associations.json","assets/associations/brta/logo-vtd.png","web/styles/vtd.css?v=maintenance-dec11","web/features/vtd-directory.js?v=maintenance-dec11","web/features/vtd-explorer.js?v=neutralisation-2","assets/vtd/custom.webp","web/features/vtd-archive.js?v=neutralisation-2","assets/vtd/light-mark.webp","assets/vtd/dark-mark.webp","assets/vtd/brta.webp","assets/vtd/icon-180.png?v=vtd-home","assets/vtd/icon-192.png?v=vtd-home","assets/vtd/icon-512.png?v=vtd-home","web/styles/career-history.css?v=neutralisation-2","web/features/career-history.js?v=neutralisation-2","web/features/following-results.js?v=neutralisation-2","web/features/skill-comparison.js?v=neutralisation-2","web/models/career-report.js?v=neutralisation-2","web/features/player-following.js?v=neutralisation-2","web/features/player-rating-controls.js?v=neutralisation-2","web/models/player-careers.js?v=neutralisation-2","web/features/players.js?v=neutralisation-2","web/styles/players.css?v=neutralisation-2","web/features/tutorials.js?v=neutralisation-2","web/styles/tutorials.css?v=neutralisation-2","web/features/navigation.js?v=neutralisation-2","web/styles/navigation.css?v=neutralisation-2","Definitely nothing here/web/styles/racquet-club.css?v=neutralisation-2","Definitely nothing here/web/models/racquet-club.js?v=neutralisation-2","Definitely nothing here/web/features/racquet-club.js?v=neutralisation-2","Definitely nothing here/extras/past-software/releases.js?v=neutralisation-2","Definitely nothing here/web/optional/round-zero.js?v=neutralisation-2","Definitely nothing here/extras/9013/tools/metrics.json","Definitely nothing here/assets/display-index.json","Definitely nothing here/web/optional/archive-calculator.js?v=neutralisation-2","web/styles/release91.css?v=neutralisation-2","web/models/site-routes.js?v=neutralisation-2","web/models/finals-race.js?v=neutralisation-2","web/features/site-routes.js?v=neutralisation-2","web/features/finals-race.js?v=neutralisation-2","web/features/fixture-details.js?v=neutralisation-2","Definitely nothing here/web/features/scoreline-vault.js?v=neutralisation-2","web/workers/finals-race-worker.js?v=neutralisation-2","Definitely nothing here/web/themes/theme-calendar/presets.js?v=neutralisation-2","Definitely nothing here/web/features/theme-calendar.js?v=neutralisation-2","Definitely nothing here/web/styles/archive-secret.css?v=neutralisation-2","Definitely nothing here/web/features/archive-secret.js?v=neutralisation-2","Definitely nothing here/web/styles/model-vault.css?v=neutralisation-2","Definitely nothing here/web/features/model-vault.js?v=neutralisation-2","web/models/clubs-backend.js?v=neutralisation-2","web/core/activity.js?v=neutralisation-2","web/models/clubs.js?v=neutralisation-2","web/features/clubs.js?v=maintenance-dec11","web/styles/clubs.css?v=neutralisation-2","Definitely nothing here/web/features/model-comparison.js?v=neutralisation-2","web/models/export-853.js?v=neutralisation-2","web/features/export-853.js?v=neutralisation-2","web/styles/update853.css?v=maintenance-dec11","web/models/orchestra.js?v=neutralisation-2","web/models/orchestra-fit.js?v=neutralisation-2","web/models/orchestra-bundle.json?v=8543","web/models/associations/brta/orchestra-history.json?v=8521","web/models/competition-formats.js?v=neutralisation-2","web/models/association-import.js?v=neutralisation-2","web/models/lineups.js?v=neutralisation-2","web/features/standings-history.js?v=neutralisation-2","web/styles/update841.css?v=neutralisation-2","web/models/standings.js?v=neutralisation-2","web/features/round-simulation.js?v=neutralisation-2","web/features/release84.js?v=neutralisation-2","web/styles/update84.css?v=neutralisation-2","web/styles/classic.css?v=neutralisation-2","web/features/classic-ui.js?v=neutralisation-2","web/features/reading-pages.js?v=neutralisation-2","web/styles/update831.css?v=neutralisation-2","web/models/rm4.js?v=neutralisation-2","web/models/rm4-engine.js?v=neutralisation-2","web/models/rm4-frozen.json?v=8521","web/features/rm4-ui.js?v=neutralisation-2","web/models/score-formats.js?v=neutralisation-2","web/models/refinement.js?v=neutralisation-2", "web/styles/refinement.css?v=neutralisation-2", "web/features/pair-search.js?v=neutralisation-2", "web/features/team-explorer.js?v=neutralisation-2",  "Definitely nothing here/web/features/extras-refinement.js?v=neutralisation-2","web/core/dialogs.js?v=neutralisation-2","web/models/search-commands.js?v=neutralisation-2","web/models/theme-studio.js?v=neutralisation-2","web/features/search-commands.js?v=neutralisation-2","web/features/theme-studio.js?v=neutralisation-2","Definitely nothing here/web/optional/deeds-data.js?v=neutralisation-2","Definitely nothing here/web/features/model-relay.js?v=neutralisation-2","web/features/mini-updates.js?v=neutralisation-2","web/styles/mini-updates.css?v=neutralisation-2","Definitely nothing here/web/optional/deeds.js?v=neutralisation-2","web/features/club-map.js?v=neutralisation-2","web/styles/studio.css?v=neutralisation-2","web/vendor/leaflet/leaflet.js?v=neutralisation-2","web/vendor/leaflet/leaflet.css?v=neutralisation-2","Definitely nothing here/web/optional/orthography.js?v=neutralisation-2","Definitely nothing here/web/optional/lexicon.js?v=neutralisation-2","Definitely nothing here/web/optional/lexicon.css?v=neutralisation-2","web/styles/site.css?v=neutralisation-2","web/styles/style.css?v=neutralisation-2","web/styles/future.css?v=neutralisation-2","./","index.html","data/brta/data.js","manifest.webmanifest","web/workers/rating-worker.js?v=neutralisation-2","Definitely nothing here/assets/kavac-display.woff?v=8521","Definitely nothing here/assets/sequence-impact.mp3","Definitely nothing here/assets/gong.mp3","manifest.webmanifest?v=vtd-home","Definitely nothing here/web/optional/collection.css?v=neutralisation-2","web/styles/custom-sections.css?v=neutralisation-2","web/styles/player-search.css?v=neutralisation-2","web/styles/team-lab.css?v=neutralisation-2","web/styles/changelog.css?v=neutralisation-2","Definitely nothing here/web/optional/ambient.css?v=neutralisation-2","web/styles/layout.css?v=neutralisation-2","web/styles/polish.css?v=neutralisation-2","data/brta/data.js?v=neutralisation-2","web/models/player-display.js?v=neutralisation-2","web/models/prediction.js?v=neutralisation-2","Definitely nothing here/web/optional/records.js?v=neutralisation-2","web/models/rating-history.js?v=neutralisation-2","web/models/custom-section-model.js?v=neutralisation-2","web/models/custom-section-tools.js?v=neutralisation-2","web/features/custom-sections.js?v=neutralisation-2","web/features/player-search.js?v=neutralisation-2","web/models/team-lab.js?v=neutralisation-2","web/features/team-lab-ui.js?v=neutralisation-2","web/features/changelog-data.js?v=neutralisation-2","web/features/changelog.js?v=maintenance-dec11","Definitely nothing here/web/optional/parameters.js?v=neutralisation-2","Definitely nothing here/web/optional/presentation.js?v=neutralisation-2","web/models/layout-model.js?v=neutralisation-2","web/features/maps.js?v=neutralisation-2","web/features/waiting-game.js?v=neutralisation-2","web/core/app.js?v=maintenance-dec11","web/core/layout.js?v=neutralisation-2","web/features/confetti.js?v=neutralisation-2","Definitely nothing here/web/features/archive.js?v=neutralisation-2","Definitely nothing here/web/optional/sequence.js?v=neutralisation-2","Definitely nothing here/web/optional/controls.js?v=neutralisation-2","web/models/lab-model.js?v=neutralisation-2","web/features/labs.js?v=neutralisation-2","web/core/polish.js?v=neutralisation-2","web/core/pwa.js?v=neutralisation-2","web/models/fixture-records.js?v=neutralisation-2","web/features/latest-round.js?v=neutralisation-2","web/features/following.js?v=neutralisation-2","web/features/share-cards.js?v=neutralisation-2","web/features/competition-formats.js?v=neutralisation-2","web/styles/results.css?v=neutralisation-2"];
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
    await Promise.all(names.filter(name=>(name.startsWith(CACHE_PREFIX)||name.startsWith(LEGACY_CACHE_PREFIX))&&name!==CACHE_NAME).map(name=>caches.delete(name)));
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
  if(url.pathname.startsWith(new URL("Definitely nothing here/extras/past-software/",scope).pathname))return;
  if(request.mode==="navigate"){event.respondWith(networkFirst(request));return}
  if(!/\.(?:js|json(?:\.gz)?|css|png|jpe?g|webp|webmanifest|woff2?|mp3)$/.test(url.pathname))return;
  event.respondWith(networkFirst(request));
});
