(function () {
  'use strict';
  const home = document.getElementById('vtdHome');
  const workspace = document.getElementById('vtdWorkspace');
  const overview = document.getElementById('vtdAssociationAbout');
  const header = document.querySelector('.site-header');
  const directory = window.VTDData;
  const associations = new Map();
  const visits = new Map();
  let legacyRouteAssociation, overviewOrigin, shownOverview;
  const editor = document.getElementById('vtdCustomEditor');
  let renderedRoute, revision = 0;
  let previewDepth = 0, customOrigin;
  const customButton = document.getElementById('customCompetitionsBtn');
  const isEditor = () => location.hash === '#custom/editor';
  const isCustom = () => /^#custom(?:\/|$)/.test(location.hash);


  function loadAward() {
    const sheet = VTDOverlays.openSheet('BRTA awards', '', {className:'vtd-award-dialog'});
    sheet.querySelector('.settings-sheet').append(document.getElementById('brtaAwardsContent').content.cloneNode(true));
    const target = sheet.querySelector('#brtaAwardData');
    fetch('data/brta/price-award.json').then(response => {
      if (!response.ok) throw new Error('Award unavailable');
      return response.json();
    }).then(data => {
      const blurb = document.createElement('p');
      blurb.className = 'small-note vtd-award-snapshot';
      blurb.textContent = [data.season, data.ladders_loaded && 'TROLS ladders loaded ' + data.ladders_loaded].filter(Boolean).join(' · ');
      const table = document.createElement('table');
      table.setAttribute('aria-label', 'Colin and Lyn Price Award standings');
      const heading = table.createTHead().insertRow();
      for (const title of ['Place', 'Club', 'Teams', 'Points']) {
        const th = document.createElement('th');
        th.scope = 'col';
        th.textContent = title;
        heading.append(th);
      }
      const body = table.createTBody();
      const rows = data.rows.map(row => {
        const tr = body.insertRow();
        for (const key of ['place', 'club', 'teams', 'points']) tr.insertCell().textContent = row[key];
        if (row.place === '1') tr.classList.add('vtd-award-first');
        return tr;
      });
      const wrap = document.createElement('div');
      wrap.className = 'table-wrap';
      wrap.append(table);
      const label = document.createElement('label');
      label.className = 'vtd-award-search';
      label.textContent = 'Find a club ';
      const input = document.createElement('input');
      input.type = 'search';
      label.append(input);
      const empty = document.createElement('p');
      empty.textContent = 'No matching clubs in this award table.';
      empty.hidden = true;
      input.addEventListener('input', () => {
        const query = input.value.trim().toLowerCase();
        rows.forEach((tr, i) => { tr.hidden = !data.rows[i].club.toLowerCase().includes(query); });
        empty.hidden = rows.some(tr => !tr.hidden);
      });
      target.replaceChildren(blurb, label, wrap, empty);
    }).catch(() => {
      target.textContent = 'The award snapshot is unavailable. Open the official TROLS standings below.';
    });
  }

  function officialRoute(hash = location.hash) {
    const [id, ...segments] = hash.slice(1).split('/');
    const source = associations.get(id);
    const path = segments.join('/');
    if (source?.status === 'published') return {source, path};
    if (hasPreviewOverview(source) && (!path || path === 'about')) return {source, path:'about'};
    return null;
  }

  function hasPreviewOverview(source) {
    return source?.status === 'staging' && source.preview_overview === true;
  }

  function associationHref(source) {
    return visits.get(source.id) || '#'+source.id;
  }

  function renderMusicGroups(host) {
    const calibration = window.VTDMusic?.calibration;
    if (!host || !calibration) return;
    const label = pool => esc(window.VTDMusic.poolLabel(pool));
    host.insertAdjacentHTML('beforeend',
      '<div class="vtd-details brta-music-details"><p>4.2 Music compares pools linked by players with usable match records in both draws. Group membership is approximate and depends on the discipline.</p>'+
      Object.entries(calibration.disciplines).map(([discipline, data]) =>
        '<h3>'+esc(discipline.charAt(0).toUpperCase()+discipline.slice(1))+'</h3><ul>'+
        data.groups.map(group => '<li>'+group.pools.map(label).join(' / ')+'</li>').join('')+
        '</ul><div class="table-wrap"><table><thead><tr><th scope="col">Direct comparison</th>'+
        '<th scope="col">Shared players</th><th scope="col">Typical rating gap after alignment</th></tr></thead><tbody>'+
        data.edges.map(edge => '<tr><td>'+edge.pools.map(label).join(' ↔ ')+'</td><td>'+edge.shared+
          '</td><td>'+edge.error+' points</td></tr>').join('')+'</tbody></table></div>'
      ).join('')+'<p>Draws without a validated connection keep their own scale. Overall pools share a scale only where both singles and doubles support the connection.</p></div>');
  }

  function renderOverview(source) {
    if (shownOverview !== source.id) {
      shownOverview = source.id;
      const body = overview.querySelector('[data-vtd-overview-body]');
      const template = source.overview_template && document.getElementById(source.overview_template);
      body.replaceChildren(...(template ? [template.content.cloneNode(true)] : []));
      if(source.id==='wdta')directory.bundle(source).then(bundle=>{
        for (const link of body.querySelectorAll('[data-wdta-competition]')) {
          if (!bundle.catalog.some(row=>row.competition_code===link.dataset.wdtaCompetition)) {
            link.href = 'https://www.trols.org.au/wdta/results.php';
            link.removeAttribute('data-vtd-competition');
            link.insertAdjacentHTML('beforeend','<small>Official results</small>');
          }
        }
      }).catch(()=>{});
      if (associations.get('wdta')?.status!=='published')body.querySelector('[href="#wdta/about"]')?.closest('li')?.remove();
      renderMusicGroups(body.querySelector('[data-brta-music]'));
      if (source.logo_note) {
        const note = document.createElement('p');
        note.className = 'notice';
        note.textContent = source.logo_note;
        body.prepend(note);
      }
      overview.querySelector('img').src = source.release_logo || source.logo;
    }
    const description = overview.querySelector('[data-vtd-overview-description]');
    description.textContent = source.description || '';
    description.hidden = !source.description;
    const back = overview.querySelector('[data-vtd-return]');
    const preview = hasPreviewOverview(source);
    back.textContent = preview ? 'Back to VTD Home' :
      (overviewOrigin === source.id ? 'Back to Stats' : 'View Statistics');
    back.href = preview ? './' : associationHref(source);
    overview.querySelector('h1').textContent = source.name;
  }

  function render(focus = false) {
    const custom = isCustom();
    const official = officialRoute();
    const source = official?.source;
    const about = official?.path === 'about';
    const route = isEditor() ? 'editor' : custom ? 'custom' : about ? 'about' : official ? 'official' : 'home';
    const abbreviation = source?.abbreviation || source?.id.toUpperCase();
    customButton.textContent = custom ? 'Back' : 'Custom Competitions';
    customButton.setAttribute('aria-label',custom ? 'Back to previous page' : 'Custom Competitions');
    document.title = ({home:'VTD Home',about:abbreviation+' Overview',editor:'Custom Competitions Editor',
      custom:'Custom Competitions',official:abbreviation+' Results & Standings'})[route]+' | Victorian Tennis Directory';
    home.hidden = route !== 'home';
    overview.hidden = !about;
    editor.hidden = !isEditor();
    workspace.hidden = !['custom','official'].includes(route);
    document.body.dataset.vtdRoute = route;
    document.body.classList.toggle('vtd-home-active', route === 'home');
    document.body.classList.toggle('vtd-vtd-about-active', about);
    const label = document.getElementById('vtdAssociationLabel');
    label.hidden = custom;
    if (source) {
      label.href = '#'+source.id+'/about';
      label.setAttribute('aria-label','Open '+source.name+' overview');
      label.querySelector('img').src = source.release_logo || source.logo;
      label.querySelector('strong').firstChild.nodeValue = abbreviation+' ';
      label.querySelector('strong span').textContent = '('+source.name+')';
    }
    const term = source?.section_term || (custom ? 'Section' : 'Division');
    document.getElementById('vtdSectionTerm').textContent = term;
    document.getElementById('sectionOptions').setAttribute('aria-label', term);
    document.querySelector('.section-picker').setAttribute('aria-label', 'Competition and '+term.toLowerCase());
    document.getElementById('exportSectionBtn').textContent = 'Export '+term.toLowerCase();
    const defaultButton = document.getElementById('navigationDefault');
    if(defaultButton)defaultButton.textContent = 'Default '+term;
    document.getElementById('customHeaderEditorBtn').hidden = route !== 'custom';
    document.getElementById('customEditorBtn').hidden = !custom;
    document.getElementById('customEditorBtn').classList.remove('hidden');
    if (route === 'official') visits.set(source.id, location.hash);
    if (about) renderOverview(source);
    if (route === 'editor' && renderedRoute !== 'editor' && !document.querySelector('.overlay:not(.hidden)')) document.body.classList.remove('modal-open');
    if (focus) document.querySelector({
      home:'#vtdTitle', about:'#vtdAboutTitle', official:'#vtdAssociationLabel', custom:'#customEditorBtn',
      editor:'#vtdCustomEditor'
    }[route]).focus({preventScroll:true});
    const enteredHome = route === 'home' && renderedRoute !== route;
    renderedRoute = route;
    if (enteredHome && !window.VTDTutorial?.active()) {
      void VTDActivity.run('VTD Home', task => new Promise(resolve => {
        setTimeout(() => task.stage(65,'Opening the directory…'), 400);
        setTimeout(resolve, 830);
      }), {key:'vtd-home',message:'Opening the directory…',delay:0});
    }
  }

  function renderTiles() {
    const grid = document.querySelector('.vtd-association-grid');
    const custom = grid.querySelector('[data-vtd-custom]');
    const fragment = document.createDocumentFragment();
    const visible = source => source.status === 'published' || hasPreviewOverview(source);
    const tiles = [...associations.values()].sort((a,b)=>Number(visible(b))-Number(visible(a)) ||
      directory.compareAssociations(a,b));
    for (const source of tiles) {
      if (!['published','staging'].includes(source.status)) continue;
      const preview = hasPreviewOverview(source);
      if (source.status !== 'published' && !preview) {
        const empty = document.createElement('div');
        empty.className = 'vtd-association-placeholder';
        empty.setAttribute('aria-hidden','true');
        fragment.append(empty);
        continue;
      }
      const link = document.createElement('a');
      link.className = 'vtd-association-card vtd-association-tile';
      link.href = '#'+source.id+(preview ? '/about' : '');
      link.dataset.vtdAssociation = source.id;
      link.setAttribute('aria-label','Open '+source.name+(preview ? ' preview' : ' statistics'));
      const logo = new Image(108,108);
      logo.src = source.release_logo || source.logo;
      logo.alt = '';
      const name = document.createElement('strong');
      name.textContent = source.abbreviation || source.id.toUpperCase();
      link.append(logo,name);
      fragment.append(link);
    }
    grid.replaceChildren(fragment,custom);
  }

  const ready = directory.ready().then(registry => {
    legacyRouteAssociation = registry.legacy_route_association;
    registry.associations.forEach(source => associations.set(source.id,source));
    renderTiles();
    render();
  }).catch(() => {
    render();
  });

  function go(href, focus = true) {
    const next = new URL(href, document.baseURI);
    if (next.href !== location.href) history.pushState(null, '', next);
    render(focus);
    window.scrollTo(0, 0);
  }

  async function startCustom(code, showResults = true) {
    const request = ++revision;
    activeHistorySeasonId = null;
    viewCatalog = window.CustomSections.catalog();
    setupSelectors();
    const empty = document.getElementById('vtdCustomEmpty');
    empty.hidden = !!viewCatalog.length;
    document.body.classList.toggle('vtd-custom-empty', !viewCatalog.length);
    if (!viewCatalog.length) {
      document.getElementById('sectionSubtitle').textContent = 'Custom Competitions';
      return;
    }
    const previousPage = activePage;
    const selected = viewCatalog.find(row => row.section_code === code) || viewCatalog.find(row => row.section_code === choiceValue('sectionSelect')) || viewCatalog[0];
    if (!await loadSection(selected.section_code, null, null, () => request === revision && isCustom())) return;
    if (showResults && !isEditor() && activePage === previousPage) switchPage('results');
  }

  function captureWorkspace() {
    return {
      url:location.href, scroll:window.scrollY, page:activePage,
      catalog:viewCatalog, season:activeHistorySeasonId, data:D,
      ratingView, ratingRound, ratingScope, search:$('#search').value, team:$('#teamFilter').value,
      resultRound, sourceId:directory.currentId(), focus:document.activeElement
    };
  }

  function rememberCustomOrigin() {
    if (isCustom()) return;
    const official = officialRoute();
    if (official && !workspace.hidden) visits.set(official.source.id,location.hash);
    customOrigin = captureWorkspace();
  }

  function openCustom(code) {
    rememberCustomOrigin();
    go('#custom');
    return startCustom(code);
  }

  async function leaveCustom() {
    const origin = customOrigin;
    customOrigin = null;
    const request = ++revision;
    if (!origin) {
      go('./');
      return;
    }
    go(origin.url, false);
    await restoreWorkspace(origin, () => request === revision && !isCustom(), true);
    if (request !== revision) return;
    window.scrollTo(0,origin.scroll);
    origin.focus?.focus({preventScroll:true});
  }

  async function restoreWorkspace(origin, isCurrent, restoreRoute = false) {
    const release = suppressNavigation();
    try {
      if (origin.sourceId && origin.sourceId !== directory.currentId() &&
          !await directory.select(origin.sourceId,isCurrent)) return;
      if (!isCurrent()) return;
      if (!origin.data || !origin.catalog.length) {
        if (D) {
          D = committedCatalog = null;
          activeHistorySeasonId = committedHistorySeason = null;
          viewCatalog = directory.data().catalog;
          setupSelectors();
        }
        return;
      }
      viewCatalog = origin.catalog;
      activeHistorySeasonId = origin.season;
      if (D !== origin.data && !await loadSection(origin.data.meta.section_code, origin.data, null, isCurrent)) return;
      if (restoreRoute && officialRoute()?.path && officialRoute().path !== 'about') await window.VTDRouteUI?.restoreCurrent(isCurrent);
      if (!isCurrent()) return;
      ratingView = origin.ratingView;
      ratingRound = origin.ratingRound;
      ratingScope = origin.ratingScope;
      resultRound = origin.resultRound;
      $('#search').value = origin.search;
      $('#teamFilter').value = origin.team;
      document.querySelectorAll('#ratingTabs [data-rating]').forEach(button =>
        button.classList.toggle('active',button.dataset.rating === ratingView));
      renderRatings();
      renderResults();
      switchPage(origin.page);
    } finally {
      release();
    }
  }

  function suppressNavigation() {
    previewDepth++;
    return () => { previewDepth = Math.max(0, previewDepth - 1); };
  }

  async function showOfficial(id = officialRoute()?.source.id || directory.currentId() || legacyRouteAssociation, href) {
    const request = ++revision;
    await ready;
    const current = () => request === revision;
    const profile = associations.get(id);
    if (hasPreviewOverview(profile)) {
      if (current()) go('#'+profile.id+'/about');
      return false;
    }
    const source = await directory.select(id || legacyRouteAssociation,current).catch(() => null);
    if (request !== revision) return false;
    if (!source) {
      if (officialRoute() && directory.currentId() !== id) go('./');
      VTDOverlays.openSheet('Statistics unavailable','<p>Could not load this association. Try again.</p>');
      return false;
    }
    const route = href || associationHref(source);
    const bare = route === '#'+source.id;
    go(route);
    if (!bare && await window.VTDRouteUI?.restoreCurrent(current)) return current();
    if (!current()) return false;
    if (source.choose_section_on_open && !layoutDefaultCode()) {
      viewCatalog = directory.data().catalog;
      chooseCurrentSection();
      switchPage('results');
      return true;
    }
    if (!D || D.meta?.is_custom || D.meta?.association !== source.id || !viewCatalog.length || viewCatalog.every(row => row.is_custom)) {
      activeHistorySeasonId = null;
      viewCatalog = directory.data().catalog;
      setupSelectors();
      const release = suppressNavigation();
      try {
        switchPage('results');
        const code = choiceValue('sectionSelect');
        if (!code || !await loadSection(code, null, null, current)) {
          if (current()) {
            go('./');
            VTDOverlays.openSheet('Statistics unavailable','<p>Could not open the selected section. Try again.</p>');
          }
          return false;
        }
      } finally {
        release();
      }
    }
    return true;
  }

  function measureHeader() {
    document.documentElement.style.setProperty('--vtd-header-height', header.offsetHeight + 'px');
  }
  if ('ResizeObserver' in window) new ResizeObserver(measureHeader).observe(header);
  measureHeader();

  document.addEventListener('click', async event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
    if (event.target.closest('#brtaAwardsOpen')) return loadAward();
    if (event.target.closest('#vtdTutorials')) return window.VTDTutorial.open();
    if (event.target.closest('[data-vtd-editor]')) {
      const code = D?.meta?.is_custom && !document.body.classList.contains('vtd-custom-empty') ? D.meta.section_code : null;
      return code ? CustomSections.openSection(code) : CustomSections.open();
    }
    const link = event.target.closest('a:is(#vtdHomeLink,.vtd-brand-title,[data-vtd-about],[data-vtd-association],[data-vtd-return],[data-vtd-page],[data-vtd-competition]),[data-vtd-custom]');
    if (!link) return;
    event.preventDefault();
    if (isEditor() && !CustomSections.canLeave()) return;
    if (link === customButton && isCustom()) return leaveCustom();
    if (link.hasAttribute('data-vtd-custom')) return openCustom();
    if (link.matches('#vtdHomeLink,.vtd-brand-title')) {
      const from = officialRoute();
      if (from && !workspace.hidden) visits.set(from.source.id,location.hash);
      revision++;
      return go('./');
    }
    await ready;
    const target = officialRoute(new URL(link.href,document.baseURI).hash);
    if (link.hasAttribute('data-vtd-return') && hasPreviewOverview(officialRoute()?.source)) {
      revision++;
      return go('./');
    }
    if (link.hasAttribute('data-vtd-about')) {
      if (!target) return;
      revision++;
      overviewOrigin = !workspace.hidden && !isCustom() ? target.source.id : null;
      if (overviewOrigin) visits.set(overviewOrigin,location.hash);
      return go('#'+target.source.id+'/about');
    }
    const id = target?.source.id || officialRoute()?.source.id;
    if (!await showOfficial(id,link.hasAttribute('data-vtd-association') ? '#'+id : undefined)) return;
    if (link.dataset.vtdPage) switchPage(link.dataset.vtdPage);
    if (link.dataset.vtdCompetition) {
      activeHistorySeasonId = null;
      viewCatalog = directory.data().catalog;
      const current = D?.meta?.competition_code === link.dataset.vtdCompetition && !D.meta.is_archive ? D.meta.section_code : null;
      if (directory.currentProfile()?.choose_section_on_open && !current) {
        chooseCurrentSection(link.dataset.vtdCompetition);
        return;
      }
      const code = fillSections(link.dataset.vtdCompetition, current);
      if (code && await loadSection(code) && !workspace.hidden) switchPage('results');
    }
  });
  let popURL;
  function changedRoute(event) {
    if (event.type === 'hashchange' && event.newURL !== location.href) return;
    if (event.type === 'hashchange' && popURL === event.newURL) {
      popURL = null;
      return;
    }
    popURL = event.type === 'popstate' ? location.href : null;
    revision++;
    VTDOverlays.dismissSheets();
    for (const overlay of document.querySelectorAll('.overlay:not(.hidden)[id]')) {
      if (overlay.id !== 'modeSwitchOverlay') close('#'+overlay.id,{route:false});
    }
    render();
    if (isEditor()) CustomSections.open();
    else if (isCustom()) void startCustom();
    else {
      const route = officialRoute();
      if (route && route.path !== 'about') void showOfficial(route.source.id,location.hash);
    }
  }
  window.addEventListener('popstate', changedRoute);
  window.addEventListener('hashchange', changedRoute);
  window.VTDDirectory = Object.freeze({
    ready, officialRoute, refreshRoute:render,
    showAssociation() {
      if (workspace.hidden && !previewDepth && !isEditor()) {
        const source = associations.get(directory.currentId() || legacyRouteAssociation);
        if (!source) return;
        history.replaceState(null, '', associationHref(source));
        render();
      }
    },
    showEditor() {
      rememberCustomOrigin();
      go('#custom/editor', false);
      return editor;
    },
    goHome: () => { revision++; go('./'); },
    suppressNavigation, captureWorkspace, restoreWorkspace,
    isPreviewing: () => previewDepth > 0,
    openCustom, openOfficial:showOfficial, isCustom, isEditor, startCustom,
    refreshCustom() {
      if (D?.meta?.is_custom && !CustomSections.catalog().some(row => row.section_code === D.meta.section_code)) {
        document.getElementById('exportSectionBtn').disabled = true;
        localStorage.removeItem('vtd-custom-section');
        customOrigin = null;
        const id = directory.currentId() || legacyRouteAssociation;
        void showOfficial(id, '#'+id);
        return;
      }
      if (!isEditor()) void startCustom(undefined, false);
    }
  });
  if (!location.hash || isCustom()) render();
  if (isEditor()) CustomSections.open();
})();
