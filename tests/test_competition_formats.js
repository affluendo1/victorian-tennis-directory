'use strict';const assert=require('node:assert/strict'),F=require('../web/models/competition-formats'),I=require('../web/models/association-import'),M=require('../web/models/rm4');
for(const target of [4,6,8,9,12])for(const winBy of [1,2])for(const sets of [1,3,5]){const r={mode:'bestOf',sets,regular:{target,winBy,tiebreakAt:winBy===2?target:null}},a=F.matchOutcome(r,{gameProbability:.6,setTiebreakProbability:.65}),b=F.matchOutcome(r,{gameProbability:.4,setTiebreakProbability:.35});assert(Math.abs(a.homeWin+b.homeWin-1)<1e-10);assert(Math.abs(a.homeWin+a.awayWin+a.draw-1)<1e-10)}
const r={mode:'bestOf',sets:3,regular:{target:8,winBy:2,tiebreakAt:8}},signals={gameProbability:.57,setTiebreakProbability:.6},d=F.matchDistribution(r,signals),p=F.matchOutcome(r,signals);assert(Math.abs(d.reduce((s,x)=>s+x.probability,0)-1)<1e-10);assert(Math.abs(d.filter(x=>x.homeWin).reduce((s,x)=>s+x.probability,0)-p.homeWin)<1e-10);
const mt={mode:'bestOf',sets:3,regular:{target:6,winBy:2,tiebreakAt:6},decider:{kind:'matchTiebreak',target:10}};assert(F.validateScore([{h:6,a:0},{h:0,a:6},{h:10,a:8,mt:true}],mt));assert(!F.validateScore([{h:6,a:0},{h:0,a:6},{h:7,a:6,mt:true}],mt));assert(!F.validateScore([{h:6,a:0}],mt));assert(F.validateScore([{h:9,a:7},{h:7,a:9},{h:9,a:8}],r));
const fixed={mode:'fixedSets',sets:2,regular:{target:8,winBy:1}};assert(F.matchOutcome(fixed,{gameProbability:.5}).draw>.49);assert.equal(F.setWinProbability(.5,{target:8,winBy:2}),.5);assert.throws(()=>F.setDistribution(.5,{target:8,winBy:2}));assert.throws(()=>F.rules({...r,timed:true}));assert.throws(()=>F.matchOutcome(r,{gameProbability:.6}));
const input={discipline:'singles',home_players:['A'],away_players:['B'],score_components:[{home:9,away:7},{home:9,away:8}]},before=JSON.stringify(input),o=I.observation(input,r);assert.equal(o.hg,18);assert.equal(o.hs,2);assert.equal(JSON.stringify(input),before);assert.throws(()=>I.observation({...input,score_components:[{home:8,away:7}]},r));
const forecast=I.forecast(M,{skills:{Singles:{A:.3,B:-.3}}},{type:'Singles',home:['A'],away:['B']},r);assert(forecast.homeWin>.5);console.log('Generic scoring: 4/6/8/9/12-game sets, first-to, tiebreaks, best-of 1/3/5, fixed sets/draws, advantage probability, import guards and original-core bridge passed.');
const eightTotal={mode:'fixedSets',sets:1,regular:{target:8,winBy:1,fixedGames:true}};const total=F.matchOutcome(eightTotal,{gameProbability:.5});assert(Math.abs(total.draw-70/256)<1e-12);assert(F.validateScore([{h:4,a:4}],eightTotal));assert(!F.validateScore([{h:8,a:4}],eightTotal));console.log('Eight total games and 4–4 draws are distinct from first-to-eight sets.');
const win={homeSets:1,awaySets:0,homeGames:6,awayGames:0,probability:1},loss={homeSets:0,awaySets:1,homeGames:0,awayGames:1,probability:1};assert.equal(F.fixtureOutcome([[win],[loss]],['sets','games']).homeWin,1);assert.equal(F.fixtureOutcome([[win],[loss]],['sets']).draw,1);assert.throws(()=>F.fixtureOutcome([[{...win,probability:.5}]],['games']));console.log('Fixture deciding order, game tiebreaks, draws and normalization guards passed.');
const drawn=I.observation({discipline:'singles',home_players:['A'],away_players:['B'],score_components:[{home:4,away:4}]},eightTotal);assert.equal(drawn.draw,true);assert.equal(drawn.hg,4);const past={...drawn,date:'2026-01-01',round:1},cutoff={date:'2026-01-08',round:2};const baseline=I.fitBaseline(M,[past],cutoff);assert(Math.abs(baseline.skills.Singles.A||0)<1e-8);assert.throws(()=>I.fitBaseline(M,[{...past,date:'2026-01-09'}],cutoff));console.log('Original game-evidence baseline supports drawn imports and rejects future histories.');
const points=F.fixturePoints([win,loss],{order:['sets','games'],points:{winBonus:4,drawBonus:2,setPoint:1,rubberPoint:0,gamePoint:0}});assert.equal(points.homePoints,5);assert.equal(points.awayPoints,1);assert.throws(()=>F.fixturePoints([win],{order:['sets'],points:{winBonus:4}}));console.log('Explicit additive fixture points and missing-rule refusal passed.');
assert.throws(()=>F.rules({...r,decider:{kind:'timed',target:6,winBy:2}}));assert.throws(()=>F.rules({...mt,decider:{kind:'matchTiebreak',target:10,timed:true}}));
assert.throws(()=>I.fitBaseline(M,[{...past,hg:99}],cutoff));assert.throws(()=>I.forecast(M,{skills:{}},{type:'Singles',home:['A'],away:['B'],winner:'home'},r));
/* BRTA Power Ratings 9.9g */

const exact = M.distribution(0,{formatRules:mt,native:false});
assert.equal(new Set(exact.map(row=>row.score)).size,exact.length);
const scoreMass = new Map(exact.map(row=>[row.score,row.probability]));
assert(scoreMass.has('6-1 1-6 [TB W]')&&scoreMass.has('1-6 6-1 [TB W]'));
assert(Math.abs(scoreMass.get('6-1 1-6 [TB W]')-scoreMass.get('1-6 6-1 [TB W]'))<1e-12);
assert(Math.abs(exact.reduce((sum,row)=>sum+row.probability,0)-1)<1e-10);
const adjusted=M.scaleOutcome(.2,.3,1.4);
const drawnScores=M.distribution(0,{formatRules:eightTotal},adjusted);
assert(Math.abs(drawnScores.find(row=>row.score==='4-4').probability-.3)<1e-12);
assert(Math.abs(drawnScores.filter(row=>row.homeWin).reduce((sum,row)=>sum+row.probability,0)-adjusted.homeWin)<1e-12);
console.log('Exact scoreline order and calibrated fixed-game draws passed.');

const wdtaTiebreakFormat = {
  mode: 'bestOf', sets: 3, regular: { target: 6, winBy: 2, tiebreakAt: 6 },
  decider: { kind: 'matchTiebreak', target: 10 },
};
const wdtaSignals = { gameProbability: 0.5, setTiebreakProbability: 0.5, matchTiebreakProbability: 0.5 };
const wdtaRows = F.matchDistribution(wdtaTiebreakFormat, wdtaSignals, { exactScorelines: true });
const wdtaWithRecordedGames = F.matchDistribution({
  ...wdtaTiebreakFormat, decider: { ...wdtaTiebreakFormat.decider, recordedLoserGames: 6 },
}, wdtaSignals, { exactScorelines: true });
for (const [index, row] of wdtaRows.entries()) {
  const recorded = wdtaWithRecordedGames[index];
  assert.equal(recorded.probability, row.probability);
  assert.equal(recorded.homeGames - row.homeGames, row.score.endsWith('[TB W]') ? 7 : row.score.endsWith('[TB L]') ? 6 : 0);
  assert.equal(recorded.awayGames - row.awayGames, row.score.endsWith('[TB L]') ? 7 : row.score.endsWith('[TB W]') ? 6 : 0);
}
