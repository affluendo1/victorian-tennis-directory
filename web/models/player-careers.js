(function (root) {
  'use strict';
  const order = label => {
    const m = /(autumn|winter|spring|summer)\s+(\d{4}|\d{2})(?!\d)/i.exec(label || '');
    if (!m) return 0;
    const year = Number(m[2]) + (m[2].length === 2 ? (Number(m[2]) < 70 ? 2000 : 1900) : 0);
    const part = {autumn: 1, winter: 2, spring: 3, summer: 4};
    return year * 10 + part[m[1].toLowerCase()];
  };
  const appearanceKey = row => JSON.stringify([row.seasonKey, row.sectionCode, row.player, row.team]);
  const personKey = row => row.identity ? 'linked:' + row.identity : appearanceKey(row);
  const sorted = rows => [...rows].sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent) ||
    order(b.seasonLabel) - order(a.seasonLabel) ||
    a.competitionLabel.localeCompare(b.competitionLabel, undefined, {numeric: true}) ||
    a.sectionLabel.localeCompare(b.sectionLabel, undefined, {numeric: true}));
  function applyTransferLinks(index, transfers) {
    const ids = transfers?.ids || {};
    const remapped = new Map(Object.entries(ids).map(([from,to]) => ['linked:'+from,'linked:'+to]));
    const anchors = new Map();
    for (const [id, appearances] of Object.entries(transfers?.singletons || {})) {
      for (const appearance of appearances) anchors.set(JSON.stringify(appearance), id);
    }
    const entries = index.entries.map(entry => {
      const [nameId, sectionId, team, old] = entry;
      const row = index.sections[sectionId];
      if (!row) return entry;
      if (old) return Object.hasOwn(ids,old) ? [nameId,sectionId,team,ids[old]] : entry;
      const name = index.players[nameId];
      const key = code => JSON.stringify([name,team,row.seasonLabel,code]);
      const id = anchors.get(key(row.sectionCode)) || anchors.get(key(row.sectionCode.split('-').at(-1)));
      if (!id) return entry;
      remapped.set(appearanceKey({...row,player:name,team}),'linked:'+id);
      return [nameId,sectionId,team,id];
    });
    return {...index,entries,remapped};
  }
  function build(index, search, association, resolveClub = row => row.team) {
    const people = new Map();
    const matches = new Map(), cached = new Map(), byAppearance = new Map();
    for (const [nameId, sectionId, team, identity] of index.entries) {
      if (!index.sections[sectionId] || !index.players[nameId]) continue;
      const row = {...index.sections[sectionId], player: index.players[nameId], team, identity, association};
      row.club = team ? resolveClub(row) || team : '';
      const id = personKey(row);
      if (!people.has(id)) people.set(id, new Map());
      people.get(id).set(appearanceKey(row), row);
      byAppearance.set(appearanceKey(row), id);
      const name = search.normalise(row.player);
      if (!matches.has(name)) matches.set(name, []);
      matches.get(name).push(row);
    }
    function get(id) {
      const visited = new Set();
      while (index.remapped?.has(id) && !visited.has(id)) {
        visited.add(id);
        id = index.remapped.get(id);
      }
      if (cached.has(id)) return cached.get(id);
      const rows = sorted(people.get(id)?.values() || []);
      if (!rows.length) return null;
      const seasons = [...new Set(rows.map(row => row.seasonLabel))].sort((a, b) => order(b) - order(a));
      const nameCounts = new Map();
      for (const row of rows) nameCounts.set(row.player, (nameCounts.get(row.player) || 0) + 1);
      const preferred = nameCounts.size > 1 ? [...nameCounts].sort((a,b) => b[1] - a[1])[0][0] : undefined;
      const person = {id, rows, seasons, linked: id.startsWith('linked:'), preferredName:preferred,
        names: [...new Set(rows.map(row => row.player))],
        teams: [...new Set(rows.map(row => row.team).filter(Boolean))],
        clubs: [...new Set(rows.map(row => row.club).filter(Boolean))],
        competitions: [...new Set(rows.map(row => row.competitionCode))]};
      cached.set(id, person);
      return person;
    }
    function inSection(name, meta, team, seasonKey) {
      const candidates = (matches.get(search.normalise(name)) || []).filter(row =>
        row.player === name && row.sectionCode === meta.section_code &&
        row.competitionCode === meta.competition_code &&
        (seasonKey ? row.seasonKey === seasonKey : row.isCurrent));
      const exact = candidates.filter(row => row.team === team);
      const pool = exact.length ? exact : candidates;
      return pool.length === 1 ? get(personKey(pool[0])) : null;
    }
    function find(query, fuzzyOnly = false) {
      const seen = new Set();
      return search.find(index, query, fuzzyOnly).flatMap(row => {
        const id = personKey(row);
        if (seen.has(id)) return [];
        seen.add(id);
        const person = get(id);
        return person ? [{...person, match: {...row, association}}] : [];
      });
    }
    function named(name) {
      return [...new Set((matches.get(search.normalise(name)) || []).map(personKey))].map(get);
    }
    function conflicts() {
      return [...matches.values()].flatMap(rows => {
        const ids = [...new Set(rows.map(personKey))];
        return ids.length > 1 ? [{name:rows[0].player, ids}] : [];
      }).sort((a,b) => a.name.localeCompare(b.name));
    }
    function reconcileAppearance(row) {
      const id = byAppearance.get(appearanceKey(row));
      if (id && people.get(id)?.get(appearanceKey(row))?.seasonLabel === row.seasonLabel) return get(id);
      if (!row.seasonLabel || !row.competitionCode) return null;
      const matchesInSeason = (matches.get(search.normalise(row.player)) || []).filter(item => item.seasonLabel === row.seasonLabel &&
        item.competitionCode === row.competitionCode && item.team === row.team &&
        (item.sectionCode === row.sectionCode || item.sectionCode.endsWith('-' + row.sectionCode)));
      const ids = [...new Set(matchesInSeason.map(personKey))];
      return ids.length === 1 ? get(ids[0]) : null;
    }
    return {get, inSection, find, named, conflicts, reconcileAppearance};
  }
  const model = {build, applyTransferLinks, appearanceKey, order};
  root.BRTACareers = model;
  if (typeof module !== 'undefined') module.exports = model;
})(typeof window === 'undefined' ? globalThis : window);
/* BRTA Power Ratings 9.9g */
