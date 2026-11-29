const assert = require('node:assert/strict');
const standings = require('../web/models/standings');
const { overview } = require('../web/models/fixture-records');

const tie = (fixtureId, home, away, status, points = []) => ({
  fixtureId, home, away, status, homePoints: points[0], awayPoints: points[1]
});
const group = (round, stage, date, fixtures) => ({ round, stage, date, fixtures });
const regular = [
  group(1, 'regular', '11 Oct 26', [tie('r1', 'A', 'B', 'Completed', [6, 4])]),
  group(2, 'regular', '18 Oct 26', [tie('r2', 'C', 'D', 'Completed', [8, 2])]),
  group(3, 'regular', '25 Oct 26', [tie('r3', 'A', 'D', 'Completed', [10, 0])])
];
const semi = group(5, 'semi_final', '', [
  tie('sf1', 'A', 'D', 'Missing Result'),
  tie('sf2', 'C', 'B', 'Missing Result')
]);
const draw = [...regular, semi];
const rows = ['A', 'C', 'B', 'D'].map((team, i) => ({ team, points: [16, 8, 4, 2][i] }));
const sample = { meta: { regular_season_rounds: 3 }, standings: rows, results: [...regular, semi], upcomingFixtures: draw };

const info = standings.season(sample);
assert(info.complete);
assert.equal(overview(sample).round, 3);
assert.equal(info.lastRound, 3);
assert.equal(info.results.at(-1).date, '2026-11-01');
assert(info.results.at(-1).dateEstimated);
assert(info.fixtures.at(-1).fixtures.every(f => f.status === 'Scheduled'));
assert.equal(semi.fixtures[0].status, 'Missing Result', 'keep source records immutable');
assert.equal(info.playoff({ status: 'Scheduled' }, 'grand_final').date, '2026-11-08');

const partial = structuredClone(sample);
partial.results.at(-1).fixtures[0] = tie('sf1', 'A', 'D', 'Completed', [7, 3]);
const after = standings.prepare(partial);
assert.equal(overview(after).round, 5);
assert.deepEqual(after.upcomingFixtures.at(-1).fixtures.map(f => f.status), ['Completed', 'Missing Result']);
assert.deepEqual(standings.current(after).map(r => r.points), [16, 8, 4, 2]);
assert.deepEqual(standings.at(after, 5).map(r => r.points), [16, 8, 4, 2]);

const archive = { ...partial, meta: { ...partial.meta, is_archive: true }, upcomingFixtures: [group(3, 'regular', '25 Oct 26', [tie('unrelated-draw', 'Other Club', 'Another Club', 'Scheduled')])] };
assert(standings.season(archive).complete);
assert.equal(standings.season(archive).results.at(-1).fixtures[0].date, '2026-11-01');

const incomplete = structuredClone(sample);
incomplete.results[2].fixtures[0].status = 'Missing Result';
assert.equal(standings.season(incomplete).complete, false);
assert.equal(standings.season(incomplete).missing, 1);

const suppliedDate = structuredClone(sample);
suppliedDate.results.at(-1).date = '2 Nov 26';
assert.equal(standings.season(suppliedDate).fixtures.at(-1).date, '2 Nov 26');
assert(!standings.season(suppliedDate).fixtures.at(-1).dateEstimated);
console.log('Playoff season: stage-based dating, scheduled placeholders, partial results, archive handling and frozen ladder passed.');

const officialCalendar = {...sample, calendarEvents: [
  {label:'Semi Final · if qualified',date:'8 Nov 26'},
  {label:'Grand Final · if qualified',date:'15 Nov 26'}
]};
const official = standings.season(officialCalendar);
assert.equal(official.results.at(-1).date,'8 Nov 26');
assert(!official.results.at(-1).dateEstimated);
assert.equal(official.playoff({status:'Scheduled'},'grand_final').date,'15 Nov 26');
/* BRTA Power Ratings 9.9g */

const projectedTeams=['A','B','C','D','E','F','G','H'].map((team,i)=>({team,position:i+1,points:8-i,gamesFor:30-i,gamesAgainst:20+i}));
const projectedFinal=[{round:14,home:'A',away:'H',status:'Completed'}];
const finalDraw={meta:{regular_season_rounds:14},results:[],upcomingFixtures:[{round:14,fixtures:[{home:'A',away:'H',status:'Scheduled'}]}]};
const projectedModel=require('../web/models/standings');
assert.deepEqual([...projectedModel.projectedQualifiers(finalDraw,14,projectedFinal,projectedTeams)],['A','B','C','D']);
assert.equal(projectedModel.projectedQualifiers(finalDraw,13,projectedFinal,projectedTeams),null);
assert.equal(projectedModel.projectedQualifiers(finalDraw,14,[],projectedTeams),null);
