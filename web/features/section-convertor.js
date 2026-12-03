const ASSETS = new URL('../../', import.meta.url);
const DISCIPLINES = ['singles', 'doubles'];
const rowKey = (source, row) => [source.id, row.competition_code, row.section_code].join(':');
const groupKey = (source, code) => source.id + ':' + code;
const disciplineLabel = key => key === 'singles' ? 'Singles' : 'Doubles';
const typeOf = row => row.green_ball || /\bgreen(?:\s+ball)?\b/i.test(row.section_label) ? 'green' : 'standard';
const format = new Intl.NumberFormat(undefined, {numberingSystem: 'latn'});
let widget, latestRequest = 0, loadPromise;

function calibrated(entry, data) {
  const grade = data.sections[entry.key];
  return grade?.season === entry.row.season_id && grade.label === entry.row.section_label ? grade : null;
}

export function compare(source, target, data, mode = 'auto') {
  const base = calibrated(source, data);
  const sameBall = target.entries.filter(entry => typeOf(entry.row) === typeOf(source.row));
  if (!sameBall.length) return {status: 'ball'};
  if (!base) return {status: 'uncalibrated'};
  const route = [source.group, target.id].sort().join('|');
  const modes = mode === 'auto' ? [...DISCIPLINES].sort((left, right) =>
    Number(data.links[right]?.[route] > 0) - Number(data.links[left]?.[route] > 0)) : [mode];
  for (const discipline of modes) {
    const anchor = base[discipline];
    if (!anchor) continue;
    const evidence = data.links[discipline]?.[route];
    if (evidence === undefined) continue;
    const candidates = sameBall.flatMap(entry => {
      const grade = calibrated(entry, data);
      const rating = grade?.[discipline];
      return rating && rating.component === anchor.component ? [{entry, rating}] : [];
    });
    if (!candidates.length) continue;
    const byLevel = candidates.sort((a, b) => b.rating.level - a.rating.level);
    const strongest = byLevel[0].rating;
    const weakest = byLevel.at(-1).rating;
    const outside = anchor.level - anchor.margin > strongest.level + strongest.margin + 0.12 ? 'above' :
      anchor.level + anchor.margin < weakest.level - weakest.margin - 0.12 ? 'below' : '';
    if (outside) {
      return {status: outside, discipline, evidence, partial: candidates.length < sameBall.length};
    }

    const nearest = [...byLevel].sort((a, b) => Math.abs(a.rating.level - anchor.level) -
      Math.abs(b.rating.level - anchor.level));
    const [first] = nearest;
    const distance = Math.abs(first.rating.level - anchor.level);
    if (distance > Math.max(0.40, anchor.margin + first.rating.margin)) {
      return {status: 'gap', discipline, evidence};
    }
    return {
      status: 'match',
      discipline,
      evidence,
      matches: nearest.filter(({rating}) =>
        Math.abs(rating.level - anchor.level) <= distance + 0.14).slice(0, 3).map(row => row.entry),
    };
  }
  return {status: 'uncalibrated'};
}

function option(value, label) {
  const item = document.createElement('option');
  item.value = value;
  item.textContent = label;
  return item;
}

function replaceOptions(select, options, placeholder) {
  select.replaceChildren(option('', placeholder), ...options);
  select.options[0].disabled = true;
}

function competitionName(row) {
  const name = row.competition_label || row.competition_code;
  return name.endsWith(' - ' + row.season_label) ? name.slice(0, -row.season_label.length - 3) : name;
}

function collectCompetitions(published) {
  const groups = new Map();
  for (const {source, catalog} of published) {
    for (const row of catalog) {
      if (row.is_archive || row.is_custom) continue;
      const id = groupKey(source, row.competition_code);
      if (!groups.has(id)) groups.set(id, {id, source, name: competitionName(row), entries: []});
      groups.get(id).entries.push({key: rowKey(source, row), group: id, row});
    }
  }
  return groups;
}

async function load() {
  const registry = window.VTDData;
  const [published, response] = await Promise.all([
    registry.published(),
    fetch(new URL('data/calibration/section-convertor.json', ASSETS))
  ]);
  if (!response.ok) throw Error('Section calibration could not load.');
  const data = await response.json();
  if (data.version !== 1) throw Error('Section calibration has an unsupported version.');
  const bundles = await Promise.allSettled(published.map(async source => ({
    source, catalog: (await registry.bundle(source)).catalog
  })));
  const available = bundles.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
  if (!available.length) throw Error('Current competitions could not load.');
  return {data, published: available, failed: published.length - available.length};
}

function gradeLink(entry, target) {
  const link = document.createElement('a');
  const code = entry.row.competition_code;
  const route = BRTASiteRoutes.path(entry.row, 'results', target.source.bundled ? {} :
    {competitionRoutes: {[code]: code.toLowerCase()}});
  if (route) link.href = '#' + target.source.id + '/' + route;
  link.textContent = entry.row.section_label;
  return link;
}

function evidenceLabel(evidence) {
  return evidence > 0
    ? format.format(evidence) + ' crossover players across these competitions'
    : 'Estimated through linked competitions';
}

function resultRow(result, target) {
  const item = document.createElement('li');
  item.className = 'section-convertor-result';
  const title = document.createElement('h3');
  const outcome = document.createElement('div');
  title.textContent = (target.source.abbreviation || target.source.name) + ' · ' + target.name;
  item.append(title, outcome);
  if (result.status === 'match') {
    outcome.append(...result.matches.flatMap((entry, index) =>
      index ? [document.createTextNode(' / '), gradeLink(entry, target)] : [gradeLink(entry, target)]));
  } else if (result.status === 'above' || result.status === 'below') {
    outcome.textContent = result.status === 'above'
      ? (result.partial ? 'Above the calibrated grades' : 'Above the strongest current grade')
      : (result.partial ? 'Below the calibrated grades' : 'Below the lowest current grade');
  } else {
    outcome.textContent = {
      gap: 'No close grade in the fitted range',
      ball: 'No current grades in this ball category',
      uncalibrated: 'Too little evidence for an estimate',
    }[result.status];
  }
  if (result.discipline) {
    const basis = document.createElement('small');
    basis.textContent = disciplineLabel(result.discipline) + ' · ' + evidenceLabel(result.evidence);
    item.append(basis);
  }
  return item;
}

function mount(onClose) {
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = new URL('../styles/section-convertor.css?v=1', import.meta.url);
  document.head.append(style);
  const element = document.createElement('aside');
  element.className = 'section-convertor';
  element.setAttribute('aria-label', 'Section convertor');
  element.innerHTML = `
    <button class="button secondary section-convertor-toggle" type="button"
      aria-expanded="false" aria-controls="section-convertor-panel">Section convertor</button>
    <section id="section-convertor-panel" class="section-convertor-panel" aria-labelledby="section-convertor-title" hidden>
      <header><h2 id="section-convertor-title">Section convertor <small>Alpha</small></h2>
        <button type="button" class="close-btn" aria-label="Hide section convertor">×</button>
      </header>
      <p class="section-convertor-status" role="status">Loading current competitions…</p>
      <form hidden>
        <label>Association<select name="association"></select></label>
        <label>Competition<select name="competition"></select></label>
        <label>Section or grade<select name="section"></select></label>
        <label>Compare by<select name="mode">
          <option value="auto">Automatic</option><option value="singles">Singles</option><option value="doubles">Doubles</option>
        </select></label>
      </form>
      <ul class="section-convertor-results" aria-label="Equivalent sections"></ul>
    </section>`;
  document.body.append(element);
  const panel = element.querySelector('section');
  const toggle = element.querySelector('.section-convertor-toggle');
  const form = element.querySelector('form');
  const status = element.querySelector('[role=status]');
  const results = element.querySelector('ul');
  const inputs = form.elements;
  const setExpanded = (expanded, focus = false) => {
    panel.hidden = !expanded;
    toggle.setAttribute('aria-expanded', String(expanded));
    if (expanded && focus && !form.hidden) inputs.association.focus();
    if (!expanded && focus) toggle.focus();
  };
  toggle.addEventListener('click', () => setExpanded(panel.hidden, true));
  element.querySelector('.close-btn').addEventListener('click', onClose);
  element.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) {
      event.stopPropagation();
      setExpanded(false, true);
    }
  });
  form.addEventListener('submit', event => event.preventDefault());
  return {element, form, status, results, inputs, setExpanded};
}

function connect(view, result) {
  const {data, published, failed} = result;
  const groups = collectCompetitions(published);
  const {form, status, results, inputs} = view;
  let selected = null;
  function paint() {
    results.replaceChildren();
    if (!selected) return;
    const destinations = [...groups.values()].filter(group => group.id !== selected.group);
    results.append(...destinations.map(group => resultRow(compare(selected, group, data, inputs.mode.value), group)));
  }
  function changeSection() {
    selected = groups.get(inputs.competition.value)?.entries.find(entry => entry.key === inputs.section.value);
    paint();
  }
  function changeCompetition() {
    const group = groups.get(inputs.competition.value);
    replaceOptions(inputs.section, (group?.entries || []).map(entry =>
      option(entry.key, entry.row.section_label)), 'Choose a section');
    inputs.section.disabled = !group;
    changeSection();
  }
  function changeAssociation() {
    const choices = [...groups.values()].filter(group => group.source.id === inputs.association.value);
    replaceOptions(inputs.competition, choices.map(group => option(group.id, group.name)), 'Choose a competition');
    inputs.competition.disabled = !choices.length;
    changeCompetition();
  }
  replaceOptions(inputs.association, published.map(({source}) => option(source.id, source.name)), 'Choose an association');
  form.onchange = event => {
    switch (event.target.name) {
      case 'association': changeAssociation(); break;
      case 'competition': changeCompetition(); break;
      case 'section': changeSection(); break;
      case 'mode': paint(); break;
    }
  };
  changeAssociation();
  const renderedDate = new Intl.DateTimeFormat(undefined, {dateStyle: 'medium', timeZone: 'UTC'})
    .format(new Date(data.asOf + 'T00:00:00Z'));
  status.textContent = 'Estimated from scorecards through ' + renderedDate + '.' +
    (failed ? ' Some current competitions could not load.' : '');
  form.hidden = false;
}

export async function show() {
  const request = ++latestRequest;
  const view = widget ||= mount(hide);
  view.element.hidden = false;
  view.setExpanded(true);
  if (!view.form.hidden) {
    view.inputs.association.focus();
    return;
  }
  view.status.textContent = 'Loading current competitions…';
  try {
    const result = await (loadPromise ||= load().catch(error => { loadPromise = null; throw error; }));
    if (request !== latestRequest) return;
    connect(view, result);
    view.inputs.association.focus();
  } catch {
    if (request === latestRequest) view.status.textContent = 'Current grades or calibration could not load. Run the command again to retry.';
  }
}

export function hide() {
  latestRequest++;
  if (widget) widget.element.hidden = true;
}
