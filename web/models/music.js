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
  function adjustment(kind, count, winRate, gameShare, association, strength, wdtaForm) {
    const [coefficient, shrink, wins, cap, blend = 0, curve = 0, strengthWeight = 0] = calibrated(association) ?
      calibration?.disciplines[kind]?.form || legacyForm : association==='wdta'&&wdtaForm||legacyForm;
    const share = gameShare - .5;
    const raw = coefficient * (wins * (winRate - .5) + (1 - wins) * (share + curve * share ** 3)) * count / (count + shrink);
    const form = blend && strength?.matches === count ?
      (1 - blend) * raw + blend * strengthWeight * (strength.rating - 1500) / 450 : raw;
    return 45 * cap * Math.tanh(form / cap);
  }
  function sectionStrength(data, row, kind) {
    if (!calibrated(row.association) || data.meta?.is_custom) return null;
    const table = kind === 'singles' ? data.singles : data.doublesIndividuals;
    const records = table?.filter(record => record.player === row.player && (!row.team || record.team === row.team)) || [];
    const record = records.length === 1 ? records[0] : null;
    return Number.isFinite(record?.rating) ? {rating: record.rating, matches: record.matches} : null;
  }
  const poolLabel = key => calibration?.poolLabels[key] || key.split('/')[0];
  function comparisonLabel(point) {
    const key = point.comparison || point.sourcePool;
    const labels = {'UA/open':'Linked weekend competitions', 'AP/women':'Linked Saturday PM women’s draws',
      'HA/open':'Linked Wednesday and Thursday AM'};
    const singles = groupFor(point.sourcePool,'singles');
    const doubles = groupFor(point.sourcePool,'doubles');
    const linked = point.discipline === 'overall' ? singles && singles.id === doubles?.id :
      groupFor(point.sourcePool,point.discipline);
    if (linked && calibrated(point.row.association) && labels[key]) return labels[key];
    return calibrated(point.row.association) && calibration?.poolLabels[key] ||
      [point.row.competitionLabel?.split(' - ')[0], key?.endsWith('/green') ? 'Green Ball' : ''].filter(Boolean).join(' · ');
  }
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
  const api = {calibration, pool, poolLabel, comparisonLabel, offset, scope, adjustment, sectionStrength, workspacePools, matchesWorkspace};
  root.VTDMusic = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
