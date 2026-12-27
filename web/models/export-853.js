(function(root,factory){
'use strict';
const api=factory(root.CustomSectionModel||(typeof require==='function'?require('./custom-section-model.js'):null),
 root.VTDPlayerDisplay||(typeof require==='function'?require('./player-display.js'):null),
 value=>(root.VTDFixtureRecords||(typeof require==='function'?require('./fixture-records.js'):null))?.iso(value));
root.VTDExport853=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis,function(Model,PlayerDisplay,fixtureDate){
'use strict';
const clean=s=>String(s??'').trim(),clone=x=>JSON.parse(JSON.stringify(x));
const slug=s=>clean(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,100)||'section';
const csvCell=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
const date=value=>fixtureDate(clean(value))||'';
const roundNo=v=>Number(v?.round??v?.number??0);
const pos=v=>{const n=Number(String(v??'').match(/\d+/)?.[0]);return Number.isInteger(n)&&n>0?n:1};
const players=text=>Array.isArray(text)?text.map(clean).filter(Boolean):clean(text).split(/\s+\/\s+/).map(clean).filter(Boolean);
function sets(value){
 const out=[],re=/(\[)?\s*(\d{1,2})\s*[-–:]\s*(\d{1,2})\s*(\])?/g;let m;
 while((m=re.exec(clean(value))))out.push({h:Number(m[2]),a:Number(m[3]),mt:!!(m[1]||m[4])});
 return out;
}
function rows(data,technical=false){
 const columns=['record_type','competition','section','date','round','status','home_team','away_team','home_points','away_points','home_rubbers','away_rubbers','home_games','away_games','rubber_type','rubber_position','home_players','away_players','winner','score',...(technical?['match_id','fixture_id']:[])];
 const output=[columns];
 const fixtures=new Map(),key=(round,f)=>String(round.round)+'|'+String(f.fixtureId||f.id||f.home+'|'+f.away);
 for(const round of data.upcomingFixtures||[])for(const f of round.fixtures||[])fixtures.set(key(round,f),{round,f});
 for(const round of data.results||[])for(const f of round.fixtures||[])fixtures.set(key(round,f),{round,f});
 for(const {round,f} of fixtures.values()){
  const base=['Fixture',data.meta?.competition_label,data.meta?.section_label,f.date??round.date,f.round??round.round,f.status,f.home,f.away,f.homePoints,f.awayPoints,f.homeRubbers,f.awayRubbers,f.homeGames,f.awayGames,'','','','','',''];
  const identity=clean(f.fixtureId||f.id);
  output.push(technical?[...base,'',identity]:base);
  for(const m of f.rubbers||[]){
   const line=['Rubber',data.meta?.competition_label,data.meta?.section_label,f.date??round.date,f.round??round.round,m.status||f.status,f.home,f.away,f.homePoints,f.awayPoints,f.homeRubbers,f.awayRubbers,f.homeGames,f.awayGames,m.type,m.position,m.home,m.away,m.winner,m.score];
   // TROLS generally supplies fixture IDs, not distinct per-rubber IDs. do not fabricate them.
   output.push(technical?[...line,clean(m.matchId||m.match_id),identity]:line);
  }
 }
 return output;
}
function csv(data,technical=false){return '\ufeff'+rows(data,technical).map(r=>r.map(csvCell).join(',')).join('\r\n');}
function markdown(data){
 const meta=data.meta||{};let out='# '+clean(meta.competition_label)+' · '+clean(meta.section_label)+'\n\n';
 out+='Season: '+clean(meta.season_label)+'\n\n';
 const fixtures=new Map(),key=(round,f)=>String(round.round)+'|'+String(f.fixtureId||f.id||f.home+'|'+f.away);
 for(const round of data.upcomingFixtures||[])for(const f of round.fixtures||[])fixtures.set(key(round,f),{round,f});
 for(const round of data.results||[])for(const f of round.fixtures||[])fixtures.set(key(round,f),{round,f});
 const groups=new Map();for(const {round,f} of fixtures.values()){const k=String(round.round);if(!groups.has(k))groups.set(k,{...round,fixtures:[]});groups.get(k).fixtures.push(f)}
 for(const round of [...groups.values()].sort((a,b)=>roundNo(b)-roundNo(a))){
  out+='## '+clean(round.label||'Round '+round.round)+' · '+clean(round.date)+'\n\n';
  for(const f of round.fixtures||[]){
   out+='### '+clean(f.home)+' vs '+clean(f.away)+'\n\n';
   out+='Status: '+clean(f.status)+' · Points: '+(f.homePoints??'—')+'–'+(f.awayPoints??'—')+'\n\n';
   for(const m of f.rubbers||[])out+='- '+clean(m.type)+' '+clean(m.position)+': '+clean(m.home)+' vs '+clean(m.away)+' · '+clean(m.score||m.status)+'\n';
   out+='\n';
  }
 }
 return out;
}
function toBackup(source,now=new Date().toISOString()){
 if(!Model)throw Error('The Section Creator model is unavailable.');
 if(!source?.meta)throw Error('No section metadata was found.');
 const rawFormat=clean(source.format||source.meta.format).toLowerCase();
 if(!['sets','rubbers'].includes(rawFormat))throw Error('This section uses a scoring format the Section Creator does not yet support.');
 const fmt=rawFormat,evidence=source.teamOrderEvidence||{};
 const teams=[],ids=new Map(),roster=[],named=new Map(),orders=new Map(),identityKey=(name,tid)=>String(tid||'unassigned')+'|'+clean(name).toLowerCase();
 const uniqueDisplay=(original,tid,noCode)=>{
  const club=(teams.find(t=>t.id===tid)?.name||'Unassigned').replace(/\//g,' ').replace(/\s+/g,' ').trim();
  if(noCode){
   const label='Unidentified player ('+club.slice(0,105);
   let display=label+')',n=2;
   while(roster.some(p=>p.name.toLowerCase()===display.toLowerCase()))display=label+' '+(n++)+')';
   return display;
  }
  const safe=String(original).replace(/\//g,'∕');let display=safe,n=1;
  while(roster.some(p=>p.name.toLowerCase()===display.toLowerCase()))display=safe+' ('+club+(n++>1?' '+(n-1):'')+')';
  return display;
 };
 const teamId=name=>{
  name=clean(name);
  if(!name||/^(bye|byes)$/i.test(name))return '';
  const k=name.toLowerCase();if(ids.has(k))return ids.get(k);
  const tid='team-'+(teams.length+1);teams.push({id:tid,name});ids.set(k,tid);return tid;
 };
 for(const item of Object.keys(evidence))teamId(item);
 for(const row of source.teams||[])teamId(row.team||row.name);
 for(const row of source.standings||[])teamId(row.team);
 const archive=source.meta.is_archive===true;
 const finalsDates=new Map((source.calendarEvents||[])
  .map(event=>[Model.roundStage({label:clean(event.label).split('·')[0].trim()}),date(event.date)])
  .filter(([stage,day])=>stage!=='regular'&&day));
 const schedule=new Map();
 const legacyArchive=archive&&source.meta.association!=='wdta';
 const syntheticFixture=f=>String(f.fixtureId||'').startsWith('pending-');
 const legacyPhase=(r,f)=>{
  const stage=Model.roundStage({...r,stage:f.stage||r.stage});
  if(!legacyArchive)return stage;
  const native=String(f.fixtureId||'').match(/^[A-Z]{2}\d{3}(30|31|32)\d$/)?.[1];
  if(stage==='regular')return {30:'semi_final',31:'preliminary_final',32:'grand_final'}[native]||stage;
  if(stage==='semi_final'&&native==='31'&&r.fixtures?.some(row=>/30\d$/.test(row.fixtureId)))return 'preliminary_final';
  return stage;
 };
 const recorded=source.results||[];
 const repaired=legacyArchive&&recorded.some(r=>r.fixtures.some(f=>legacyPhase(r,f)!==Model.roundStage({...r,stage:f.stage||r.stage})));
 const phaseNumbers=new Map();
 if(repaired){
  let number=Math.max(Number(source.meta.regular_season_rounds)||0,...recorded.filter(r=>
   r.fixtures.some(f=>legacyPhase(r,f)==='regular')).map(roundNo));
  for(const phase of ['semi_final','preliminary_final','grand_final']){
   const rounds=recorded.filter(r=>r.fixtures.some(f=>legacyPhase(r,f)===phase));
   if(!rounds.length)continue;
   const preferred=rounds.filter(r=>Model.roundStage(r)===phase).map(roundNo);
   number=Math.max(number+1,...preferred);phaseNumbers.set(phase,number);
  }
 }
 const add=(r,f,fromResults=false)=>{
  if(!f?.home)return;
  if(/^byes?$/i.test(clean(f.home))){
   if(!clean(f.away)||/^byes?$/i.test(clean(f.away)))return;
   f={...f,home:f.away,away:'Bye',status:'Bye'};
  }
  const reported=Model.roundStage({...r,stage:f.stage||r.stage}),stage=legacyPhase(r,f);
  const n=phaseNumbers.get(stage)||roundNo(r);
  const day=(stage===reported?date(f.date||r.date):'')||finalsDates.get(stage)||'';
  if(!n||!day&&!fromResults&&!f.fixtureId)return;
  const key=[clean(f.home).toLowerCase(),clean(f.away||'Bye').toLowerCase()].sort().join('|');
  let gr=schedule.get(n);if(!gr){gr={number:n,date:day,label:Model.roundLabel({...r,stage}),stage,fixtures:new Map()};schedule.set(n,gr)}
  if(legacyArchive&&syntheticFixture(f)&&gr.fixtures.has(key))return;
  // Some legacy placeholders describe a different pairing for a team that
  // already has a scorecard in the same round.
  if(legacyArchive&&(syntheticFixture(f)||!fromResults)&&!gr.fixtures.has(key)){
   const clubs=[f.home,f.away].map(name=>clean(name).toLowerCase()).filter(name=>name&&!/^byes?$/.test(name));
   if([...gr.fixtures.values()].some(row=>[row.home,row.away].some(name=>clubs.includes(clean(name).toLowerCase()))))return;
  }
  if(!gr.date&&day)gr.date=day;
  if(gr.stage==='regular'&&Model.roundStage(f)!=='regular')gr.stage=Model.roundStage(f);
  let item=gr.fixtures.get(key);
  if(!item){item={...clone(f),_round:n,_date:day,_results:!!fromResults};gr.fixtures.set(key,item);}
  else if(fromResults||!item._results){Object.assign(item,clone(f));item._results=!!fromResults;}
  teamId(f.home);teamId(f.away);
 };
 for(const r of recorded)for(const f of [...(r.fixtures||[])].sort((a,b)=>Number(syntheticFixture(a))-Number(syntheticFixture(b))))add(r,f,true);
 const officialDays=[...schedule.values()].filter(r=>r.stage==='regular'&&r.date).map(r=>Date.parse(r.date));
 const first=Math.min(...officialDays),last=Math.max(...officialDays),week=7*86400000;
 // Legacy BRTA archives can point to the current draw for the same section code.
 const archivedDrawMismatch=archive&&source.meta.association!=='wdta'&&
  (source.upcomingFixtures||[]).some(r=>{
   const recorded=schedule.get(roundNo(r));
   const published=date(r.date)||r.fixtures?.map(f=>date(f.date)).find(Boolean);
   return recorded?.stage==='regular'&&recorded.date&&published&&
    Math.abs(Date.parse(recorded.date)-Date.parse(published))>2*week;
  });
 for(const r of source.upcomingFixtures||[])for(const f of r.fixtures||[]){
  const observed=date(f.date||r.date);
  const unrelatedArchive=archive&&(source.meta.association!=='wdta'||officialDays.length)&&
   (!observed||Date.parse(observed)<first-6*week||Date.parse(observed)>last+8*week);
  if(!archivedDrawMismatch&&!unrelatedArchive)add(r,f);
 }
 // preserve registered order when published; infer only where the official record is silent.
 for(const [team,entry] of Object.entries(evidence)){
  const tid=teamId(team);
  for(const [index,p] of (entry.players||[]).entries()){
   const name=PlayerDisplay.cleanImportedName(p.player||p.name);if(!name||/^No Player$/i.test(name)||PlayerDisplay.isUnknown(name))continue;
   const key=identityKey(name,tid);
   if(named.has(key))continue;
   const order=index+1;const id='player-'+(roster.length+1);
   const row={id,name:uniqueDisplay(name,tid,false),sourceName:name,teamId:tid,order,emergency:!!p.emergencyOnly,noCode:false};
   roster.push(row);named.set(key,row);
  }
 }
 const register=(name,tid,scope='')=>{
  name=PlayerDisplay.cleanImportedName(name);if(!name)return '';
  if(/^No Player$/i.test(name))return Model.NO_PLAYER;
  const noCode=PlayerDisplay.isUnknown(name);
  const key=identityKey(noCode&&!name.startsWith('[')?name+' · '+scope:name,tid);let p=named.get(key);
  if(!p){const order=orders.get(tid)||roster.filter(p=>p.teamId===tid).length;orders.set(tid,order+1);
   p={id:'player-'+(roster.length+1),name:uniqueDisplay(name,tid,noCode),...(!noCode?{sourceName:name}:{}),teamId:tid,order:order+1,emergency:!tid,noCode};
   roster.push(p);named.set(key,p);}
  return p.id;
 };
 // derive a format contract before writing match scorecards.
 const rubbers=[...schedule.values()].flatMap(r=>[...r.fixtures.values()]).flatMap(f=>f.rubbers||[]);
 const maxType=kind=>Math.max(0,...rubbers.filter(m=>m.type===kind).map(m=>pos(m.position)));
 const officialWDTA=source.meta.association==='wdta';
 const rules=source.meta.competition_rules;
 const wdtaKey=officialWDTA&&Object.keys(Model.wdtaPresets).find(key=>{
  const preset=Model.wdtaPreset(key), format=Model.wdtaFormat(preset);
  return ['singlesSlots','doublesSlots','setTarget','doublesTarget','singlesBestOf','doublesBestOf'].every(k=>rules?.[k]===preset[k])&&
   ['playersPerTeam','maxPlayersPerTeam','matchTiebreak'].every(k=>rules?.[k]===format[k])&&
   ['singlesFormat','doublesFormat'].every(k=>['target','winBy','tiebreakAt'].every(field=>
    rules[k]?.regular?.[field]===format[k].regular[field]));
 });
 if(officialWDTA&&!wdtaKey)throw Error('This WDTA grade needs a matching scoring preset for an editable copy.');
 const wdta=wdtaKey?Model.wdtaPreset(wdtaKey):null;
 const slotsS=wdta?.singlesSlots??source.meta.customRules?.singlesSlots??(maxType('Singles')||(fmt==='sets'?4:2));
 const slotsD=wdta?.doublesSlots??source.meta.customRules?.doublesSlots??(maxType('Doubles')||(fmt==='sets'?2:1));
 if(slotsS>8||slotsD>8)throw Error('The Section Creator can store at most eight matches of each type.');
 const bo=kind=>rubbers.some(m=>m.type===kind&&sets(m.score).length>1)?3:1;
 const singlesBestOf=wdta?.singlesBestOf??source.meta.customRules?.singlesBestOf??Math.max(bo('Singles'),fmt==='rubbers'?3:1),doublesBestOf=wdta?.doublesBestOf??source.meta.customRules?.doublesBestOf??bo('Doubles');
 const setTarget=wdta?.setTarget||source.meta.customRules?.setTarget||6;
 const doublesTarget=wdta?.doublesTarget||source.meta.customRules?.doublesTarget||(fmt==='rubbers'?8:6);
 const nowSafe=/^\d{4}-\d\d-\d\d/.test(now)?now:new Date().toISOString();
 const section={id:'local-'+slug(source.meta.section_code||'import')+'-'+nowSafe.replace(/\D/g,'').slice(0,14),
  name:clean(source.meta.section_label)||'Imported section',season:clean(source.meta.season_label)||'Imported season',
  sourceSectionCode:source.meta.section_code,sourceCompetition:source.meta.competition_label,
  ...(wdta?{wdtaPreset:wdtaKey,sourceAssociation:source.meta.association,sourceCompetitionCode:source.meta.competition_code,
    competition:clean(source.meta.competition_label).split(' - ')[0]}:{}),
  ...(archive?{sourceArchive:true}:{}),
  ...(!source.meta.is_custom?{sourceRegularRounds:Number(source.meta.regular_season_rounds)||null,
    sourceFinalsDates:Object.fromEntries(finalsDates)}:{}),
  doublesSurnames:false,ratingModel:'RM4.2',format:fmt,
  setTarget:Number(setTarget),doublesTarget:Number(doublesTarget),singlesBestOf,doublesBestOf,
  singlesSlots:slotsS,doublesSlots:slotsD,semifinalPlaces:Math.min(32,Number(source.meta.semifinalPlaces??(officialWDTA?0:4))),
  teams,players:roster,rounds:[],updatedAt:nowSafe};
 const finishMatch=(m,f)=>{
  const type=m.type==='Doubles'?'Doubles':'Singles',size=type==='Doubles'?2:1;
  const homeNames=players(m.home),awayNames=players(m.away);
  if(homeNames.length!==size||awayNames.length!==size)return null;
  const scope=(f.sourceFixtureId||f.id)+':'+type+':'+pos(m.position);
  const lineup=(names,side)=>names.map((name,i)=>{
   const duplicate=names.slice(0,i).some(previous=>PlayerDisplay.cleanImportedName(previous)===PlayerDisplay.cleanImportedName(name));
   return register(duplicate&&!/^No Player$/i.test(name)?'[Unlisted player '+scope+':'+side+':'+i+']':name,
    f[side+'TeamId'],scope+':'+side+':'+i);
  });
  const home=lineup(homeNames,'home'),away=lineup(awayNames,'away');
  const hs=sets(m.score),status=clean(m.status)||'Completed';
  const decider=wdta&&String(m.score).match(/\[TB ([WL])\]/);
  if(decider)hs.push({h:'',a:'',mt:true,tbWinner:decider[1]==='W'?'home':'away'});
  let stage=['Completed','Unfinished','Retired','Forfeit','No Contest','Scheduled'].includes(status)?status:'Completed';
  const missingHome=home.includes(Model.NO_PLAYER),missingAway=away.includes(Model.NO_PLAYER);
  if(missingHome||missingAway)stage=missingHome&&missingAway?'No Contest':'Forfeit';
  if(!hs.length&&stage==='Completed')stage='Scheduled';
  // nonstandard incomplete scores are retained without claiming a completed match.
  if(stage==='Completed'){
   const best=type==='Doubles'?doublesBestOf:singlesBestOf;
   const hw=hs.filter(x=>x.tbWinner==='home'||x.h>x.a).length,aw=hs.filter(x=>x.tbWinner==='away'||x.a>x.h).length;
   if(best===3?Math.max(hw,aw)!==2:hs.length!==1)stage='Unfinished';
  }
  const flag=(list,names,side)=>list.map((id,i)=>{
   const p=roster.find(p=>p.id===id);
   return id!==Model.NO_PLAYER&&(!!m[side+'Emergencies']?.[i]||!!m[side+'Emergency']||!!p?.emergency||p?.teamId!==f[side+'TeamId']);
  });
  const winner=missingHome&&missingAway?'':missingHome?'away':missingAway?'home':
   ['home','away'].includes(m.winnerSide)?m.winnerSide:
   (clean(m.winner)===clean(m.home))?'home':(clean(m.winner)===clean(m.away))?'away':'';
  const converted={id:'rubber-'+f.rubbers.length+'-'+type.toLowerCase(),type,position:pos(m.position),
   home,away,homeEmergencies:flag(home,homeNames,'home'),awayEmergencies:flag(away,awayNames,'away'),
   sets:hs.length?hs:[{h:'',a:'',mt:false}],status:stage,winner:stage==='Retired'||stage==='Forfeit'?winner:'',
   sourceScore:clean(wdta?m.sourceScore||m.score:m.score),sourceStatus:status};
  if(converted.status==='Completed'){
   try{Model.score(converted,section)}catch{converted.status='Unfinished'}
  }
  return converted;
 };
 for(const r of [...schedule.values()].sort((a,b)=>a.number-b.number)){
  const round={id:'round-'+r.number,number:r.number,date:r.date,label:r.label,stage:r.stage,fixtures:[],
   ...(!r.date?{sourceDateUnknown:true}:{})};
  for(const sourceFixture of r.fixtures.values()){
   const home=teamId(sourceFixture.home),away=teamId(sourceFixture.away);
   if(r.stage!=='regular'&&!away&&!(sourceFixture.rubbers||[]).some(m=>clean(m.status)==='Completed'))continue;
   const status=clean(sourceFixture.status);
   const f={id:'fixture-'+r.number+'-'+(round.fixtures.length+1),sourceFixtureId:sourceFixture.fixtureId||'',
    homeTeamId:home,awayTeamId:away,status:!away?'Bye':['Scheduled','Completed','Wash Out','Forfeited To','Forfeited By'].includes(status)?status:'Scheduled',
    sourceStatus:status,homeLineup:[],awayLineup:[],rubbers:[],autoStatus:status==='Scheduled'||status==='Missing Result'||!status};
   if(wdta&&Number.isFinite(sourceFixture.homePoints)&&Number.isFinite(sourceFixture.awayPoints)){
    f.homePointsOverride=sourceFixture.homePoints;f.awayPointsOverride=sourceFixture.awayPoints;
   }
   for(const m of sourceFixture.rubbers||[]){
    const converted=finishMatch(m,f);if(!converted)continue;
    f.rubbers.push(converted);
    for(const side of ['home','away'])for(const id of converted[side])if(id!==Model.NO_PLAYER&&!f[side+'Lineup'].includes(id))f[side+'Lineup'].push(id);
   }
   if(f.status==='Completed'){
    const complete=f.rubbers.filter(m=>m.type==='Singles').length===slotsS&&f.rubbers.filter(m=>m.type==='Doubles').length===slotsD&&f.rubbers.every(m=>m.status!=='Scheduled');
    if(!complete){f.status='Scheduled';f.autoStatus=true;}
   }
   round.fixtures.push(f);
  }
  if(r.stage!=='regular'&&!round.fixtures.length)continue;
  section.rounds.push(round);
 }
 // fill team registrations inferred from results after all source fixtures have been visited.
 if(roster.length>256||teams.length>64||section.rounds.length>200)throw Error('This section exceeds the local editor limits.');
 Model.validate(section);
 return {format:'vtd-custom-sections',version:1,sections:[section]};
}
return {slug,sets,rows,csv,markdown,toBackup};
});
