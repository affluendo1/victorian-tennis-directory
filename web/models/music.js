(function (root) {
  'use strict';
  const calibration = root.VTDMusicCalibration || (typeof require === 'function' ? require('./music-calibration') : null);
  const wdtaCalibration = root.VTDWDTAMusicCalibration || (typeof require === 'function' ? require('./wdta-music-calibration') : null);
  const legacyForm = [80, 2, .2, 12];
  const calibrated = association => !association || association === 'brta';
  const wdtaGrades = ['a', 'a reserve', 'b special', 'b', 'c special', 'c', 'd special', 'd', 'green ball'];
  const wdtaGradeSuffix = /\b(a reserve|[bcd] special|green ball|[abcd])(?: (\d+))?$/;
  const wdtaSectionSuffix = /\bsect(?:ion)? (\d+)([ab])?$/;
  function wdtaDivision(row) {
    const label = String(row.sectionLabel || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const cup = /\b(president[’']?s|challenge) cup(?: a(?: (\d+))?| finals)?$/.exec(label);
    const grade = wdtaGradeSuffix.exec(label);
    if (cup || grade) {
      const band = cup ? (cup[1] === 'challenge' && row.competitionCode !== 'AP' ? -1 : -2) : wdtaGrades.indexOf(grade[1]);
      const section = Number((cup || grade)[2] || 1);
      if (section < 1 && !cup) return null;
      return {band, section};
    }
    const section = wdtaSectionSuffix.exec(label);
    if (!section || Number(section[1]) < 1) return null;
    return {band:null, section:Number(section[1])};
  }
  function wdtaBaseline(row, kind) {
    const division = wdtaDivision(row);
    if (!division) return null;
    if (kind == null) return (wdtaBaseline(row, 'singles') + wdtaBaseline(row, 'doubles')) / 2;
    const {band, section} = division;
    const fit = wdtaCalibration?.[kind]?.[row.competitionCode];
    if (band == null) return 2100 - (fit?.numbered ?? 45) * (section - 1);
    const index = band + 2;
    const anchor = fit?.bands[index] ?? 2100 - 150 * band;
    const upper = Math.min(index, 9);
    const gap = fit ? fit.bands[upper] - fit.bands[upper + 1] : 150;
    return anchor - .85 * gap * (section - 1) / (section + 3);
  }
  function pool(row) {
    const code = row.competitionCode;
    const label = String(row.sectionLabel).trim().toLowerCase();
    if (row.association === 'wdta') {
      if (label.includes('girls') && wdtaSectionSuffix.test(label)) return code + (label.includes('triples') ? '/girls-triples' : '/girls-rubbers');
      if (code === 'WA' && wdtaGradeSuffix.test(label)) return code + '/letter-grades';
    }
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
    if (association === 'wdta' && strength?.matches === count) return strength.rating - 1500;
    const [coefficient, shrink, wins, cap, blend = 0, curve = 0, strengthWeight = 0] = calibrated(association) ?
      calibration?.disciplines[kind]?.form || legacyForm : association==='wdta'&&wdtaForm||legacyForm;
    const share = gameShare - .5;
    const raw = coefficient * (wins * (winRate - .5) + (1 - wins) * (share + curve * share ** 3)) * count / (count + shrink);
    const form = blend && strength?.matches === count ?
      (1 - blend) * raw + blend * strengthWeight * (strength.rating - 1500) / 450 : raw;
    return 45 * cap * Math.tanh(form / cap);
  }
  function sectionStrength(data, row, kind) {
    if ((!calibrated(row.association) && row.association !== 'wdta') || data.meta?.is_custom) return null;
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
    const families = {green:'Green Ball', 'girls-triples':'Girls Triples', 'girls-rubbers':'Girls Rubbers', 'letter-grades':'Letter grades'};
    return calibrated(point.row.association) && calibration?.poolLabels[key] ||
      [point.row.competitionLabel?.split(' - ')[0], families[key?.split('/')[1]]].filter(Boolean).join(' · ');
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
  const api = {calibration, pool, poolLabel, comparisonLabel, offset, scope, adjustment, sectionStrength, workspacePools, matchesWorkspace, wdtaDivision, wdtaBaseline};
  root.VTDMusic = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
