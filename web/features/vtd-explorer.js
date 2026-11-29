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
            const name = players ? record.match.player : record.name;
            const detail = players ? record.teams.slice(0,2).join(', ') : record.locationLabel || '—';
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
      else BRTAOverlays.openSheet('Fixture details','<p>'+esc(fixture.home+' v '+fixture.away)+'</p><p>'+esc(fixture.status||'No scorecard published')+'</p>');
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
      '<datalist id="vtdFixtureTeams">'+teams.map(team=>'<option value="'+esc(team)+'"></option>').join('')+'</datalist>'+
      '<button class="button primary" type="submit">Find</button></form><p role="status"></p><div data-vtd-matches></div>', { keepOpen:true });
    const form = sheet.querySelector('form'), output = sheet.querySelector('[data-vtd-matches]');
    const status = sheet.querySelector('[role=status]');
    let found = [];
    form.elements.first.focus();
    form.addEventListener('submit', event => {
      event.preventDefault();
      const find = value => {
        const text = value.trim().toLowerCase();
        const exact = teams.find(team => team.toLowerCase() === text);
        const options = teams.filter(team => team.toLowerCase().includes(text));
        return exact || (options.length === 1 ? options[0] : '');
      };
      const first = find(form.elements.first.value), second = find(form.elements.second.value);
      found = first && second && first !== second ? matches.filter(row =>
        row.home === first && row.away === second || row.home === second && row.away === first) : [];
      status.textContent = !first || !second || first===second ? 'Select two different teams from the suggestions.' :
        found.length ? found.length+(found.length===1?' fixture':' fixtures') : 'No meetings found in this section.';
      output.innerHTML = found.map((row,i) => {
        const card = matchCard(row).replace(/data-(?:match|predict)-id="[^"]*"/, 'data-vtd-fixture="'+i+'"');
        const round = rounds.find(group=>String(group.round)===String(row.round));
        return '<article><p class="small-note">'+esc(roundHeading(round||row)+' · '+roundDate(row.date))+'</p>'+card+'</article>';
      }).join('');
    });
    output.addEventListener('click',e => {
      const button = e.target.closest('[data-vtd-fixture]');
      if (button && D === section) showFixture(found[Number(button.dataset.vtdFixture)]);
    });
  });

  const folder = (name, children) => ({ name, children });
  const file = (name, open) => ({ name, open });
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
      const roundEntries = fixtureRounds(data).filter(row=>row.matches.size).map(round =>
        folder(roundHeading(round),()=>[...round.matches.values()].map(match=>
          file(match.home+' v '+match.away,()=>openFile(selection,data, 'fixtures', () => showFixture(match,{showFixtureDetails:false}))))));
      return [
        folder('Ratings', () => [
          folder('team-ratings',()=>teams.map(team => file(team,()=>openFile(selection,data,'ratings',()=>{
            return BRTAPlayers.teamGraph(team, mountTeamPowerGraph);
          })))),
          ...[['singles-ratings','singles'],['doubles-ratings','doublesPlayers'],['pair-ratings','pairs'],['overall-ratings','overall']].map(([name,view]) =>
            file(name,()=>openFile(selection,data,'ratings',()=>showRatingView(view)))),
        ]),
        folder('Teams',()=>teams.map(team=>file(team,()=>openFile(selection,data,'teams',()=>showTeamView(team))))),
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
    sectionSheet('teams',team);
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
    let path = [root], entries = [], request = 0, selected = -1;
    function status(message) { explorer.querySelector('[role=status]').textContent = message; }
    function select(index) {
      selected = index;
      explorer.querySelectorAll('[data-vtd-entry]').forEach((button,i) => button.setAttribute('aria-pressed',String(i === selected)));
      explorer.querySelector('[data-vtd-open]').disabled = selected < 0;
    }
    function paint() {
      const crumbs = path.map((node,i) => '<button type="button" data-vtd-path="'+i+'"'+
        (i === path.length-1 ? ' aria-current="location"' : '')+'>'+esc(node.name)+'</button>')
        .join(' <span class="vtd-explorer-separator" aria-hidden="true">›</span> ');
      const rows = entries.map((entry,i) => {
        const kind = entry.children ? 'folder' : 'file';
        return '<li><button class="vtd-explorer-row" type="button" data-vtd-entry="'+i+'" aria-pressed="false">'+
          '<span class="vtd-explorer-item-name"><i class="vtd-file-icon '+kind+'" aria-hidden="true"></i>'+esc(entry.name)+'</span>'+
          '<span class="vtd-explorer-type">'+(entry.children ? 'Folder' : 'VTD file')+'</span></button></li>';
      }).join('');
      explorer.innerHTML = '<div class="vtd-explorer-toolbar">'+
        '<button class="vtd-explorer-up" type="button" data-vtd-up aria-label="Up one folder" title="Up one folder"'+(path.length === 1 ? ' disabled' : '')+'>↑</button>'+
        '<nav class="vtd-explorer-path" aria-label="Directory path">'+crumbs+'</nav></div>'+
        '<div class="vtd-explorer-body"><aside class="vtd-explorer-sidebar"><button type="button" data-vtd-path="0">Associations</button></aside>'+
        '<div class="vtd-explorer-files"><div class="vtd-explorer-columns vtd-explorer-row" aria-hidden="true"><span>Name</span><span>Type</span></div>'+
        '<ul class="vtd-explorer-list" aria-label="Folder contents">'+rows+'</ul></div></div>'+
        '<div class="vtd-explorer-footer"><p role="status"></p><button type="button" data-vtd-open disabled>Open</button></div>';
      status(entries.length ? entries.length+(entries.length === 1 ? ' item' : ' items') : 'This folder is empty.');
      const location = explorer.querySelector('[aria-current=location]');
      explorer.querySelector('.vtd-explorer-path').scrollLeft = location.offsetLeft;
    }
    async function browse(target) {
      const id = ++request;
      status('Opening folder…');
      try {
        const children = await target.at(-1).children();
        if (!explorer.isConnected || request !== id) return;
        entries = children;
        selected = -1;
        path = target;
        paint();
        (explorer.querySelector('[data-vtd-entry]') || explorer.querySelector('[aria-current=location]')).focus({preventScroll:true});
      } catch {
        if (explorer.isConnected && request === id) status('Could not open this folder. Try again.');
      }
    }
    let openingFile = false;
    async function activate(index) {
      const entry = entries[index];
      if (!entry || openingFile) return;
      if (entry.children) return browse([...path,entry]);
      try {
        openingFile = true;
        await entry.open();
      } catch {
        status('Could not open this file. Try again.');
      } finally {
        openingFile = false;
      }
    }
    explorer.addEventListener('click',event => {
      const crumb = event.target.closest('[data-vtd-path]');
      if (crumb) return void browse(path.slice(0,Number(crumb.dataset.vtdPath)+1));
      if (event.target.closest('[data-vtd-up]')) return void browse(path.slice(0,-1));
      if (event.target.closest('[data-vtd-open]')) return void activate(selected);
      const row = event.target.closest('[data-vtd-entry]');
      if (!row) return;
      const index = Number(row.dataset.vtdEntry);
      if (event.pointerType === 'touch' || matchMedia('(max-width: 620px)').matches) return void activate(index);
      select(index);
    });
    explorer.addEventListener('dblclick',event => {
      const row = event.target.closest('[data-vtd-entry]');
      if (row) void activate(Number(row.dataset.vtdEntry));
    });
    explorer.addEventListener('keydown',event => {
      const row = event.target.closest('[data-vtd-entry]');
      if (!row) return;
      const index = Number(row.dataset.vtdEntry);
      if (event.key === 'Enter') {
        event.preventDefault();
        void activate(index);
      } else if (['ArrowUp','ArrowDown'].includes(event.key)) {
        event.preventDefault();
        const next = Math.max(0,Math.min(entries.length-1,index+(event.key === 'ArrowUp' ? -1 : 1)));
        select(next);
        explorer.querySelector('[data-vtd-entry="'+next+'"]').focus();
      }
    });
    paint();
    void browse(path);
  }
})();
