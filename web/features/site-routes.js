(function () {
  'use strict';
  const routes = VTDSiteRoutes;
  const base = new URL('.', document.baseURI);
  const directory = Boolean(document.getElementById('vtdHome'));
  if (!document.querySelector('base')) {
    const element = document.createElement('base');
    element.href = base.href;
    document.head.prepend(element);
  }
  const parameters = new URLSearchParams(location.search);
  const redirected = parameters.get('vtd-route') || parameters.get('brta-route');
  let redirectedPath = redirected && routes.parse(redirected) ? redirected.replace(/^\/+/, '') : '';
  if (!directory && redirectedPath) history.replaceState(null, '', new URL(redirectedPath, base));
  let opening = false, started = false, fixture = null, fixturePage = null, club = null, panel = null, revision = 0;

  function competitionRoutes() {
    const source = window.VTDData?.currentProfile();
    return source && !source.bundled
      ? Object.fromEntries(associationData().catalog.map(row => [row.competition_code,routes.slug(row.competition_code)]))
      : undefined;
  }

  function read() {
    const path = directory ? redirectedPath || window.VTDDirectory?.officialRoute()?.path : location.pathname.slice(base.pathname.length);
    return path && routes.parse(path,competitionRoutes());
  }

  function notice(message) {
    $('#statusStrip').querySelector('.route-notice')?.remove();
    const element = document.createElement('p');
    element.className = 'notice route-notice';
    element.setAttribute('role', 'status');
    element.textContent = message;
    $('#statusStrip').append(element);
  }

  const flatten = groups => (groups || []).flatMap(group =>
    (group.fixtures || []).map(row => ({ ...group, fixtures: undefined, ...row })));
  const publishedFixtures = page => {
    const results = flatten(D.results);
    if (page === 'results') return results;
    return [...results.filter(row => !isPlayoff(row) || !VTDStandings.pending(row)),
      ...flatten(D.upcomingFixtures).filter(row => canPredictFixture(row, row.round))];
  };

  function publish(replace = false) {
    const current = window.VTDDirectory?.officialRoute();
    if (!started || opening || !D || window.VTDDirectory?.isPreviewing() ||
        directory && (!current || current.path === 'about' || D.meta.association !== current.source.id)) return;
    const page = fixturePage || activePage;
    const options = { view: ratingView, fixture, club, panel, competitionRoutes:competitionRoutes() };
    let path = routes.path(D.meta, page, options);
    if (fixture && path && !routes.findFixture(publishedFixtures(page), routes.parse(path,options.competitionRoutes).detail)) {
      path = routes.path(D.meta, page, { ...options, fixtureId: true });
    }
    const next = directory ? new URL('#'+current.source.id+(path?'/'+path:''), base) : new URL(path, base);
    if (next.href === location.href) return;
    history[replace ? 'replaceState' : 'pushState'](null, '', next);
  }

  async function restore(route, isCurrent = () => true) {
    const request = ++revision;
    const current = () => request === revision && isCurrent();
    opening = true;
    fixture = fixturePage = club = panel = null;
    try {
      const source = window.VTDDirectory?.officialRoute()?.source;
      if (!current() || source && VTDData.currentId() !== source.id) return false;
      const catalog = currentCatalog().filter(row => !row.is_custom);
      const matchSection = row => (!route.competition || row.competition_code === route.competition) &&
        routes.sectionMatches(row, route.section);
      let matches = catalog.filter(row => matchSection(row) && (!route.season || routes.sameSeason(row.season_label, route.season)))
        .map(row => ({ row }));
      if (route.season && !matches.length) {
        const historyCatalog = await ensureHistoryCatalog();
        if (!current()) return false;
        matches = (historyCatalog?.seasons || []).filter(season => !season.is_current && routes.sameSeason(season.season_label, route.season))
          .flatMap(season => historySeasonSections(season).filter(matchSection).map(row => ({ row, season })));
      }
      if (!route.competition && matches.length > 1) {
        const preferredCode = source?.route_default_competition || (!directory ? 'UA' : null);
        const preferred = matches.filter(match => match.row.competition_code === preferredCode);
        if (preferred.length === 1) matches = preferred;
      }
      if (matches.length !== 1) return false;
      const { row, season } = matches[0];
      for (const overlay of $$('.overlay:not(.hidden)')) if (overlay.id) close('#' + overlay.id);
      if ((source && D?.meta?.association !== source.id) || D?.meta?.section_code !== row.section_code || activeHistorySeasonId !== (season?.id ?? null)) {
        viewCatalog = season ? historySeasonSections(season) : currentCatalog();
        activeHistorySeasonId = season?.id ?? null;
        if (!await loadSection(row.section_code, null, null, current)) return false;
      }
      if (!current()) return false;
      if (route.page === 'ratings') {
        const view = Object.keys(routes.views).find(key => routes.views[key] === route.detail[0]) || 'singles';
        ratingScope = 'section';
        ratingRound = null;
        ratingView = view;
        $$('.subtab[data-rating]').forEach(button => button.classList.toggle('active', button.dataset.rating === view));
        if ($('#search')) $('#search').value = '';
        renderRatings();
      }
      switchPage(route.page);
      if (route.page === 'teams' && route.detail[0]) {
        await window.VTDClubs?.ready();
        if (!current()) return false;
        const target = (D.standings || []).find(row => routes.slug(row.team) === route.detail[0]);
        if (target) {
          club = target.team;
          panel = route.detail[1] || 'overview';
          await window.VTDClubs?.openTeam(club, panel);
          if (!current()) return false;
        } else notice('This club link could not be matched in the section.');
      }
      if (route.detail.length && ['fixtures', 'results'].includes(route.page)) {
        const target = routes.findFixture(publishedFixtures(route.page), route.detail);
        if (!target) notice('This link does not identify a unique published fixture.');
        else {
          if (canPredictFixture(target, target.round) && fixtureById(target.fixtureId)) openPrediction(target.fixtureId);
          else openMatch(target.fixtureId);
          fixture = target;
          fixturePage = route.page;
        }
      }
      return true;
    } finally {
      if (request === revision) opening = false;
    }
  }

  window.VTDRouteUI = {
    async start(deferRestore = false) {
      started = true;
      if (directory && redirectedPath) {
        const registry = await VTDData.ready().catch(() => null);
        if (registry) history.replaceState(null,'',new URL('#'+registry.legacy_route_association+'/'+redirectedPath,base));
        redirectedPath = '';
      }
      if (deferRestore) return false;
      const route = read();
      if (!route) return false;
      const restored = await restore(route).catch(() => false);
      if(restored && directory) window.VTDDirectory.refreshRoute();
      if (!restored) window.addEventListener('vtd-section-ready', () => notice('This section link could not be opened.'), { once: true });
      return restored;
    },
    restoreCurrent(isCurrent) { const route=read(); return route ? restore(route,isCurrent).catch(() => false) : false; },
    section() { fixture = fixturePage = club = panel = null; publish(location.pathname === base.pathname); },
    page() {
      if (!fixture && activePage === 'teams' && club) return publish();
      fixture = fixturePage = club = panel = null;
      publish();
    },
    club(name, view) {
      if (activePage !== 'teams') return;
      club = name;
      panel = view;
      publish();
    },
    rating() {
      if (activePage !== 'ratings') return;
      if (!routes.views[ratingView]) this.secret();
      else publish();
    },
    fixture(row, page) {
      if (!row || row.simulated || String(row.fixtureId).startsWith('custom:')) return;
      fixture = row;
      fixturePage = page;
      publish();
    },
    close(id) {
      if (fixture && id === (fixture.status === 'Scheduled' ? '#predictionOverlay' : '#resultOverlay')) {
        fixture = fixturePage = null;
        publish(true);
      }
    },
    secret() {
      if (!opening && location.pathname !== base.pathname) {
        fixture = fixturePage = club = panel = null;
        history.pushState(null, '', base);
      }
    }
  };
  if (!directory) window.addEventListener('popstate', async () => {
    const route = read();
    if (route) {
      if (!await restore(route).catch(() => false) && D) notice('This section link could not be opened.');
    } else {
      revision++;
      opening = true;
      fixture = fixturePage = club = panel = null;
      for (const overlay of $$('.overlay:not(.hidden)')) if (overlay.id) close('#' + overlay.id);
      switchPage('results');
      opening = false;
    }
  });
})();
