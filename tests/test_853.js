const assert=require('node:assert/strict');
const Model=require('../web/models/custom-section-model.js');
const Tools=require('../web/models/custom-section-tools.js');
const Exports=require('../web/models/export-853.js');
const {sample}=require('./test_custom_sections.js');
const clone=x=>JSON.parse(JSON.stringify(x));
const src=sample();
const exported=Exports.toBackup(Model.build(src),'2026-11-08T06:00:00.000Z');
assert.equal(exported.format,'vtd-custom-sections');
assert.equal(exported.version,1);
assert.equal(exported.sections.length,1);
const imported=exported.sections[0];
Model.validate(imported);
assert(imported.id.startsWith('local-'));
assert.equal(imported.ratingModel,'RM4.2');
assert.equal(imported.rounds.length,src.rounds.length);
assert.equal(imported.teams.length,2);
const emptyBye=Model.build(src);
emptyBye.upcomingFixtures[0].fixtures.push({home:'Byes',away:'Bye',status:'Bye'});
assert.equal(Exports.toBackup(emptyBye).sections[0].rounds[0].fixtures.length,imported.rounds[0].fixtures.length);
assert(Exports.csv(Model.build(src)).includes('record_type'));
assert(!Exports.csv(Model.build(src)).includes('match_id'));
assert(Exports.csv(Model.build(src),true).includes('"match_id","fixture_id"'));
const testRows=Exports.rows(Model.build(src),true);
const fixtureRow=testRows.find(row=>row[0]==='Fixture'),rubberRow=testRows.find(row=>row[0]==='Rubber');
assert.equal(fixtureRow.at(-2),'','A fixture ID is not a match ID.');
assert.equal(rubberRow.at(-2),'','Absent source match IDs must not be fabricated.');
assert.equal(fixtureRow.at(-1),rubberRow.at(-1),'Both rows share the real fixture ID.');

assert(Exports.markdown(Model.build(src)).includes('Round 1'));

const s=clone(src);
s.ratingModel='RM4.2';
s.singlesSlots=4;s.doublesSlots=2;
s.players.push({id:'p6',name:'Chris',teamId:'a',order:3},{id:'p7',name:'David',teamId:'a',order:4},
 {id:'p8',name:'Eve',teamId:'b',order:3},{id:'p9',name:'Frank',teamId:'b',order:4});
s.rounds=[{id:'round-1',number:1,date:'2026-10-18',fixtures:[{id:'f-1',status:'Scheduled',homeTeamId:'a',awayTeamId:'b',
 homeLineup:['p1','p2','p6'],awayLineup:['p3','p4','p8','p9'],rubbers:[],autoStatus:true}]}];
const f=s.rounds[0].fixtures[0];
f.rubbers=Tools.generate(s,f);
assert.equal(f.rubbers.length,6);
const singlesForfeit=f.rubbers.find(r=>r.type==='Singles'&&r.position===4);
const doublesForfeit=f.rubbers.find(r=>r.type==='Doubles'&&r.position===2);
assert.equal(singlesForfeit.home[0],Model.NO_PLAYER);
assert.equal(singlesForfeit.away[0],'p9');
assert.equal(singlesForfeit.status,'Forfeit');
assert.equal(doublesForfeit.status,'Forfeit');
const absent=clone(s),absentFixture=absent.rounds[0].fixtures[0];
absentFixture.homeLineup=[];absentFixture.rubbers=Tools.generate(absent,absentFixture);
assert.deepEqual(absentFixture.rubbers.find(m=>m.type==='Doubles').home,[Model.NO_PLAYER,Model.NO_PLAYER],
 'An entirely absent doubles team is still represented as a forfeit.');
assert(absentFixture.rubbers.every(m=>m.status==='Forfeit'));
Tools.finish(absentFixture,absent);
Model.validate(absent);
const absentData=Model.build(absent);
assert.equal(absentData.singlesMatches.length,0,'Absent players cannot create rating evidence');
assert(absentData.results[0].fixtures[0].awayGames>0,'Forfeit games still count in the tie');

// A generated No Player must never occupy an invisible checked checkbox.
const partialPairs=Tools.doublesPairs(s,f,'home');
assert.deepEqual(partialPairs[1],['p6'],'D2 has only the real third player selected');
assert.equal(partialPairs[1].length,1,'No Player cannot silently fill the second pair slot');
assert.equal(Tools.hasEnteredResults(f),false,'Unscored automatic forfeits must not lock squad editing');
const recovering=clone(s),recoverF=recovering.rounds[0].fixtures[0],oldFourth=recoverF.rubbers.find(m=>m.type==='Singles'&&m.position===4);
assert.equal(oldFourth.home[0],Model.NO_PLAYER);
Tools.lineup(recovering,recoverF,'home',['p1','p2','p6','p7']);
recoverF.rubbers=Tools.generate(recovering,recoverF);
assert.equal(recoverF.rubbers.find(m=>m.type==='Singles'&&m.position===4).home[0],'p7','Fourth player must replace No Player in singles');
assert.deepEqual(recoverF.rubbers.find(m=>m.type==='Doubles'&&m.position===2).home,['p6','p7'],'Fourth squad member also fills the previously invisible D2 vacancy');
const repaired=clone(s),repairedF=repaired.rounds[0].fixtures[0];Tools.lineup(repaired,repairedF,'home',['p1','p2','p6','p7']);const partial=Tools.doublesPairs(repaired,repairedF,'home');
partial[1]=[partial[1][0],'p7'];repairedF.homeDoublesPairs=partial;
repairedF.rubbers=Tools.generate(repaired,repairedF);
assert.deepEqual(repairedF.rubbers.find(m=>m.type==='Doubles'&&m.position===2).home,['p6','p7'],'Two actual players can replace the missing D2 partner');
assert.equal(repairedF.rubbers.find(m=>m.type==='Doubles'&&m.position===2).status,'Scheduled');
const recorded=clone(s),recordedF=recorded.rounds[0].fixtures[0],originalFirst=recordedF.rubbers[0];
originalFirst.status='Completed';originalFirst.sets=[{h:6,a:3,mt:false}];
assert.equal(Tools.hasEnteredResults(recordedF),true,'Entered results must remain protected');
Tools.lineup(recorded,recordedF,'home',['p1','p2','p6','p7']);
assert.equal(Tools.fillMissing(recorded,recordedF)>0,true,'New player should fill unscored No Player singles despite other played rubbers');
assert.equal(recordedF.rubbers[0].sets[0].h,6,'Reconciliation must not overwrite played match scores');
assert.equal(recordedF.rubbers.find(m=>m.type==='Singles'&&m.position===4).home[0],'p7');
assert(doublesForfeit.home.includes(Model.NO_PLAYER));
assert.equal(Model.score(singlesForfeit,s).score,'0-6 Forfeit');
assert.equal(Model.score(doublesForfeit,s).winner,'away');
for(const m of f.rubbers.filter(m=>m.status==='Scheduled')){
 m.sets=[{h:6,a:2,mt:false}];m.status='Completed';
}
Tools.finish(f,s);
assert.equal(f.status,'Completed');
assert.equal(Model.validate(s),s);
const built=Model.build(s);
const tie=built.results[0].fixtures[0];
assert.equal(tie.rubbers.length,6);
assert.equal(tie.awayRubbers,2);
assert(tie.awayGames>=12);
assert.equal(built.singlesMatches.length,3,'Forfeited singles must not affect player ratings');
assert.equal(built.singles.some(x=>x.player==='No Player'),false);
assert(tie.rubbers.some(x=>x.status==='Forfeit'&&x.home==='No Player'));
assert(built.standings.some(x=>x.points>0));
const both=clone(s);both.rounds[0].fixtures[0].rubbers[3].away=[Model.NO_PLAYER];
both.rounds[0].fixtures[0].rubbers[3].status='No Contest';
both.rounds[0].fixtures[0].rubbers[3].winner='';
Model.validate(both);
const noContest=Model.score(both.rounds[0].fixtures[0].rubbers[3],both);
assert.equal(noContest.winner,'','A doubly absent rubber awards no winner');
assert.equal(noContest.hg+noContest.ag,0,'Neither side receives games for a double absence');
assert.equal(noContest.hs+noContest.as,0,'Neither side receives sets for a double absence');
assert.equal(Model.build(both).results[0].fixtures[0].rubbers.find(r=>r.position==='No. 4'&&r.type==='Singles').status,'No Contest');

const publicNameSrc=require('node:fs').readFileSync(require('node:path').join(__dirname,'../web/models/player-display.js'),'utf8');
const nameWindow={},fakeDocument={readyState:'loading',addEventListener(){}};
require('node:vm').runInNewContext(publicNameSrc,{window:nameWindow,document:fakeDocument});
assert.equal(nameWindow.VTDPlayerDisplay.display('[Unnamed player — TROLS UA009104 home code 4]'),'Unidentified player');
assert.equal(nameWindow.VTDPlayerDisplay.isUnknown('[Unnamed player — TROLS UA009104 home code 4]'),true);
assert.equal(nameWindow.VTDPlayerDisplay.display('Jack Van Vuure'),'Jack Van Vuure');
const importedUnknowns=clone(built);
const unknownTie=importedUnknowns.results[0].fixtures[0];
const unknownSingles=unknownTie.rubbers.find(r=>r.type==='Singles'&&r.status==='Completed');
const unknownDoubles=unknownTie.rubbers.find(r=>r.type==='Doubles'&&r.status==='Completed');
unknownSingles.home='[Unnamed emergency — TROLS fixture home code 4]';
unknownDoubles.home='No-Code / No-Code';
const unknownBackup=Exports.toBackup(importedUnknowns).sections[0];
const placeholders=unknownBackup.players.filter(p=>p.noCode);
assert.equal(placeholders.length,3);
assert.equal(new Set(placeholders.map(p=>p.name)).size,3);
assert(placeholders.every(p=>p.name.startsWith('Unidentified player (')));
const unknownCopy=Model.build(unknownBackup);
const copiedScorecard=unknownCopy.results[0].fixtures[0];
assert.equal(copiedScorecard.homeGames,unknownTie.homeGames);
assert.equal(copiedScorecard.awayGames,unknownTie.awayGames);
assert.equal(copiedScorecard.rubbers.filter(r=>r.home.includes('Unidentified player')&&r.status==='Completed'&&!r.valid_for_rating).length,2);
assert(!unknownCopy.singles.concat(unknownCopy.doublesIndividuals).some(r=>r.player.startsWith('Unidentified player')));
const appText=require('node:fs').readFileSync(require('node:path').join(__dirname,'../web/core/app.js'),'utf8');
assert(appText.includes("if(name==='No Player')return 'No Player'"),'Doubles must show the full No Player label');
assert(appText.includes("if(window.VTDPlayerDisplay?.isUnknown(name)"),'Unidentified doubles players must never be shortened to [Unnamed');
const readableSync=require('node:fs').readFileSync(require('node:path').join(__dirname,'../web/features/export-853.js'),'utf8');
assert(readableSync.includes("data/current/catalog.json"),'Sync overlay should resolve real section names');
const customSource=require('node:fs').readFileSync(require('node:path').join(__dirname,'../web/features/custom-sections.js'),'utf8');
assert(customSource.includes('data-ca-match-id')&&customSource.includes('sessionStorage.setItem(RETURN_VIEW_KEY'),'Back to editor must retain an anchored, durable match position');
const creatorUI=require('node:fs').readFileSync(require('node:path').join(__dirname,'../web/features/custom-sections.js'),'utf8');
assert(creatorUI.includes('data-ca="player-nocode"'),'Unidentified players must be selectable in the roster editor');
const unknown=sample();unknown.players.find(p=>p.id==='p1').noCode=true;
const noCodeData=Model.build(unknown),regularData=Model.build(sample());
assert.equal(noCodeData.results[0].fixtures[0].homeGames,regularData.results[0].fixtures[0].homeGames);
assert(!noCodeData.singlesMatches.some(x=>x[2]==='Alice'),'Unidentified TROLS-style names must not enter ratings');
assert(!Tools.doublesPairs(s,f,'home')[1].includes(Model.NO_PLAYER),'No Player is a placeholder, never a selected pairing checkbox');
const rubbersSection=clone(s);rubbersSection.format='rubbers';rubbersSection.singlesBestOf=3;rubbersSection.doublesBestOf=1;
assert.equal(Model.score(singlesForfeit,rubbersSection).score,'0-6 0-6 Forfeit','Rubbers forfeit awards two sets');
const adultSource=require('../data/brta/site/sections/TN003.json');
const adultBackup=Exports.toBackup(adultSource,'2026-11-08T06:00:00.000Z').sections[0];
assert(adultBackup.rounds.some(r=>r.fixtures.some(f=>f.status==='Bye')));
assert(adultBackup.rounds.every(r=>r.fixtures.every(f=>f.homeTeamId)),'Reverse TROLS byes must be normalised');
Model.validate(adultBackup);
const historical=clone(s);
historical.ratingModel='V3';
Model.validate(historical);
assert.equal(Model.build(historical).results[0].fixtures[0].homeGames,tie.homeGames,'Legacy and current scoring must be identical');
const scheduledOnly=clone(src);scheduledOnly.rounds[0].fixtures[0].status='Scheduled';
const planned=Model.build(scheduledOnly);planned.results=[];assert(Exports.csv(planned).includes('Scheduled'),'CSV must include calendar entries even without results');
const manual=clone(singlesForfeit);manual.home=['p1'];manual.away=['p9'];manual.winner='away';manual.sets=[{h:'',a:'',mt:false}];
const manualScored=Model.score(manual,s);assert.equal(manualScored.hg,0);assert.equal(manualScored.ag,6,'Manual and No Player forfeits share the same games treatment');
const incompatible=clone(s);incompatible.setTarget=4;incompatible.ratingModel='4melody.2';
Model.validate(incompatible);
assert.equal(Model.ratingModelFor(incompatible),'RM4.2');
assert.equal(Model.specialistCompatible(s),true);
assert.equal(Model.specialistCompatible(incompatible),false);
const duplicateSource=clone(Model.build(src));
duplicateSource.teamOrderEvidence={
 'Alpha':{players:[{player:'Alex Smith',order:1}]},
 'Beta':{players:[{player:'Alex Smith',order:1}]}
};
duplicateSource.upcomingFixtures=[];duplicateSource.results=[];
const sameName=Exports.toBackup(duplicateSource,'2026-11-08T06:00:00.000Z').sections[0];
assert.equal(new Set(sameName.players.map(p=>p.name)).size,sameName.players.length,'Same-name imports must not merge clubs');
console.log('8.5.4 exports, no contests, forfeit scores, identity disambiguation and eligibility: passed');

// editable transfers preserve absent slots and terminal statuses, without creating fake players.
for(const section of [s,both]){
 const source=Model.build(section),backup=Exports.toBackup(source,'2026-11-08T06:00:00Z').sections[0];
 Model.validate(backup);
 const result=Model.build(backup).results[0].fixtures[0],original=source.results[0].fixtures[0];
 assert.equal(result.homeGames,original.homeGames);
 assert.equal(result.awayGames,original.awayGames);
 assert.deepEqual(result.rubbers.map(r=>r.status),original.rubbers.map(r=>r.status));
 assert(!backup.players.some(p=>p.name==='No Player'),'An absence is not a roster identity');
 assert(backup.rounds[0].fixtures[0].rubbers.some(r=>r.home.includes(Model.NO_PLAYER)));
 assert(!backup.rounds[0].fixtures[0].homeLineup.includes(Model.NO_PLAYER));
}
const doublesOnly=sample();doublesOnly.singlesSlots=0;doublesOnly.doublesBestOf=3;
for(const round of doublesOnly.rounds)for(const f of round.fixtures){f.rubbers=f.rubbers.filter(r=>r.type==='Doubles');for(const r of f.rubbers)r.sets=[{h:6,a:4},{h:6,a:3}]}
const doublesBackup=Exports.toBackup(Model.build(doublesOnly)).sections[0];
assert.equal(doublesBackup.singlesSlots,0,'A doubles-only section must remain doubles-only');
assert.equal(doublesBackup.doublesBestOf,3);
const mixedOrder=clone(Model.build(src));mixedOrder.upcomingFixtures.reverse();
const markdown=Exports.markdown(mixedOrder);
assert.deepEqual([...markdown.matchAll(/^## Round (\d+)/gm)].map(m=>+m[1]),[5,4,3,2,1]);
const retirement=clone(Model.build(src));const retiredRubber=retirement.results[0].fixtures[0].rubbers[0];
retiredRubber.status='Retired';retiredRubber.score='3-2 ret.';retiredRubber.winner='';retiredRubber.winnerSide='away';
const retirementBackup=Exports.toBackup(retirement).sections[0];
assert.equal(retirementBackup.rounds.find(r=>r.number===4).fixtures[0].rubbers[0].winner,'away');
const finalsByeData=clone(Model.build(src));
finalsByeData.teams.push({team:'C'});
finalsByeData.standings.push({team:'C',points:0,gamesFor:0,gamesAgainst:0});
finalsByeData.results.push(
 {round:6,stage:'semi_final',label:'Semi Final',date:'2026-10-25',fixtures:[
  {fixtureId:'sf-1',home:'A',away:'B',status:'Scheduled',rubbers:[]},
  {fixtureId:'sf-bye',home:'C',away:'Bye',status:'Bye',rubbers:[]}
 ]},
 {round:7,stage:'grand_final',label:'Grand Final',date:'2026-11-01',fixtures:[
  {fixtureId:'gf-bye',home:'A',away:'Bye',status:'Bye',rubbers:[]}
 ]}
);
const finalsByeBackup=Exports.toBackup(finalsByeData,'2026-11-08T06:00:00.000Z').sections[0];
Model.validate(finalsByeBackup);
assert.equal(finalsByeBackup.rounds.find(r=>r.number===6)?.fixtures.length,1,'Finals-round Bye fixture should be omitted while keeping played/scheduled ties');
assert.equal(finalsByeBackup.rounds.some(r=>r.number===7),false,'Empty finals round after omitting Bye fixtures should be omitted');
console.log('Export refinements: absent slots, No Contest, winner sides, doubles-only rules and calendar order passed');
