const assert=require('assert'),T=require('../web/models/custom-section-tools.js'),{sample}=require('./test_custom_sections.js');
const empty=()=>({...sample(),rounds:[]}),copy=x=>JSON.parse(JSON.stringify(x));
let s=empty(),before=JSON.stringify(s),rounds=T.parse('Round 1 | 18/10/2026\nA v B\n\nRound 2 | 25/10/2026\nB | A',s,{number:1,date:'2026-10-18'});
assert.equal(rounds.length,2);assert.equal(rounds[0].date,'2026-10-18');assert.equal(rounds[0].fixtures[0].rubbers.length,0);assert.equal(rounds[0].fixtures[0].status,'Scheduled');assert.equal(JSON.stringify(s),before);
assert.equal(T.merge(s,rounds,{numbers:[2]}).rounds.length,1);assert.equal(T.merge(s,rounds,{numbers:[2]}).rounds[0].number,2);
assert.throws(()=>T.parse('A v Missing team',s,{date:'2026-10-18'}),/Unknown away team/);
assert.throws(()=>T.parse('A v B\nB v A',s,{date:'2026-10-18'}),/appears twice/);
assert.throws(()=>T.parse('A v A',s,{date:'2026-10-18'}),/itself/);
assert.throws(()=>T.parse('Round 1 | 31\/02\/2026\nA v B',s),/Invalid round date/);
assert.throws(()=>T.parse('A v B\nS1 | Missing | Bob | 6-4',s),/Unknown player/);
const text='Round 1 | 2026-10-18\nA v B\nS1 | Alice | Bob | 6-4\nS2 | Amy | Ben | 6-3\nD1 | Alice / Amy | Bob / Ben | 6-2';
rounds=T.parse(text,s);assert.equal(rounds[0].fixtures[0].status,'Completed');assert.equal(rounds[0].fixtures[0].rubbers.length,3);
let next=T.merge(s,rounds);assert.equal(next.rounds[0].fixtures[0].homeLineup.length,2);const saved=JSON.stringify(next);assert.throws(()=>T.merge(next,rounds),/two fixtures|duplicate/i);assert.equal(JSON.stringify(next),saved);
assert.equal(T.merge(next,T.parse('Round 1 | 2026-10-18\nB v A',s),{replace:true}).rounds[0].fixtures.length,1);
rounds=T.parse('Round,Date,Home,Away,Status\n1,2026-10-18,A,B,Scheduled\n2,2026-10-25,B,A,Wash Out',s);assert.equal(rounds[1].fixtures[0].status,'Wash Out');
assert.equal(T.parse('Round\tDate\tHome\tAway\n1\t18/10/2026\tA\tB',s)[0].fixtures.length,1);
assert.equal(T.parse('Home,Away\n"A","B"',s,{number:6,date:'2026-11-01'})[0].number,6);
assert.equal(T.parse('A v Bye',s,{date:'2026-10-18'})[0].fixtures[0].status,'Bye');
const json=JSON.stringify({rounds:[{number:3,date:'2026-11-01',fixtures:[{home:'A',away:'B',matches:[{type:'Singles',position:1,home:['Alice'],away:['Emergency'],score:'6-1'}]}]}]});
rounds=T.parse(json,s);assert(rounds[0].fixtures[0].rubbers[0].awayEmergencies[0]);assert.equal(rounds[0].fixtures[0].status,'Scheduled');
s=empty();let f={homeTeamId:'a',awayTeamId:'b',homeLineup:[],awayLineup:[],rubbers:[],status:'Scheduled'};
assert.deepEqual(T.lineup(s,f,'home',['p2','p1']),['p1','p2']);T.lineup(s,f,'away',['p3','p4']);f.rubbers=T.generate(s,f);assert.equal(f.rubbers.length,3);
f.rubbers.forEach(m=>m.sets=[{h:6,a:4,mt:false}]);T.finish(f,s);assert.equal(f.status,'Completed');assert(f.rubbers.every(m=>m.status==='Completed'));
f.rubbers[0].sets[0].a='';T.finish(f,s);assert.equal(f.status,'Scheduled');assert.equal(f.rubbers[0].status,'Scheduled');
f.autoStatus=false;f.rubbers[0].sets[0].a=4;T.finish(f,s);assert.equal(f.status,'Scheduled');
assert.deepEqual(T.scoreSets('6-4, 4-6 [10-8]'),[{h:6,a:4,mt:false},{h:4,a:6,mt:false},{h:10,a:8,mt:true}]);assert.throws(()=>T.scoreSets('6-4 garbage'),/Use scores/);
assert.equal(T.parse(JSON.stringify({number:2,date:'2026-10-25',fixtures:[{home:'A',away:'B'}]}),empty())[0].number,2);
assert.equal(T.parse(JSON.stringify([{home:'A',away:'B'}]),empty(),{number:3,date:'2026-11-01'})[0].number,3);
const orderFixture={homeTeamId:'a',homeLineup:[]};T.lineup(empty(),orderFixture,'home',['p2']);T.lineup(empty(),orderFixture,'home',['p2','p1']);assert.deepEqual(orderFixture.homeLineup,['p1','p2']);
console.log('Fixture imports, optional matches, atomic merge, checkbox squad ordering and auto scores: passed');

// chosen doubles pairs are independent of singles order, including specialists and emergencies.
s=empty();s.singlesSlots=2;s.doublesSlots=2;s.players.push({id:'p6',name:'Specialist',teamId:'a',order:3});
f={homeTeamId:'a',awayTeamId:'b',homeLineup:['p1','p2','p6','p5'],awayLineup:['p3','p4'],rubbers:[],homeDoublesPairs:[['p6','p5'],['p2','p1']]};
const pairingSource=JSON.stringify(f),card=T.generate(s,f);assert.equal(JSON.stringify(f),pairingSource);assert.deepEqual(card.filter(m=>m.type==='Singles').map(m=>m.home),[['p1'],['p2']]);assert.deepEqual(card.filter(m=>m.type==='Doubles').map(m=>m.home),[['p6','p5'],['p2','p1']]);assert.deepEqual(card.find(m=>m.type==='Doubles').homeEmergencies,[false,true]);
f.rubbers=card;delete f.homeDoublesPairs;assert.deepEqual(T.doublesPairs(s,f,'home'),[['p6','p5'],['p2','p1']],'Existing imported or edited pair order stays intact.');
f.homeDoublesPairs=[['p6','p5'],['p2','p1']];T.lineup(s,f,'home',['p1','p2','p6']);assert.deepEqual(f.homeDoublesPairs[0],['p6']);const forfeitPair=T.generate(s,f).find(m=>m.type==='Doubles'&&m.position===1);assert.deepEqual(forfeitPair.home,['p6','no-player']);assert.equal(forfeitPair.status,'Forfeit');f.homeDoublesPairs[0]=['p6','p1'];assert.deepEqual(T.generate(s,f).filter(m=>m.type==='Doubles')[0].home,['p6','p1']);
delete f.homeDoublesPairs;assert.equal(T.generate(s,f).filter(m=>m.type==='Doubles')[0].home.length,2,'Removing a squad player replaces invalid automatic defaults.');
console.log('Custom doubles selection, existing pair order, specialists, emergencies and deselection checks: passed');
// roster replacement preserves identities by name, independent of line and registered order.
const M=require('../web/models/custom-section-model.js');
const ladderOnly={...empty(),sourceSectionCode:'UA021',sourceArchive:true,sourceRegularRounds:3};
T.completeCopiedDraw(ladderOnly);
assert.equal(ladderOnly.rounds.length,3);
assert(ladderOnly.rounds.every(r=>r.date===''&&r.fixtures.length===1&&r.fixtures[0].status==='Scheduled'));
M.validate(ladderOnly);
let roster=sample(),original=JSON.stringify(roster),built=M.build(roster),exported=T.rosterText(roster);
assert(exported.includes('Alice | A | 1 | '));assert(exported.includes('Emergency |  | 1 | E'));
let preview=T.replaceRoster(roster,'Amy | A | 99\nAlice | A | 88\nNew Player | A | 55\nBen | B | 8\nBob | B | 7',{renumber:true}),edited=preview.section;
assert.equal(JSON.stringify(roster),original);assert.equal(edited.players.find(p=>p.name==='Alice').id,'p1');assert.equal(edited.players.find(p=>p.name==='Amy').order,1);assert.equal(edited.players.find(p=>p.name==='Alice').order,2);assert.deepEqual(edited.rounds,roster.rounds);assert.deepEqual(M.build(edited).results,built.results);assert.deepEqual(M.build(edited).singles,built.singles);assert.equal(preview.summary.added.length,1);assert(preview.summary.removed.includes('Emergency'));
assert.deepEqual(T.rosterPlayers(edited).filter(p=>p.teamId==='a').map(p=>p.name),['Amy','Alice','New Player']);
preview=T.replaceRoster(roster,'Alice | A | 5\nBob | B | 1');edited=preview.section;assert(edited.players.find(p=>p.id==='p2').archived);assert(preview.summary.archived.includes('Amy'));assert.equal(edited.players.find(p=>p.id==='p5'),undefined);assert(!T.rosterText(edited).includes('Amy'));assert.deepEqual(M.build(edited).results,built.results);assert(!M.build(edited).customRoster.some(p=>p.name==='Amy'));assert(!M.build(edited).teamOrderEvidence.A.players.some(p=>p.player==='Amy'));
let restored=T.replaceRoster(edited,exported).section;assert.equal(restored.players.find(p=>p.name==='Amy').id,'p2');assert(!restored.players.find(p=>p.name==='Amy').archived);assert.deepEqual(M.build(restored).results,built.results);
const blank=T.replaceRoster(roster,'').section;assert.equal(T.rosterPlayers(blank).length,0);assert.deepEqual(M.build(blank).results,built.results);assert(M.build(blank).teams.every(t=>t.modelled===0));
const transfer=T.replaceRoster(roster,'Alice | B | 3\nAmy | A | 1\nBob | B | 1\nBen | B | 2').section;assert.equal(transfer.players.find(p=>p.id==='p1').teamId,'b');assert.deepEqual(M.build(transfer).results,built.results);assert.deepEqual(transfer.rounds[0].fixtures[0].rubbers[0].homeRegisteredTeams,['a']);assert.equal(transfer.rounds[0].fixtures[0].rubbers[0].homeEmergencies[0],false);
assert.equal(T.replaceRoster(roster,' aLiCe | a | 9').section.players.find(p=>p.id==='p1').order,9);
assert.throws(()=>T.replaceRoster(roster,'Alice | A\n alice | B'),/Duplicate player/);assert.throws(()=>T.replaceRoster(roster,'Someone | A | banana'),/positive whole/);assert.throws(()=>T.replaceRoster(roster,'Someone | A | 2 | nonsense'),/Use E/);assert.throws(()=>T.replaceRoster(roster,'Alice | A',{replace:false}),/already exists/);assert.equal(JSON.stringify(roster),original);
const append=T.replaceRoster(roster,'Fresh | A\nOther | New team | | E',{replace:false}).section;assert.equal(append.players.find(p=>p.name==='Fresh').order,3);assert(append.teams.some(t=>t.name==='New team'));assert(append.players.find(p=>p.name==='Other').emergency);
const refsOnly=sample();refsOnly.players.push({id:'reserve',name:'Reserve',teamId:'a',order:3});refsOnly.rounds.at(-1).fixtures[0].homeDoublesPairs=[['reserve','p1']];assert(T.replaceRoster(refsOnly,exported).section.players.find(p=>p.id==='reserve').archived);
const insights=built.teamInsights;assert.equal(insights.A.completedTies,4);assert.equal(insights.A.lineupCount,1);assert.equal(insights.A.lineupStability,100);assert.equal(insights.A.lineups[0].wins,4);assert.equal(insights.B.lineups[0].losses,4);assert.equal(insights.A.pairs[0].pair,'Alice / Amy');assert.equal(insights.A.lineups[0].rows[0].fixtureId,'match-1');
console.log('Roster text, matching IDs, row order, archival/reactivation, transfers, atomic validation, append mode and custom team insights: passed');

{
  const rules={format:'sets',setTarget:6,doublesTarget:6};
  const match=(h,a)=>({type:'Singles',home:['a'],away:['b'],status:'Scheduled',sets:[{h,a}]});
  const before={status:'Scheduled',homeLineup:['a'],awayLineup:['b'],homeAttendees:['a'],rubbers:[match('','')]};
  T.washOut(before,rules,true);
  assert(T.noPlayWashout(before));
  assert.deepEqual(before.homeLineup,[]);
  assert.equal(before.homeAttendees,undefined);

  const during={status:'Scheduled',homeLineup:['a'],awayLineup:['b'],rubbers:[match(6,2),match(3,2),match('','')]};
  assert.throws(()=>T.washOut(during,rules,true),/play recorded/);
  T.washOut(during,rules);
  assert.equal(during.status,'Wash Out');
  assert.deepEqual(during.rubbers.map(r=>r.status),['Completed','Unfinished','Scheduled']);
  assert.deepEqual(during.homeLineup,['a']);
  assert.equal(M.score(during.rubbers[1],rules).score,'3-2 unfinished');
  console.log('Washouts preserve started scorecards or clear both squads when no play started.');
}
/* BRTA Power Ratings 9.9g */

{
  const section=empty();
  section.singlesSlots=4;
  section.doublesSlots=2;
  for(const team of ['a','b']){
    for(let order=1;order<=6;order++)section.players.push({id:team+order,name:team+order,teamId:team,order});
  }
  const fixture=T.scheduledFixture('a','b');
  fixture.homeLineup=['a2','a3','a4','a5','a6'];
  fixture.awayLineup=['b1','b2','b3','b4'];
  fixture.homeDoublesPairs=[['a2','a3'],['a4','a6']];
  fixture.rubbers=T.generate(section,fixture);
  fixture.rubbers.forEach(match=>match.sets=[{h:6,a:2,mt:false}]);
  T.finish(fixture,section);
  const original=copy(fixture),next=copy(fixture);
  T.lineup(section,next,'home',['a1','a2','a3','a4','a6']);
  assert.deepEqual(T.reconcileSquad(section,fixture,next,'home'),['Singles:1','Singles:2','Singles:3','Singles:4']);
  assert.equal(next.status,'Scheduled');
  assert.deepEqual(next.rubbers.filter(m=>m.type==='Doubles'),fixture.rubbers.filter(m=>m.type==='Doubles'));
  assert.deepEqual(next.rubbers.filter(m=>m.type==='Singles').map(m=>[m.home[0],m.status]),[
    ['a1','Scheduled'],['a2','Scheduled'],['a3','Scheduled'],['a4','Scheduled']
  ]);
  assert.deepEqual(fixture,original,'Previewing lineup changes must not modify the original fixture');

  const smaller=copy(fixture);
  delete smaller.homeDoublesPairs;
  T.lineup(section,smaller,'home',['a2','a4','a5','a6']);
  const cleared=T.reconcileSquad(section,fixture,smaller,'home');
  assert(!cleared.includes('Singles:1'),'Singles No. 1 has the same two players');
  assert(!cleared.includes('Doubles:2'),'An unchanged doubles pairing survives');
  assert.equal(new Set(smaller.rubbers.filter(m=>m.type==='Doubles').flatMap(m=>m.home)).size,4,'Automatic pairs use four different eligible players');
}

{
  const section=empty();
  section.teams=Array.from({length:8},(_,i)=>({id:'t'+i,name:'Team '+i}));
  section.players=[];
  const circle=section.teams.map(t=>t.id);
  for(let i=0;i<7;i++){
    section.rounds.push({id:'leg-'+i,number:i+1,date:T.plusDays('2026-01-03',i*7),
      fixtures:circle.slice(0,4).map((home,j)=>T.scheduledFixture(home,circle[7-j]))});
    circle.splice(1,0,circle.pop());
  }
  const missing=section.rounds[6].fixtures.pop();
  assert.equal(T.completeDraw(section).returnFixtures,0,'An incomplete first leg creates no return fixtures');
  section.rounds[6].fixtures.push(missing);
  const original=copy(section.rounds);
  assert.deepEqual(T.completeDraw(section),{returnFixtures:28,semifinals:0});
  assert.deepEqual(section.rounds.slice(0,7),original);
  assert.equal(section.rounds[7].date,'2026-02-21');
  for(let i=0;i<7;i++){
    assert.deepEqual(section.rounds[i+7].fixtures.map(f=>[f.homeTeamId,f.awayTeamId]),
      section.rounds[i].fixtures.map(f=>[f.awayTeamId,f.homeTeamId]));
    assert(section.rounds[i+7].fixtures.every(f=>f.status==='Scheduled'&&f.rubbers.length===0));
  }
  for(const round of section.rounds)for(const f of round.fixtures){
    f.status=Number(f.homeTeamId.slice(1))<Number(f.awayTeamId.slice(1))?'Forfeited By':'Forfeited To';
  }
  const last=section.rounds[13].fixtures[0],status=last.status;
  last.status='Scheduled';
  assert.deepEqual(T.completeDraw(section),{returnFixtures:0,semifinals:0});
  last.status=status;
  assert.deepEqual(T.completeDraw(section),{returnFixtures:0,semifinals:2});
  assert.deepEqual(section.rounds.at(-1).fixtures.map(f=>[f.homeTeamId,f.awayTeamId]),[['t0','t3'],['t1','t2']]);
  assert.equal(section.rounds.at(-1).date,'2026-04-11');
  assert.equal(M.roundStage(section.rounds.at(-1)),'semi_final');
  const complete=copy(section);
  assert.deepEqual(T.completeDraw(section),{returnFixtures:0,semifinals:0});
  assert.deepEqual(section,complete,'Repeated saves are idempotent');
  const semi=section.rounds.at(-1);
  const copied=copy(section);
  copied.sourceSectionCode='UA030';
  copied.sourceFinalsDates={grand_final:'2026-04-18'};
  copied.semifinalPlaces=4;
  assert.equal(T.completeCopiedDraw(copied).grandFinal,false);
  const copiedSemi=copied.rounds.find(r=>r.stage==='semi_final');
  copiedSemi.fixtures[0].status='Forfeited By';
  copiedSemi.fixtures[1].status='Forfeited To';
  assert.equal(T.completeCopiedDraw(copied).grandFinal,true);
  assert.deepEqual(copied.rounds.at(-1).fixtures.map(f=>[f.homeTeamId,f.awayTeamId]),[['t0','t2']]);
  assert.equal(T.completeCopiedDraw(copied).grandFinal,false);
  const final={id:'championship',number:semi.number+1,date:T.plusDays(semi.date,7),stage:'grand_final',fixtures:[]};
  section.rounds.push(final);
  assert.equal(T.seedGrandFinal(section,final),false,'Both semifinal winners are required');
  semi.fixtures[0].status='Forfeited By';
  semi.fixtures[1].status='Wash Out';
  assert.equal(T.seedGrandFinal(section,final),false,'A washout does not produce a winner');
  semi.fixtures[1].status='Forfeited To';
  assert.equal(T.seedGrandFinal(section,final),true);
  assert.deepEqual(final.fixtures.map(f=>[f.homeTeamId,f.awayTeamId,f.status]),[['t0','t2','Scheduled']]);
  assert.equal(T.seedGrandFinal(section,final),false,'A repeated save preserves the fixture');
  assert.equal(M.build(section,{fixturesOnly:true}).at(-1).fixtures.length,1);
  M.validate(section);
}
