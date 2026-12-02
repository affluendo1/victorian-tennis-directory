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

const finalsRace = require('../web/models/finals-race');
const wdtaRubberRules = {
  teamPoints: 'sets plus match points', simulationTeamBonus: 2,
  singlesSlots: 2, doublesSlots: 1, singlesBestOf: 3, doublesBestOf: 3,
};
assert.equal(finalsRace.pointsCap({ format: 'rubbers', meta: { competition_rules: wdtaRubberRules } }), 8);
assert.equal(finalsRace.pointsCap({ format: 'rubbers', meta: { competition_rules: {
  ...wdtaRubberRules, singlesSlots: 0, doublesSlots: 4,
} } }), 10);
const wdtaTie = finalsRace.tally([
  { team: 'Home', points: 10, gamesFor: 30, gamesAgainst: 20 },
  { team: 'Away', points: 12, gamesFor: 25, gamesAgainst: 20 },
], 1, [{ id: 'test', home: 'Home', away: 'Away',
  samples: [{ hp: 5, ap: 3, hg: 30, ag: 30, h: 0, a: 0, winner: 1 }],
}], 10, null, () => 0);
assert.equal(wdtaTie.teams[0].qualifies, 10, 'Use WDTA points and games percentage at the cutoff');
assert.equal(wdtaTie.teams[1].qualifies, 0);

const fs = require('node:fs'), vm = require('node:vm');
const app = fs.readFileSync(require.resolve('../web/core/app.js'),'utf8');
const layout = fs.readFileSync(require.resolve('../web/core/layout.js'),'utf8');
const context = vm.createContext({
  BRTAStandings:standings, fixtureIsBye:finalsRace.bye, usesBRTAJuniorRules:() => false,
  esc:String, teamName:String, clubTeamButton:String, roundDate:value => value,
  roundHeading:group => group.label || 'Round '+group.round, isPlayoff:r => r.stage !== 'regular',
  matchCard:fixture => '<p>'+fixture.fixtureId+'</p>', byeCard:() => '',
  $:selector => ({set innerHTML(value){ rendered[selector] = value; }})
});
const rendered = {};
vm.runInContext(app.slice(app.indexOf('function knockoutMatchHTML('),app.indexOf('function renderStandings(')),context);
vm.runInContext(app.slice(app.indexOf('function findMatch('),app.indexOf('function matchCard(')),context);
vm.runInContext(app.slice(app.indexOf('function renderResults('),app.indexOf('function rubberCode(')),context);
vm.runInContext(layout.slice(layout.indexOf('function standingsHeadHTML('),layout.indexOf('function renderStandings(')),context);

for (const association of ['brta','wdta']) {
  const draw = structuredClone(sample);
  draw.meta.association = association;
  draw.standings.push({team:'Outside', points:1});
  draw.standings[0] = {...draw.standings[0], wins:3, draws:0, losses:0, gamesFor:18, gamesAgainst:6};
  const view = () => { context.D = draw; return context.standingsView(draw); };
  const qualified = view();
  assert.equal((qualified.body.match(/finals-status finals-qualified/g) || []).length,4);
  assert.match(qualified.body,/standing-out/);

  const semifinalResults = group(5,'semi_final','1 Nov 26',[
    {...tie('sf1','A','D','Completed',[7,3]), winner:'A'},
    {...tie('sf2','C','B','Completed',[6,4]), winner:'C'}
  ]);
  const withSemis = {...structuredClone(draw),results:[...regular,semifinalResults]};
  context.D = withSemis;
  const advancing = context.standingsView(withSemis);
  assert.equal((advancing.body.match(/finals-status finals-final"/g) || []).length,2);
  assert.equal((advancing.body.match(/finals-status finals-semifinal"/g) || []).length,2);
  assert.match(advancing.knockout,/Grand final/);

  const completed = {...structuredClone(withSemis),results:[...withSemis.results, group(6,'grand_final','8 Nov 26',[
    {...tie('gf','A','C','Completed',[8,2]),winner:'A'}
  ])]};
  context.D = completed;
  const final = context.standingsView(completed);
  assert.match(final.body,/finals-champion[^]*?finals-trophy[^]*?Champion/);
  assert.match(final.body,/finals-finalist[^]*?Finalist/);
  assert.match(final.knockout,/Ladder position<\/dt><dd>#1.*Ladder points<\/dt><dd>16.*3–0–0.*18–6/);
  context.renderResults();
  assert.equal(rendered['#resultKnockoutSummary'],final.knockout);
}

const washedFinal = {
  meta:{association:'wdta'}, standings:rows, results:[
    ...regular, group(6,'grand_final','8 Nov 26',[tie('washed','A','C','Wash Out')])
  ], upcomingFixtures:[group(6,'grand_final','8 Nov 26',[tie('washed','A','C','Scheduled')])]
};
const washout = standings.prepare(washedFinal);
assert.equal(washout.results.at(-1).fixtures[0].status,'Awaiting continuation');
assert.equal(washout.upcomingFixtures[0].fixtures[0].status,'Awaiting continuation');
assert(standings.pending(washout.results.at(-1).fixtures[0]));
assert.equal(context.knockoutDraw(washout).champion,undefined);

for (const [association, total] of [['wdta', 18], ['brta', 14], ['wdta', 9]]) {
  const data = {meta:{association,regular_season_rounds:total},results:regular};
  assert.equal(finalsRace.firstRaceRound(data),total-4);
}
