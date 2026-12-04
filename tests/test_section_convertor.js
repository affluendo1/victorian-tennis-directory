const assert = require('node:assert/strict');

(async () => {
  const {compare} = await import('../Definitely nothing here/web/features/section-convertor.js');
  const entry = (key, group, name, season = '2026', green = false) => ({
    key, group, row: {section_label: name, season_id: season, green_ball: green},
  });
  const source = entry('source', 'brta:UA', 'Sets 6');
  const target = {id: 'wdta:UA', entries: [
    entry('strong', 'wdta:UA', 'Rubbers A'),
    entry('middle', 'wdta:UA', 'Rubbers B'),
    entry('weak', 'wdta:UA', 'Triples D'),
    entry('green', 'wdta:UA', 'Green Ball', '2026', true),
  ]};
  const grade = (name, level, discipline = 'singles') => ({
    label: name, season: '2026', [discipline]: {level, margin: 0.12, component: 1},
  });
  const data = {
    sections: {
      source: grade('Sets 6', 0.45),
      strong: grade('Rubbers A', 0.9),
      middle: grade('Rubbers B', 0.41),
      weak: grade('Triples D', -0.3),
      green: grade('Green Ball', 0.45),
    },
    links: {singles: {'brta:UA|wdta:UA': 0}, doubles: {}},
  };
  assert.equal(compare(source, target, data).matches[0].key, 'middle');
  assert.equal(compare({...source, row: {...source.row, season_id: '2027'}}, target, data).status, 'uncalibrated');
  assert.equal(compare(source, {...target, entries: [target.entries[3]]}, data).status, 'ball');
  data.sections.source.singles.level = 2;
  assert.equal(compare(source, target, data).status, 'above');
  data.sections.source.singles.level = -1.3;
  assert.equal(compare(source, target, data).status, 'below');
  data.sections.source.singles.level = 0.45;
  data.sections.source.doubles = {level: 0.85, margin: 0.12, component: 1};
  data.sections.strong.doubles = {level: 0.86, margin: 0.12, component: 1};
  data.links.doubles['brta:UA|wdta:UA'] = 8;
  assert.equal(compare(source, target, data).discipline, 'doubles');
  assert.equal(compare(source, target, data, 'singles').discipline, 'singles');
  assert.equal(compare(source, {...target, id: 'wdta:TN'}, data).status, 'uncalibrated');
  console.log('Section converter matches, bounds, discipline selection, and insufficient evidence passed.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
