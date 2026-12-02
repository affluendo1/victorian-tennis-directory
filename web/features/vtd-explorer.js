(() => {
  'use strict';
  const launcher = document.getElementById('vtdExplorerOpen');
  if (!launcher) return;
  let preview;
  const label = section => [section.competition_label?.split(' - ')[0], section.season_label, section.section_label].filter(Boolean).join(' · ');
  function homeSearch(panel) {
    const input = panel.querySelector('input');
    const status = panel.querySelector('[role=status]');
    const results = panel.querySelector('[data-vtd-search-results]');
    const players = panel.dataset.vtdSearch === 'players';
    let request = 0, timer, matches = [];
    input.addEventListener('input', () => {
      clearTimeout(timer);
      const current = ++request, query = input.value.trim();
      results.replaceChildren();
      if (query.length < 2) {
        status.textContent = query ? 'Enter at least two characters.' : 'Search published associations by name.';
        return;
      }
      status.textContent = 'Searching…';
      timer = setTimeout(async () => {
        const sources = await VTDData.published().catch(() => []);
        const searches = await Promise.allSettled(sources.map(async source => {
          const rows = await (players ? BRTAPlayers.search(query,source.id) : BRTAClubs.searchDirectory(query,source.id));
          return rows.map(record => ({ source, record }));
        }));
        if (current !== request) return;
        matches = searches.flatMap(result => result.status === 'fulfilled' ? result.value : []).slice(0, 12);
        const partial = !sources.length || searches.some(result => result.status === 'rejected');
        status.textContent = matches.length ? (partial ? 'Some associations could not be searched.' : '') :
          partial ? 'Search could not load. Try again.' : 'No matches found.';
        if (!matches.length) return;
        results.innerHTML = '<div class="vtd-search-table"><table><thead><tr><th>Assoc.</th><th>Name</th><th>'+
          (players ? 'Clubs' : 'Venue')+'</th></tr></thead><tbody>' + matches.map(({source,record},i) => {
            const name = players ? record.preferredName || record.match.player : record.name;
            const detail = players ? record.clubs.slice(0,2).join(', ') : record.locationLabel || '—';
            return '<tr><td class="vtd-association-code">'+esc(source.abbreviation || source.id.toUpperCase())+'</td><td><button type="button" class="person" data-vtd-search-row="'+i+'">'+esc(name)+'</button></td><td>'+esc(detail)+'</td></tr>';
          }).join('')+'</tbody></table></div>';
      }, 200);
    });
    results.addEventListener('click', event => {
      const button = event.target.closest('[data-vtd-search-row]');
      if (!button) return;
      const match = matches[Number(button.dataset.vtdSearchRow)];
      if (!match) return;
      const { record, source } = match;
      if (players && source.id === VTDData.currentId()) return BRTAPlayers.open(record);
      void VTDDirectory.openOfficial(source.id).then(opened => {
        if (!opened) return;
        return players ? BRTAPlayers.open(record) : BRTAClubs.openDirectoryClub(record);
      }).catch(() => { status.textContent = 'Could not open this result. Try again.'; });
    });
  }
  document.querySelectorAll('[data-vtd-search]').forEach(homeSearch);

  function fixtureRounds(data) {
    const rounds = new Map();
    for (const group of [...(data.upcomingFixtures || []), ...(data.results || [])]) {
      const key = String(group.round);
      const item = rounds.get(key) || { ...group, matches: new Map() };
      for (const fixture of group.fixtures || []) {
        if (fixtureIsBye(fixture)) continue;
        const id = fixture.fixtureId || JSON.stringify([fixture.home,fixture.away]);
        const previous = item.matches.get(id);
        if (previous && fixture.status === 'Scheduled' && previous.status !== 'Scheduled') continue;
        item.matches.set(id,{...fixture,round:group.round,stage:fixture.stage||group.stage,date:fixture.date||group.date});
      }
      rounds.set(key,item);
    }
    return [...rounds.values()].sort((a,b)=>Number(a.round)-Number(b.round));
  }

  function showFixture(fixture, options) {
    if (fixture.fixtureId && canPredictFixture(fixture,fixture.round) && fixtureById(fixture.fixtureId)) openPrediction(fixture.fixtureId);
    else {
      const result = findFixtureResult(fixture,fixture.round);
      if (result) openMatch(result.fixtureId,options);
      else {
        const display = BRTAFixtureRecords.orient(fixture,options?.firstTeam);
        BRTAOverlays.openSheet('Fixture details','<p>'+teamName(display.home)+' v '+teamName(display.away)+'</p><p>'+esc(display.status||'No scorecard published')+'</p>');
      }
    }
  }

  document.getElementById('fixtureFinderBtn').addEventListener('click', () => {
    if (!D) return;
    const rounds = fixtureRounds(D);
    const matches = rounds.flatMap(row => [...row.matches.values()]);
    const teams = [...new Set(matches.flatMap(row => [row.home,row.away]).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
    const section = D;
    const sheet = BRTAOverlays.openSheet('Fixture finder', '<form class="vtd-fixture-finder"><div class="vtd-versus">'+
      '<label>First team<input name="first" type="search" list="vtdFixtureTeams" required autocomplete="off"></label><strong aria-hidden="true">vs</strong>'+
      '<label>Second team<input name="second" type="search" list="vtdFixtureTeams" required autocomplete="off"></label></div>'+
      '<datalist id="vtdFixtureTeams">'+teams.map(team=>'<option value="'+esc(teamLabel(team))+'"></option>').join('')+'</datalist>'+
      '<button class="button primary" type="submit">Find</button></form><p role="status"></p><div data-vtd-matches></div>', { keepOpen:true });
    const form = sheet.querySelector('form'), output = sheet.querySelector('[data-vtd-matches]');
    const status = sheet.querySelector('[role=status]');
    let found = [], firstTeam = '';
    form.elements.first.focus();
    form.addEventListener('submit', event => {
      event.preventDefault();
      const find = value => {
        const text = value.trim().toLowerCase();
        const labels = team => [team,teamLabel(team,section.meta?.association,true)].map(label=>label.toLowerCase());
        const exact = teams.find(team => labels(team).includes(text));
        const options = teams.filter(team => labels(team).some(label=>label.includes(text)));
        return exact || (options.length === 1 ? options[0] : '');
      };
      const first = find(form.elements.first.value), second = find(form.elements.second.value);
      firstTeam = first;
      found = first && second && first !== second ? matches.filter(row =>
        row.home === first && row.away === second || row.home === second && row.away === first) : [];
      status.textContent = !first || !second || first===second ? 'Select two different teams from the suggestions.' :
        found.length ? found.length+(found.length===1?' fixture':' fixtures') : 'No meetings found in this section.';
      output.innerHTML = found.map((row,i) => {
        const card = matchCard(BRTAFixtureRecords.orient(row,first),{firstTeam:first,originalHome:row.home})
          .replace(/data-(?:match|predict)-id="[^"]*"/, 'data-vtd-fixture="'+i+'"');
        const round = rounds.find(group=>String(group.round)===String(row.round));
        return '<article><p class="small-note">'+esc(roundHeading(round||row)+' · '+roundDate(row.date))+'</p>'+card+'</article>';
      }).join('');
    });
    output.addEventListener('click',e => {
      const button = e.target.closest('[data-vtd-fixture]');
      if (button && D === section) showFixture(found[Number(button.dataset.vtdFixture)],{firstTeam,showFixtureDetails:false});
    });
  });

  const folder = (name, children) => ({ name, children });
  const file = (name, type, open) => ({ name, type, open });
  const group = (rows,key) => {
    const groups = new Map();
    for (const row of rows) {
      const id=key(row);
      if (!groups.has(id)) groups.set(id,[]);
      groups.get(id).push(row);
    }
    return groups;
  };

  async function associationFolders(source) {
    if (source.status === 'local') {
      const rows = CustomSections.catalog();
      return [...group(rows,row=>row.competition_name)].map(([name,sections]) =>
        folder(name,()=>sectionFolders(sections,null,source)));
    }
    const [data,history] = await Promise.all([VTDData.bundle(source),ensureHistoryCatalog(source.id)]);
    const current = [...group(data.catalog,row=>JSON.stringify([row.competition_code,row.season_id]))].map(([id,sections]) =>
      ({ id, is_current:true, competition_code:sections[0].competition_code, competition_label:sections[0].competition_label, season_label:sections[0].season_label, sections }));
    const seasons = [...current,...(history?.seasons||[]).filter(row=>!row.is_current)];
    const order = source.competition_order || [];
    const index = code => order.includes(code) ? order.indexOf(code) : Infinity;
    return [...group(seasons,row=>row.competition_code)].sort(([a],[b]) => (index(a)-index(b)) || a.localeCompare(b)).map(([code,rows]) =>
      folder(rows[0].competition_label?.split(' - ')[0] || code,()=>rows.map(season =>
        folder(season.season_label,()=>sectionFolders(season.is_current ? season.sections : historySeasonSections(season),
          season.is_current ? null : season,source)))));
  }

  function sectionFolders(rows, season, source) {
    return rows.map(meta => folder(meta.section_label, async () => {
      const selection = { meta, rows, season, source };
      const data = await BRTAActivity.run('Opening '+meta.section_label, async task => {
        task.stage(20,'Reading the draw and team list…');
        if (meta.is_custom) return CustomSections.payload(meta.section_code);
        return readSectionPayload(meta.data_path||'data/site/sections/'+meta.section_code+'.json',task,meta.section_label,source.id);
      });
      const teams = [...new Set((data.standings||[]).map(row=>row.team).filter(Boolean))];
      for (const row of fixtureRounds(data)) for (const match of row.matches.values()) {
        for (const name of [match.home,match.away]) if (name && !teams.includes(name)) teams.push(name);
      }
      const displayTeam = team => teamLabel(team,source.id);
      const roundEntries = fixtureRounds(data).filter(row=>row.matches.size).map(round =>
        folder(roundHeading(round),()=>[...round.matches.values()].map(match=>
          file(displayTeam(match.home)+' v '+displayTeam(match.away),'Fixture',()=>openFile(selection,data, 'fixtures', () => showFixture(match,{showFixtureDetails:false}))))));
      const ratingFiles=[['singles-ratings','singles'],['doubles-ratings','doublesPlayers'],['pair-ratings','pairs'],['overall-ratings','overall']];
      const visibleRatings=data.meta.association==='wdta'&&BRTAScores.doublesOnly(data)
        ? ratingFiles.filter(([,view])=>view==='doublesPlayers'||view==='pairs') : ratingFiles;
      return [
        folder('Ratings', () => [
          folder('team-ratings',()=>teams.map(team => file(displayTeam(team),'Rating graph',()=>openFile(selection,data,'ratings',()=>{
            return BRTAPlayers.teamGraph(team, mountTeamPowerGraph);
          })))),
          ...visibleRatings.map(([name,view]) =>
            file(name,'Rating table',()=>openFile(selection,data,'ratings',()=>showRatingView(view)))),
        ]),
        folder('Teams',()=>teams.map(team=>file(displayTeam(team),'Team record',()=>openFile(selection,data,'teams',()=>showTeamView(team))))),
        folder('Fixtures',()=>roundEntries)
      ];
    }));
  }

  async function openFile({meta,rows,season,source},data,page,open) {
    const session = preview;
    if (!session) return;
    const current = () => preview === session && location.href === session.origin.url;
    await BRTAActivity.run('Opening directory entry',async task=>{
      if (!meta.is_custom && !await VTDData.select(source.id,current)) return false;
      if (!current()) return false;
      session.changed = true;
      if ((!meta.is_custom && D?.meta?.association !== source.id) || D?.meta?.section_code !== meta.section_code ||
          D?.meta?.season_id !== meta.season_id || !!D?.meta?.is_custom !== !!meta.is_custom) {
        viewCatalog = rows;
        activeHistorySeasonId = season?.id || null;
        if (!await loadSection(meta.section_code,data,task,current)) {
          if (!current()) return false;
          throw Error('This section could not be opened.');
        }
      }
      if (!current()) return false;
      task.stage(90,'Opening the selected view…');
      switchPage(page);
      await open();
    },{priority:1});
  }

  function sectionSheet(page,title) {
    const view = document.getElementById('page-'+page);
    const marker = document.createComment('Section view');
    view.before(marker);
    const sheet = BRTAOverlays.openSheet(title,'<div class="vtd-file-content"></div>',{
      className:'vtd-file-dialog',keepOpen:true,onDismiss(){
        marker.replaceWith(view);
      }
    });
    sheet.querySelector('.vtd-file-content').append(view);
  }

  function showRatingView(view) {
    BRTAPlayers.show('section');
    ratingRound=null;
    const button = document.querySelector('#ratingTabs [data-rating="'+view+'"]');
    if (button) button.click();
    else { ratingView=view; renderRatings(); }
    sectionSheet('ratings',label(D.meta));
  }

  async function showTeamView(team) {
    await BRTAClubs.ready();
    await BRTAClubs.openTeam(team);
    sectionSheet('teams',teamLabel(team));
  }

  function mountTeamPowerGraph(sheet, roster) {
    const data = D, team = roster.team;
    const comparison = BRTASkillComparison;
    const section = document.createElement('article');
    section.className = 'vtd-team-power skill-comparison-graph skill-team-graph';
    section.innerHTML = '<h3>Round-by-round Power</h3><div class="skill-expanded-controls"></div>'+
      '<div class="career99-chart"></div><div data-skill-legend></div>';
    sheet.querySelector('.settings-sheet').append(section);
    const stages = new Map(fixtureRounds(data).map(row => [Number(row.round), BRTAStandings.stage(data,row)]));
    const plot = section.querySelector('.career99-chart');
    const controls = section.querySelector('.skill-expanded-controls');
    const legend = section.querySelector('[data-skill-legend]');
    const namesInOrder = [...roster.core,...roster.historical,...roster.emergencies].map(player => player.name);
    let discipline = data.meta?.singlesOnly ? 'singles' : 'overall', tight = false;

    function draw() {
      const view = discipline === 'doubles' ? 'doublesPlayers' : discipline;
      const rounds = BRTAHistory.rounds(data,view).map(row => Number(row.round)).filter(Number.isFinite);
      const points = rounds.flatMap(round => BRTAHistory.rowsAt(data,view,round)
        .filter(row => row.team === team && Number.isFinite(row.rating))
        .map(row => ({id:row.player,round,rating:row.rating})));
      const names = [...new Set([...namesInOrder,...points.map(point => point.id)])];
      const players = names.map(name => ({id:name,name}));
      const axisSlots = [...new Set([...stages.keys(),...rounds])].filter(Number.isFinite).sort((a,b) => a-b);
      const tickLabel = round => {
        const stage = stages.get(round) || BRTAStandings.stage(data,{round});
        return roundHeading({round,stage},true);
      };
      controls.querySelectorAll('[data-vtd-power-discipline]').forEach(button =>
        button.setAttribute('aria-pressed',String(button.dataset.vtdPowerDiscipline === discipline)));
      plot.innerHTML = points.length ? BRTACareerTimeline.chart(points,{
        position:point => point.round, tickLabel, axisSlots, description:'Power by round for '+team,
        seriesKey:point => point.id, seriesLabel:point => point.id, seriesIndex:key => names.indexOf(key), legend:false, zoom:true, tight
      }) : '<p class="skill-chart-empty">No rating snapshots for this discipline.</p>';
      legend.innerHTML = comparison.legend(players, points);
    }
    controls.innerHTML = (data.meta?.singlesOnly ? '' : BRTACareerTimeline.disciplineButtons(discipline,'data-vtd-power-discipline'))+
      '<button type="button" class="button secondary" data-vtd-power-tight aria-pressed="false">Tighter Y-axis</button>';
    controls.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.hasAttribute('data-vtd-power-tight')) {
        tight = !tight;
        button.setAttribute('aria-pressed',String(tight));
      } else discipline = button.dataset.vtdPowerDiscipline;
      draw();
    });
    draw();
  }

  launcher.addEventListener('click', () => {
    if (preview) return;
    const session = {origin:VTDDirectory.captureWorkspace(),release:VTDDirectory.suppressNavigation(),changed:false};
    preview = session;
    const sheet = BRTAOverlays.openSheet('Global Directory','<div id="vtdExplorer"></div>',{
      className:'vtd-explorer-dialog', keepOpen:true, onDismiss() {
        if (preview === session) preview = null;
        session.release();
        const current = () => !preview && location.href === session.origin.url;
        if (session.changed && current()) void VTDDirectory.restoreWorkspace(session.origin,current);
      }
    });
    mountExplorer(sheet.querySelector('#vtdExplorer'));
  });

  function mountExplorer(explorer) {
    const root = folder('Global Directory',async () => (await VTDData.ready()).associations
      .filter(source => ['published','local'].includes(source.status))
      .map(source => folder(source.abbreviation || source.name,()=>associationFolders(source))));
    const views = {details:'Details', list:'List', small:'Small icons', large:'Large icons'};
    const sorts = {original:'Folder order', name:'Name (A–Z)', reverse:'Name (Z–A)', type:'Type'};
    const preferencesKey = 'vtd-directory-view';
    let preferences;
    try { preferences = JSON.parse(localStorage.getItem(preferencesKey)); } catch {}
    let view = Object.hasOwn(views, preferences?.view) ? preferences.view : 'details';
    let sort = Object.hasOwn(sorts, preferences?.sort) ? preferences.sort : 'original';
    let showTree = preferences?.showTree ?? !matchMedia('(max-width: 620px)').matches;
    const collator = new Intl.Collator('en-AU', {numeric:true, sensitivity:'base'});
    const childrenByFolder = new WeakMap();
    const pendingFolders = new WeakMap();
    const expandedFolders = new WeakSet([root]);
    const history = [[root]];
    let historyIndex = 0, path = history[0], entries = [], visible = [], selected = null;
    let request = 0, loading = false, openingFile = false;

    const icon = kind => '<i class="vtd-file-icon '+kind+'" aria-hidden="true"></i>';
    const command = (key, glyph, title, extra = '') =>
      '<button class="vtd-explorer-command" type="button" data-vtd-'+key+' title="'+title+'" '+extra+'>'+
      '<span aria-hidden="true">'+glyph+'</span><span>'+title+'</span></button>';
    const options = items => Object.entries(items).map(([key,value])=>'<option value="'+key+'">'+value+'</option>').join('');
    explorer.innerHTML = '<div class="vtd-explorer-toolbar" aria-label="Directory toolbar">'+
      command('back','←','Back')+command('forward','→','Forward')+command('up','↑','Up')+
      command('tree','▤','Folders','aria-pressed="true" aria-controls="vtdFolderTree"')+
      '<div class="vtd-explorer-view-options"><label>View <select data-vtd-view>'+options(views)+'</select></label>'+
      '<label>Sort <select data-vtd-sort>'+options(sorts)+'</select></label></div></div>'+
      '<div class="vtd-explorer-address"><button type="button" data-vtd-address-toggle><span>Address</span><span aria-hidden="true"> ▾</span></button>'+
      '<nav class="vtd-explorer-path" aria-label="Directory path"></nav>'+
      '<input data-vtd-address hidden readonly aria-label="Folder path" spellcheck="false">'+
      '<input data-vtd-filter type="search" aria-label="Filter this folder" placeholder="Filter this folder" autocomplete="off"></div>'+
      '<div class="vtd-explorer-body"><aside class="vtd-explorer-sidebar" id="vtdFolderTree" aria-label="Folders">'+
      '<h3>Folders</h3><div data-vtd-tree-items></div></aside>'+
      '<div class="vtd-explorer-files"><div class="vtd-explorer-columns"><button type="button" data-vtd-column="name">Name</button>'+
      '<button type="button" data-vtd-column="type">Type</button></div>'+
      '<ul class="vtd-explorer-list" aria-label="Folder contents"></ul><p class="vtd-explorer-empty" hidden></p></div></div>'+
      '<div class="vtd-explorer-footer"><p role="status"></p><button class="vtd-explorer-command" type="button" data-vtd-open disabled>Open</button></div>';

    const get = key => explorer.querySelector('[data-vtd-'+key+']');
    const crumbs = explorer.querySelector('.vtd-explorer-path');
    const list = explorer.querySelector('.vtd-explorer-list');
    const empty = explorer.querySelector('.vtd-explorer-empty');
    const status = message => { explorer.querySelector('[role=status]').textContent = message; };
    const type = entry => entry.children ? 'File folder' : entry.type;
    const rowAt = index => list.querySelector('[data-vtd-entry="'+index+'"]');
    get('view').value = view;
    get('sort').value = sort;

    function remember() {
      try { localStorage.setItem(preferencesKey, JSON.stringify({view,sort,showTree})); } catch {}
    }
    function select(entry) {
      selected = entry;
      [...list.querySelectorAll('[data-vtd-entry]')].forEach((row,i) => {
        row.setAttribute('aria-pressed', String(visible[i] === selected));
        row.tabIndex = visible[i] === (selected || visible[0]) ? 0 : -1;
      });
      get('open').disabled = !selected || loading || openingFile;
      if (!loading && !openingFile) {
        const count = visible.length + (visible.length === 1 ? ' item' : ' items');
        status(count+(visible.length !== entries.length ? ' of '+entries.length : '')+(selected ? '  ·  '+selected.name : ''));
      }
    }
    function renderFiles() {
      const query = get('filter').value.trim().toLocaleLowerCase();
      visible = entries.filter(entry => entry.name.toLocaleLowerCase().includes(query));
      if (sort !== 'original') visible.sort((a,b) =>
        Number(!a.children)-Number(!b.children) ||
        (sort === 'type' ? collator.compare(type(a),type(b)) : 0) ||
        (sort === 'reverse' ? -1 : 1)*collator.compare(a.name,b.name));
      explorer.dataset.view = view;
      explorer.querySelector('.vtd-explorer-columns').hidden = view !== 'details';
      for (const button of explorer.querySelectorAll('[data-vtd-column]')) {
        const direction = button.dataset.vtdColumn === 'type' && sort === 'type' ? '▴' :
          button.dataset.vtdColumn === 'name' && sort === 'name' ? '▴' :
          button.dataset.vtdColumn === 'name' && sort === 'reverse' ? '▾' : '';
        button.setAttribute('aria-pressed',String(Boolean(direction)));
        button.textContent = (button.dataset.vtdColumn === 'type' ? 'Type' : 'Name') + (direction ? ' '+direction : '');
      }
      list.innerHTML = visible.map((entry,i) => '<li><button class="vtd-explorer-row" type="button" data-vtd-entry="'+i+'" title="'+esc(entry.name)+'">'+
        '<span class="vtd-explorer-item-name">'+icon(entry.children ? 'folder' : 'file')+'<span>'+esc(entry.name)+'</span></span>'+
        '<span class="vtd-explorer-type">'+esc(type(entry))+'</span></button></li>').join('');
      empty.textContent = query ? 'No items match this filter.' : 'This folder is empty.';
      empty.hidden = loading || visible.length > 0;
      select(visible.includes(selected) ? selected : null);
    }
    function renderTree() {
      const outlet = get('tree-items');
      const targets = [];
      function branch(target) {
        const node = target.at(-1), i = targets.push(target)-1;
        const here = node === path.at(-1);
        const children = childrenByFolder.get(node)?.filter(entry => entry.children);
        const expanded = expandedFolders.has(node);
        const toggle = children && !children.length ? '<span aria-hidden="true"></span>' :
          '<button type="button" data-vtd-tree-toggle="'+i+'" aria-expanded="'+expanded+'" aria-label="'+
          (expanded ? 'Collapse ' : 'Expand ')+esc(node.name)+'">'+(expanded ? '−' : '+')+'</button>';
        return '<li><div class="vtd-tree-row">'+toggle+
          '<button type="button" data-vtd-tree-path="'+i+'"'+(here?' aria-current="location"':'')+'>'+
          icon('folder')+esc(node.name)+'</button></div>'+
          (expanded && children?.length ? '<ul>'+children.map(child=>branch([...target,child])).join('')+'</ul>' : '')+'</li>';
      }
      outlet.innerHTML = '<ul>'+branch([root])+'</ul>';
      explorer.dataset.tree = String(showTree);
      get('tree').setAttribute('aria-pressed',String(showTree));
      return targets;
    }
    let treePaths = [];
    function readFolder(node) {
      if (childrenByFolder.has(node)) return childrenByFolder.get(node);
      if (!pendingFolders.has(node)) {
        const load = Promise.resolve().then(node.children).then(children => {
          childrenByFolder.set(node,children);
          return children;
        }).finally(() => pendingFolders.delete(node));
        pendingFolders.set(node,load);
      }
      return pendingFolders.get(node);
    }
    async function toggleBranch(node, button) {
      if (!node || loading || openingFile) return;
      const collapse = expandedFolders.has(node);
      try {
        if (!collapse) {
          button.disabled = true;
          await readFolder(node);
          if (!explorer.isConnected) return;
        }
        if (collapse) expandedFolders.delete(node);
        else expandedFolders.add(node);
        const refocus = document.activeElement === button || document.activeElement === document.body;
        treePaths = renderTree();
        const index = treePaths.findIndex(target => target.at(-1) === node);
        if (refocus && index >= 0) {
          (explorer.querySelector('[data-vtd-tree-toggle="'+index+'"]') || explorer.querySelector('[data-vtd-tree-path="'+index+'"]'))?.focus();
        }
      } catch {
        button.disabled = false;
        status('Could not open this folder. Try again.');
      }
    }
    function showAddress(show) {
      crumbs.hidden = show;
      get('address').hidden = !show;
      get('address-toggle').setAttribute('aria-expanded', String(show));
      if (show) {
        get('address').focus();
        get('address').select();
      }
    }
    function renderPath() {
      crumbs.innerHTML = path.map((node,i) => '<button type="button" data-vtd-path="'+i+'"'+
        (i === path.length-1 ? ' aria-current="location"' : '')+'>'+esc(node.name)+'</button>')
        .join('<span class="vtd-explorer-separator" aria-hidden="true">›</span>');
      crumbs.scrollLeft = crumbs.scrollWidth;
      if (!get('address').hidden) showAddress(false);
      get('address').value = path.map(node => node.name).join(' / ');
      get('back').disabled = historyIndex === 0;
      get('forward').disabled = historyIndex === history.length-1;
      get('up').disabled = path.length === 1;
      treePaths = renderTree();
      const pane = explorer.querySelector('.vtd-explorer-sidebar');
      const active = pane.querySelector('[aria-current]');
      if (active && pane.clientHeight) {
        const item = active.getBoundingClientRect(), bounds = pane.getBoundingClientRect();
        if (item.bottom > bounds.bottom || item.top < bounds.top+32) pane.scrollTop += item.top-bounds.top-42;
      }
    }
    async function browse(target, visit = null, highlight = null) {
      if (!target?.length || openingFile) return;
      const id = ++request;
      loading = true;
      select(selected);
      status('Opening folder…');
      try {
        const node = target.at(-1), children = await readFolder(node);
        if (!explorer.isConnected || request !== id) return;
        if (visit != null) historyIndex = visit;
        else if (node !== path.at(-1)) {
          history.splice(++historyIndex, history.length-historyIndex, target);
        }
        target.forEach(folder => expandedFolders.add(folder));
        path = target;
        entries = children;
        selected = highlight;
        get('filter').value = '';
        list.scrollTop = 0;
        loading = false;
        renderPath();
        renderFiles();
        (rowAt(Math.max(0,visible.indexOf(selected))) || crumbs.querySelector('[aria-current]')).focus({preventScroll:true});
      } catch {
        if (!explorer.isConnected || request !== id) return;
        loading = false;
        select(selected);
        status('Could not open this folder. Try again.');
      }
    }
    function moveHistory(delta) {
      const index = historyIndex+delta;
      return browse(history[index],index,path.at(-1));
    }
    async function activate(entry) {
      if (!entry || loading || openingFile) return;
      select(entry);
      if (entry.children) return browse([...path,entry]);
      let failed = false;
      try {
        openingFile = true;
        get('open').disabled = true;
        status('Opening '+entry.name+'…');
        await entry.open();
      } catch {
        failed = true;
      } finally {
        openingFile = false;
        if (explorer.isConnected) {
          select(selected);
          if (failed) status('Could not open this file. Try again.');
        }
      }
    }
    explorer.addEventListener('click',event => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.matches('[data-vtd-path]')) return void browse(path.slice(0,Number(button.dataset.vtdPath)+1));
      if (button.matches('[data-vtd-tree-toggle]')) return void toggleBranch(treePaths[Number(button.dataset.vtdTreeToggle)]?.at(-1),button);
      if (button.matches('[data-vtd-tree-path]')) return void browse(treePaths[Number(button.dataset.vtdTreePath)]);
      if (button.matches('[data-vtd-back]')) return void moveHistory(-1);
      if (button.matches('[data-vtd-forward]')) return void moveHistory(1);
      if (button.matches('[data-vtd-up]')) return void browse(path.slice(0,-1),null,path.at(-1));
      if (button.matches('[data-vtd-open]')) return void activate(selected);
      if (button.matches('[data-vtd-tree]')) {
        showTree = !showTree;
        treePaths = renderTree();
        remember();
      }
      if (button.matches('[data-vtd-address-toggle]')) showAddress(get('address').hidden);
      if (button.matches('[data-vtd-column]')) {
        sort = button.dataset.vtdColumn === 'type' ? 'type' : sort === 'name' ? 'reverse' : 'name';
        get('sort').value = sort;
        renderFiles();
        remember();
      }
      if (!button.matches('[data-vtd-entry]') || loading || openingFile) return;
      const entry = visible[Number(button.dataset.vtdEntry)];
      if (event.pointerType === 'touch' || event.detail === 0 || matchMedia('(max-width: 620px)').matches) return void activate(entry);
      select(entry);
    });
    list.addEventListener('dblclick',event => {
      const row = event.target.closest('[data-vtd-entry]');
      if (row) void activate(visible[Number(row.dataset.vtdEntry)]);
    });
    get('filter').addEventListener('input',renderFiles);
    explorer.addEventListener('change',event => {
      if (event.target === get('view')) view = event.target.value;
      else if (event.target === get('sort')) sort = event.target.value;
      else return;
      renderFiles();
      remember();
    });
    explorer.addEventListener('keydown',event => {
      if (event.altKey && ['ArrowLeft','ArrowRight','ArrowUp','d'].includes(event.key)) {
        event.preventDefault();
        if (event.key === 'd') showAddress(true);
        else if (event.key === 'ArrowUp') void browse(path.slice(0,-1),null,path.at(-1));
        else void moveHistory(event.key === 'ArrowLeft' ? -1 : 1);
        return;
      }
      if (event.key === '/' && !event.target.closest('input, select')) {
        event.preventDefault();
        get('filter').focus();
        return;
      }
      const row = event.target.closest('[data-vtd-entry]');
      if (!row || !['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      const index = Number(row.dataset.vtdEntry);
      const columns = view === 'small' || view === 'large' ? getComputedStyle(list).gridTemplateColumns.split(' ').length : 1;
      const step = {ArrowUp:-columns, ArrowDown:columns, ArrowLeft:-1, ArrowRight:1};
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? visible.length-1 :
        Math.max(0,Math.min(visible.length-1,index+step[event.key]));
      event.preventDefault();
      select(visible[next]);
      rowAt(next)?.focus();
    });

    renderPath();
    renderFiles();
    void browse(path);
  }
})();
