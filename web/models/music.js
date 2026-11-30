(function (root) {
  'use strict';
  const calibration = root.VTDMusicCalibration || (typeof require === 'function' ? require('./music-calibration') : null);
  const legacyForm = [80, 2, .2, 12];
  const calibrated = association => !association || association === 'brta';
  function pool(row) {
    const code = row.competitionCode;
    const label = String(row.sectionLabel).trim().toLowerCase();
    const family = label.includes('green') ? 'green' : label.includes('girl') ? 'girls' :
      /^(women|ladies)/.test(label) ? label.includes('rub') ? 'women-rubbers' : 'women' :
      /^men/.test(label) ? 'men' : /^(mx|mixed)/.test(label) ? 'mixed' : 'open';
    return code + '/' + family;
  }
  const groupFor = (key, discipline) => calibration?.disciplines[discipline]?.groups.find(group => group.pools.includes(key));
  function offset(key, discipline, association) {
    return calibrated(association) ? calibration?.disciplines[discipline]?.offsets[key] ?? 0 : 0;
  }
  function scope(key, discipline, association) {
    if (!calibrated(association)) return key;
    if (discipline === 'overall') {
      const singles = groupFor(key, 'singles');
      const doubles = groupFor(key, 'doubles');
      return singles?.id === doubles?.id && singles ? singles.id : key;
    }
    return groupFor(key, discipline)?.id ?? key;
  }
  function adjustment(kind, count, winRate, gameShare, association) {
    const [coefficient, shrink, wins, cap] = calibrated(association) ?
      calibration?.disciplines[kind]?.form || legacyForm : legacyForm;
    const form = coefficient * (wins * winRate + (1-wins) * gameShare - .5) * count / (count + shrink);
    return 45 * cap * Math.tanh(form / cap);
  }
  const poolLabel = key => calibration?.poolLabels[key] || key.split('/')[0];
  function workspacePools(code) {
    if (!code?.startsWith('music:')) return null;
    const root = code.slice(6);
    return new Set(Object.values(calibration.disciplines).flatMap(discipline =>
      discipline.groups.find(group => group.id === root)?.pools || []));
  }
  function matchesWorkspace(row, code) {
    const pools = workspacePools(code);
    return pools ? pools.has(pool(row)) : row.competitionCode === code;
  }
  const api = {calibration, pool, poolLabel, offset, scope, adjustment, workspacePools, matchesWorkspace};
  root.VTDMusic = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
