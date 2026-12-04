(function(root){
'use strict';
const Scores=root.VTDScores||(typeof require==='function'?require('./score-formats'):null);
const key=v=>String(v||'').split(/\s*\/\s*/).sort((a,b)=>a.localeCompare(b)).join(' / ');
const members=v=>String(v||'').split(/\s*\/\s*/).filter(Boolean);
const avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
function rows(data,view,round=null){
 if(round!=null&&view!=='singles'){const available=Object.keys(data.doublesRatingHistory?.tables||{}).map(Number).filter(r=>r<=round);if(!available.length)return [];round=Math.max(...available)}
 return root.VTDHistory.rowsAt(data,view,round);
}
function row(data,view,name,round=null){return rows(data,view,round).find(x=>view==='pairs'?key(x.player)===key(name):x.player===name)}
function rank(data,view,name,round=null){return root.VTDHistory.ranked(rows(data,view,round),view,data).find(x=>view==='pairs'?key(x.player)===key(name):x.player===name)?.rank??null}
function pairPower(data,pair,round=null){const p=row(data,'pairs',pair,round);if(p)return {rating:p.rating,fallback:false};const values=members(pair).map(n=>row(data,'doublesPlayers',n,round)?.rating);return {rating:values.length===2&&values.every(Number.isFinite)?Math.round(avg(values)):null,fallback:true}}
function matches(data,name,kind='singles',through=null){const isPair=kind==='pairs',double=kind!=='singles',result=[];
 for(const group of data.results||[])for(const f of group.fixtures||[]){const round=Number(f.round??group.round);if(through!=null&&round>through)continue;
  for(const r of f.rubbers||[]){if((r.type==='Doubles')!==double||!r.winner||r.valid_for_rating===false||/ret|forfeit|walkover|unfinished/i.test(r.score||'')||r.status&&r.status!=='Completed')continue;
   const home=isPair?key(r.home)===key(name):members(r.home).includes(name),away=isPair?key(r.away)===key(name):members(r.away).includes(name);if(!home&&!away)continue;
   const own=home?r.home:r.away,opp=home?r.away:r.home,won=key(r.winner)===key(own),sets=Scores.parse(r.score,{outcomeCode:Scores.outcomeCode(data,r.type)});if(!sets.length)continue;
   const gf=sets.filter(x=>!x.mt).reduce((s,x)=>s+(home?x.h:x.a),0),ga=sets.filter(x=>!x.mt).reduce((s,x)=>s+(home?x.a:x.h),0),pre=round-1;
   const oppPower=double?pairPower(data,opp,pre).rating:row(data,'singles',opp,pre)?.rating??(data.meta?.ratingCentre??1500),ownPower=double?pairPower(data,own,pre).rating:row(data,'singles',name,pre)?.rating??(data.meta?.ratingCentre??1500);
   const currentOpp=double?pairPower(data,opp,through).rating:row(data,'singles',opp,through)?.rating,currentOwn=double?pairPower(data,own,through).rating:row(data,'singles',name,through)?.rating;
   const gap=(oppPower??(data.meta?.ratingCentre??1500))-(ownPower??(data.meta?.ratingCentre??1500)),higher=gap?gap>0:(currentOpp??(data.meta?.ratingCentre??1500))!==(currentOwn??(data.meta?.ratingCentre??1500))?currentOpp>currentOwn:(double?key(opp):opp).localeCompare(double?key(own):name)<0;
   const opponent=double?pairPower(data,opp,through):{rating:currentOpp,fallback:false};
   const side=home?'home':'away',flags=r[side+'Emergencies'];
   const emergencyFlag=Array.isArray(flags)&&flags.length?(isPair?flags.some(Boolean):flags[members(own).indexOf(name)]):null;
   const emergency=Boolean(emergencyFlag??r[side+'Emergency']);
   result.push({round,date:f.date||group.date,fixtureId:f.fixtureId,opp,partner:double?members(own).find(n=>n!==name):null,pair:key(own),won,gf,ga,score:home?Scores.format(sets):Scores.flip(Scores.format(sets)),sets:sets.map(s=>home?{...s}:{...s,h:s.a,a:s.h,winner:s.winner==='home'?'away':s.winner==='away'?'home':null}),multiSet:sets.filter(s=>!s.mt).length>1,oppRating:opponent.rating,fallback:opponent.fallback,preOpponent:oppPower??(data.meta?.ratingCentre??1500),preOwn:ownPower??(data.meta?.ratingCentre??1500),gap,higher,position:Number(String(r.position).match(/\d+/)?.[0])||1,team:home?f.home:f.away,emergency,performance:Math.round((oppPower??(data.meta?.ratingCentre??1500))+(data.meta?.ratingProbabilityScale||450)*Math.log((gf+.5)/(ga+.5))),close:data.format==='rubbers'?sets.length>=3||sets.some(x=>x.mt):Math.abs(gf-ga)<=2});
  }
 }return result.sort((a,b)=>a.round-b.round||a.position-b.position);
}
function performanceBands(data,view,list,round=null){
 const base=root.VTDLayoutModel.bands(list);
 const order=base.bounds.map((_,i)=>'b'+i),names=base.names.slice(),bounds=base.bounds.slice();
 const qualifications=new Map();
 const ranked=list.filter(entry=>Number.isFinite(entry.rating));
 const label=name=>view==='pairs'?key(name):name;
 const powers=new Map(ranked.map(entry=>[label(entry.player),entry.rating]));
 const zenithPower=3050;
 const highElite=Math.ceil(base.cuts[1]+(base.cuts[0]-1-base.cuts[1])*2/3);
 const basementPower=Math.floor(base.median-2*base.spread);
 const basementMatches=6,basementWinShare=.125,basementGameShare=.22;
 const discipline=view==='overall'?'singles':view;
 const opponentPower=match=>{
  if(view!=='doublesPlayers')return powers.get(label(match.opp));
  const ratings=members(match.opp).map(p=>powers.get(p));
  return ratings.length===2&&ratings.every(Number.isFinite)?avg(ratings):null;
 };
 for(const entry of ranked){
  const id=label(entry.player),ordinary=base.classFor(entry.rating);
  if(entry.rating>=zenithPower&&(ordinary==='b0'||ordinary==='b1')){
   const bestWin=matches(data,entry.player,discipline,round).filter(match=>match.won)
    .map(match=>({match,power:opponentPower(match)}))
    .filter(win=>Number.isFinite(win.power)&&win.power>=highElite)
    .sort((a,b)=>b.power-a.power||b.match.round-a.match.round)[0];
   if(bestWin)qualifications.set(id,{band:'b18',minimumPower:zenithPower,opponentMinimum:highElite,
    opponent:bestWin.match.opp,opponentPower:bestWin.power,score:bestWin.match.score,round:bestWin.match.round});
  }
  if(ordinary!=='b7'||!((entry.matches??entry.s?.matches)>=basementMatches))continue;
  const record=matches(data,entry.player,discipline,round);
  const wins=record.filter(match=>match.won).length;
  if(record.length<basementMatches||wins/record.length>basementWinShare)continue;
  const gamesWon=record.reduce((count,match)=>count+match.gf,0);
  const gamesLost=record.reduce((count,match)=>count+match.ga,0);
  const gamesPlayed=gamesWon+gamesLost;
  const gameShare=gamesWon/gamesPlayed, scorelineRoute=wins===0&&gameShare<=.10;
  if(gamesPlayed>0&&(scorelineRoute||(ordinary==='b7'&&entry.rating<=basementPower&&gameShare<=basementGameShare)))qualifications.set(id,{band:'b19',
   maximumPower:basementPower,scorelineRoute,wins,losses:record.length-wins,gamesWon,gamesPlayed});
 }
 // basement is a qualifying bottom tail. A lower-rated ordinary player keeps
 // higher-rated candidates in Foundational until the ordering is consistent.
 const foundational=ranked.filter(entry=>base.classFor(entry.rating)==='b7'&&qualifications.get(label(entry.player))?.band!=='b19');
 const lowestFoundational=Math.min(...foundational.map(entry=>entry.rating));
 for(const entry of ranked){
  if(qualifications.get(label(entry.player))?.band==='b19'&&entry.rating>lowestFoundational)qualifications.delete(label(entry.player));
 }
 const active=new Set([...qualifications.values()].map(result=>result.band));
 if(active.has('b18')){order.unshift('b18');names[18]='Zenith';bounds[18]='';}
 if(active.has('b19')){order.push('b19');names[19]='Basement';bounds[19]='';}
 const qualificationForEntry=entry=>qualifications.get(label(entry.player));
 return {...base,names,bounds,order,qualificationForEntry,classForEntry:entry=>qualificationForEntry(entry)?.band||base.classFor(entry.rating)};
}
function contextData(data,round=null){if(round==null)return data;const filter=groups=>(groups||[]).filter(g=>Number(g.round)<=round);return {...data,singles:rows(data,'singles',round),doubles:rows(data,'pairs',round),doublesIndividuals:rows(data,'doublesPlayers',round),results:filter(data.results),upcomingFixtures:filter(data.upcomingFixtures),teamOrderEvidence:{},playerInsights:{}}}
function schedule(data,round=null,showProvisional=false){
 const scheduleRows=rows(data,'singles',round).map(entry=>{
  const provisional=!root.VTDHistory.qualified(entry,'singles',data);
  const ratings=matches(data,entry.player,'singles',round)
   .map(match=>row(data,'singles',match.opp,round)?.rating).filter(Number.isFinite);
  return {...entry,averageOpponent:ratings.length?Math.round(avg(ratings)):null,matches:ratings.length,provisional};
 }).filter(entry=>entry.averageOpponent!=null)
  .sort((a,b)=>b.averageOpponent-a.averageOpponent||a.player.localeCompare(b.player));
 const total=scheduleRows.filter(entry=>!entry.provisional).length;
 let rank=0;
 return scheduleRows.filter(entry=>showProvisional||!entry.provisional)
  .map(entry=>({...entry,rank:entry.provisional?null:++rank,total}));
}
function history(data,view,name,through=null){return (data.ratingHistory?.rounds||[]).filter(x=>through==null||x.round<=through).flatMap(x=>{const r=row(data,view,name,x.round);return r?[{round:x.round,rating:r.rating,rank:rank(data,view,name,x.round)}]:[]})}
function pressure(ms){
 const record=items=>({wins:items.filter(x=>x.won).length,losses:items.filter(x=>!x.won).length,total:items.length});
 const sets=ms.flatMap(m=>(m.sets||[]).map(s=>({...s,match:m}))),ordinary=sets.filter(s=>!s.mt),deciders=sets.filter(s=>s.mt),setRecord=items=>record(items.map(s=>({won:s.winner==='home'})));
 const close=ordinary.filter(s=>[6,7,8,9,10,11].includes(Math.max(s.h,s.a))&&Math.abs(s.h-s.a)<=2),tb=ordinary.filter(s=>Math.abs(s.h-s.a)===1&&Math.min(s.h,s.a)>=6),rubbers=ms.filter(m=>m.multiSet),firstLost=rubbers.filter(m=>m.sets[0].winner==='away'),firstWon=rubbers.filter(m=>m.sets[0].winner==='home'),straight=rubbers.filter(m=>m.sets.length===2);
 return {matches:ms.length,fromFiveAll:setRecord(ordinary.filter(s=>Math.max(s.h,s.a)===7&&[5,6].includes(Math.min(s.h,s.a))||Math.max(s.h,s.a)===6&&Math.min(s.h,s.a)===5)),closeSets:setRecord(close),setTiebreaks:setRecord(tb),matchTiebreaks:setRecord(deciders),unknownTiebreaks:deciders.filter(s=>s.unknown).length,afterFirstLost:record(firstLost),afterFirstWon:record(firstWon),straightSets:record(straight),decidingMatches:record(rubbers.filter(m=>m.sets.length>=3)),rubbers:rubbers.length};
}
function discipline(data,pair=false){return pair?'pairs':Scores.doublesOnly(data)?'doublesPlayers':'singles'}
const api={performanceBands,pressure,doublesOnly:Scores.doublesOnly,discipline,key,members,rows,row,rank,pairPower,matches,contextData,schedule,history};root.VTDLabModel=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
