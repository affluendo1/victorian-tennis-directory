/* Small date-ordered validation of WDTA's explicit scoring and Orchestra transfer. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Engine = require('../web/models/rm4-engine');
const Rating = require('../web/models/rm4');
const Orchestra = require('../web/models/orchestra');
const Formats = require('../web/models/competition-formats');
const Export = require('../web/models/export-853');
const Custom = require('../web/models/custom-section-model');
const History = require('../web/models/rating-history');
const bundle = require('../web/models/orchestra-bundle.json');
const frozen = require('../web/models/rm4-frozen.json');

const directory = path.resolve(process.argv[2]);
const catalogue = JSON.parse(fs.readFileSync(path.join(directory,'catalog.json')));
const readGrade = row => JSON.parse(fs.readFileSync(path.join(directory,row.data_path)));
const sections = catalogue.catalog.map(readGrade);
function validateArchive(policy, {newOnly=false}={}) {
  const archive = JSON.parse(fs.readFileSync(path.join(directory,'archive','catalog.json')));
  let revised = 0, archived = 0;
  for (const season of archive.seasons) for (const grade of season.sections) {
    const data = readGrade(grade);
    assert.equal(data.meta.association,'wdta');
    assert.equal(data.meta.season_id,season.season_id);
    assert.equal(data.meta.is_archive,true);
    archived++;
    if (newOnly && data.meta.rating_rehearsal?.schema === policy.schema) continue;
    // Archive views replay their own scorecards with the published model.
    // Archived results do not enter the current-season calibration split.
    data.meta.rating_rehearsal = policy;
    if (data.results.some(round=>round.fixtures.length) || data.upcomingFixtures.some(round=>round.fixtures.length)) {
      const fitted = Orchestra.recalculate(data,'4melody.2',bundle,frozen,null);
      assert.equal(fitted.meta.ratingModel,'4melody.2');
      const copy = Export.toBackup(data).sections[0];
      assert(Custom.build(copy, {fixturesOnly:true}).length);
      const copiedIds = new Set(copy.rounds.flatMap(round=>round.fixtures.map(f=>f.sourceFixtureId)));
      for (const round of data.results) for (const fixture of round.fixtures) {
        if (fixture.rubbers.some(r=>r.status==='Completed')) {
          assert(copiedIds.has(fixture.fixtureId),'Editable copy lost archived fixture '+fixture.fixtureId);
        }
      }
    } else {
      assert(data.standings.length, `${grade.section_code} contains no ladder or fixtures`);
    }
    fs.writeFileSync(path.join(directory,grade.data_path),JSON.stringify(data)+'\n');
    revised++;
  }
  return {archived, revised};
}

if (process.argv.includes('--archive-only')) {
  const policy = sections[0]?.meta.rating_rehearsal;
  assert.equal(policy?.schema, 1, 'The current WDTA snapshot must already be calibrated.');
  console.log(JSON.stringify(validateArchive(policy, {newOnly:true})));
  return;
}

const candidates = ['Baseline','Foundation','Melody','Harmony','Orchestra'];
const Music = require('../web/models/music');
const rows = {Singles:[],Doubles:[]};

for (const data of sections) {
  assert.equal(data.meta.association,'wdta');
  assert(data.standings.length>0 && data.upcomingFixtures.length>0);
  const backup = Export.toBackup(data).sections[0];
  const completed = data.results.flatMap(group=>group.fixtures).flatMap(f=>f.rubbers).filter(m=>m.status==='Completed');
  const copied = backup.rounds.flatMap(group=>group.fixtures).flatMap(f=>f.rubbers).filter(m=>m.status==='Completed');
  assert.equal(copied.length,completed.length,data.meta.section_label);
  assert.deepEqual(copied.map(m=>m.sourceScore).sort(),completed.map(m=>m.sourceScore||m.score).sort());
  assert.equal(backup.doublesTarget,data.meta.competition_rules.doublesTarget);
  assert(Custom.build(backup,{fixturesOnly:true}).length);
  assert.equal(data.sync.source,'wdta');
  assert(data.calendarBreaks.every(entry=>entry.source.includes('/wdta/')));
  const cohort = data.greenBall?'Green Ball':data.meta.competition_code==='AA'||data.meta.competition_code==='UA'?'Junior yellow ball':'Other WDTA';
  const matches = Engine.prepare(data).filter(m=>m.date).map(m=>Orchestra.configured(data,m));
  const rounds = [...new Set(matches.map(m=>m.round))].sort((a,b)=>a-b);
  const final = rounds.at(-1), validation = rounds.at(-2);
  const prefixes = new Map();
  for (const target of matches) {
    const key=target.round+':'+target.date;
    if(!prefixes.has(key)){
      const past=matches.filter(m=>m.round<target.round&&m.date<target.date);
      const playerStats={Singles:new Map(),Doubles:new Map()};
      for(const m of past) for(const side of ['home','away']) for(const player of m[side]){
        const stats=playerStats[m.type].get(player)||{count:0,wins:0,wonGames:0,lostGames:0};
        stats.count++;stats.wins+=Number(m.winner===side);
        stats.wonGames+=side==='home'?m.hg:m.ag;stats.lostGames+=side==='home'?m.ag:m.hg;
        playerStats[m.type].set(player,stats);
      }
      prefixes.set(key,{past,memo:new Map(),playerStats});
    }
    const {past,memo,playerStats}=prefixes.get(key);
    if (new Set(past.map(m=>m.round)).size<3) continue;
    assert(target.formatRules);
    const components = Orchestra.rehearsalComponents(past,target,bundle,null,memo);
    const p = Object.fromEntries(Object.entries(components).map(([key,value])=>[key,value.p]));
    const exactBase = Rating.forecast({fits:{'RM4.2':memo.get('Baseline')}},target,frozen,'RM4.2').p;
    rows[target.type].push({p:{...p,Baseline:exactBase},y:Number(target.winner==='home'),cohort,format:Orchestra.profile(data,target),music:[target.home,target.away].map(side=>side.map(name=>playerStats[target.type].get(name))),
      split:target.round===final?'test':target.round===validation?'validation':'train',exactBase});
  }
}
const loss = (list, fn) => list.reduce((sum,row)=>{
  const p = Math.min(.999999,Math.max(.000001,fn(row)));
  return sum-(row.y?Math.log(p):Math.log1p(-p));
},0)/list.length;
const scaleP = (p, scale) => Rating.sigmoid(scale*Rating.logit(p));
const disciplines = {}, music={};
const forms=[[80,2,.2,12],...[30,55,80,105].flatMap(level=>
 [2,5,9].flatMap(shrink=>[0,.2,.4].map(wins=>[level,shrink,wins,12])))];
const musicP=(row,form,kind)=>{
  const scores=row.music.map(side=>side.reduce((sum,stats)=>{
    if(!stats?.count)return sum;
    const {count,wins,wonGames,lostGames}=stats;
    return sum+Music.adjustment(kind,count,wins/count,
      wonGames+lostGames?wonGames/(wonGames+lostGames):.5,'wdta',null,form)/side.length;
  },0));
  return Rating.sigmoid((scores[0]-scores[1])/450);
};
for (const [kind,list] of Object.entries(rows)) {
  const tune = list.filter(row=>row.split==='train'), validation = list.filter(row=>row.split==='validation');
  const test = list.filter(row=>row.split==='test');
  if(tune.length<=20||validation.length<=15||test.length<=15){
    disciplines[kind]={status:'insufficient evidence',tune:tune.length,
      validation:validation.length,holdout:test.length};
    continue;
  }
  const scales = Object.fromEntries(candidates.map(name=>[name,[1,.9,1.1,.8,1.2,.7].sort((a,b)=>
    loss(tune,row=>scaleP(row.p[name],a))+0.03*(1-a)**2-
    (loss(tune,row=>scaleP(row.p[name],b))+0.03*(1-b)**2))[0]]));
  const predict = (row,name) => scaleP(row.p[name],scales[name]);
  const mainScale=loss(validation,row=>scaleP(row.exactBase,scales.Baseline))<
    loss(validation,row=>row.exactBase)?scales.Baseline:1;
  const candidate = [...candidates].sort((a,b)=>loss(tune,row=>predict(row,a))-loss(tune,row=>predict(row,b)))[0];
  const choices = [...new Set([candidate,'Baseline','RM4.2'])];
  const predictChoice = (row,name) => name==='RM4.2'?row.exactBase:predict(row,name);
  const selection = choices.sort((a,b)=>loss(validation,row=>predictChoice(row,a))-loss(validation,row=>predictChoice(row,b)))[0];
  if(selection==='RM4.2')scales.Baseline=1;
  const baton = selection==='RM4.2'?'Baseline':selection;
  const results = Object.fromEntries([['RM4.2',loss(test,row=>row.exactBase)],['Calibrated RM4.2',loss(test,row=>scaleP(row.exactBase,mainScale))],...candidates.map(name=>[name,loss(test,row=>predict(row,name))])]);
  const routes = {};
  const localPrediction = (row,route) => scaleP(row.p[route.baton],route.scale);
  for (const format of new Set(tune.map(row=>row.format))) {
    const early=tune.filter(row=>row.format===format), later=validation.filter(row=>row.format===format);
    if(early.length<80||later.length<24)continue;
    const specialist=[...candidates].sort((a,b)=>loss(early,row=>predict(row,a))-loss(early,row=>predict(row,b)))[0];
    // Keep the global choice unless the specialist earns its own route on validation data.
    if(loss(later,row=>predict(row,specialist))+.005<loss(later,row=>predict(row,baton))){
      routes[format]={baton:specialist,scale:scales[specialist],validation:later.length};
    }
  }
  const batonPrediction=row=>routes[row.format]?localPrediction(row,routes[row.format]):predict(row,baton);
  results.Baton=loss(test,batonPrediction);
  const cohorts = Object.fromEntries([...new Set(test.map(row=>row.cohort))].map(cohort=>{
    const group=test.filter(row=>row.cohort===cohort);
    return [cohort,{matches:group.length,baseline:loss(group,row=>row.exactBase),baton:loss(group,batonPrediction)}];
  }));
  const musicTune=tune.filter(row=>row.music.flat().every(stats=>stats?.count>=2));
  const musicValid=validation.filter(row=>row.music.flat().every(stats=>stats?.count>=2));
  const musicTest=test.filter(row=>row.music.flat().every(stats=>stats?.count>=2));
  const legacy=forms[0];
  if(musicTune.length>=30&&musicValid.length>=20&&musicTest.length>=20){
    const discipline=kind.toLowerCase();
    const score=(rows,form)=>loss(rows,row=>musicP(row,form,discipline));
    const candidate=[...forms].sort((a,b)=>score(musicTune,a)-score(musicTune,b))[0];
    const proposed=score(musicValid,candidate)<score(musicValid,legacy)?candidate:legacy;
    const baseline=score(musicTest,legacy), proposedLoss=score(musicTest,proposed);
    // The final round can veto a proposed change. It never selects a different candidate.
    const accepted=proposed!==legacy&&proposedLoss<baseline;
    music[discipline]={form:accepted?proposed:legacy,holdout:musicTest.length,baseline,
      proposed:proposedLoss,accepted,calibrated:accepted?proposedLoss:baseline};
  }
  disciplines[kind] = {scales,mainScale,baton,routes,tune:tune.length,validation:validation.length,holdout:test.length,results,cohorts};
}
const policy = {schema:1,disciplines,music};
for (const data of sections) {
  data.meta.rating_rehearsal = policy;
  const samples = Engine.prepare(data).filter(m=>m.date);
  const latest = samples.map(m=>m.date).sort().at(-1);
  const last = samples.at(-1);
  if (!last) continue;
  const target = Orchestra.configured(data,{type:last.type,home:last.home,away:last.away,
    date:new Date(Date.parse(latest)+86400000).toISOString().slice(0,10),round:Math.max(...samples.map(m=>m.round))+1});
  let melody;
  for (const model of ['4foundation.2','4melody.2','4harmony.2','4.2 Orchestra']) {
    const fitted = Orchestra.recalculate(data,model,bundle,frozen,null);
    assert.equal(fitted.meta.predictionModel,model);
    if(model==='4melody.2')melody=fitted;
    if(melody&&fitted!==melody){
      assert.equal(fitted.meta.ratingModel,'4melody.2');
      for(const key of ['singles','doublesIndividuals','doubles','ratingHistory','doublesRatingHistory']){
        assert.deepEqual(fitted[key],melody[key],model+' must display Melody ratings');
      }
    }
    assert(fitted.singles.length||fitted.doublesIndividuals.length);
    for(const view of ['singles','doublesPlayers','pairs','overall']){
      const ranked=History.withMovement(fitted,view);
      assert(ranked.every(row=>Number.isFinite(row.rating)));
      assert.deepEqual(ranked.flatMap(row=>row.rank==null?[]:[row.rank]),
        Array.from({length:ranked.filter(row=>row.rank!=null).length},(_,i)=>i+1));
    }
    if(new Set(samples.map(m=>m.round)).size<3)continue;
    const forecast = Orchestra.forecast(fitted.orchestra,target,bundle,frozen,model);
    const chart = Orchestra.distribution(fitted.orchestra,target,forecast,bundle,frozen);
    assert(Number.isFinite(forecast.p));
    assert(chart.rows.every(row=>/^\d+-\d+/.test(row.score)));
    assert(Math.abs(chart.rows.reduce((sum,row)=>sum+row.probability,0)-1)<1e-8);
    const fixture = Formats.fixtureOutcome([chart.rows],['rubbers']);
    assert(Math.abs(fixture.homeWin+fixture.awayWin+fixture.draw-1)<1e-8);
  }
}
if(process.argv.includes('--write')){
  sections.forEach((data,i)=>fs.writeFileSync(path.join(directory,catalogue.catalog[i].data_path), JSON.stringify(data)+'\n'));
  validateArchive(policy, {newOnly:true});
}
console.log(JSON.stringify({grades:sections.length,...policy},null,2));
