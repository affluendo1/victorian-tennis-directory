(function(root){'use strict';
const M=root.BRTARM4||(typeof require==='function'?require('./rm4'):null),Layout=root.BRTALayoutModel||(typeof require==='function'?require('./layout-model'):null),Scores=root.BRTAScores||(typeof require==='function'?require('./score-formats'):null);
const avg=a=>a.reduce((n,v)=>n+v,0)/(a.length||1),sort=rows=>rows.sort((a,b)=>b.rating-a.rating||a.player.localeCompare(b.player));
function prepare(data){const rules=data.meta?.customRules||data.meta?.competition_rules;return Layout.observations(data).map(m=>({...m,...(rules?.[m.type==='Singles'?'singlesFormat':'doublesFormat']?{formatRules:rules[m.type==='Singles'?'singlesFormat':'doublesFormat']}:{}),target:rules?(m.type==='Singles'?rules.setTarget:rules.doublesTarget||rules.setTarget):data.format==='rubbers'&&m.type==='Doubles'?8:6,green:!!data.greenBall,bestOf:rules?rules[m.type==='Singles'?'singlesBestOf':'doublesBestOf']||1:m.events.length>1?3:1,matchTiebreak:m.events.length===3?!!m.events[2].mt:rules?.matchTiebreak!==false})).filter(m=>m.home.length===(m.type==='Singles'?1:2)&&m.away.length===m.home.length)}
function dated(matches){const reference=matches.map(m=>m.date).filter(Boolean).sort().at(-1)||'2000-01-01';return matches.map(m=>({...m,date:m.date||reference}))}
function recalculate(data,model,bundle){const base=model==='RM4.2'?'RM4.2':model==='RM4a'?'RM4a':'RM4b',matches=prepare(data),copy=JSON.parse(JSON.stringify(data)),cache=new Map(),merge=(rows,fit)=>{const map=new Map(fit.map(r=>[r.player,r]));return sort((rows||[]).map(r=>map.has(r.player)?{...r,...map.get(r.player)}:r))};
 function calculate(subset){const key=subset.map(m=>m.fixtureId+':'+m.type+':'+m.position).join('|');if(cache.has(key))return cache.get(key);const ms=dated(subset),fit=M.fit(ms,base),pairs=M.fit(ms.filter(m=>m.type==='Doubles'),base,{pairs:true});const result={fit,pairs};cache.set(key,result);return result}
 function tables(subset,s,d,p){const {fit,pairs}=calculate(subset),dr=merge(d,fit.doubles),powers=new Map(dr.map(r=>[r.player,r.rating]));return{singles:merge(s,fit.singles),doublesPlayers:dr,pairs:merge(p,pairs.pairs).map(r=>{const individualAverage=Math.round(avg(r.player.split(' / ').map(p=>powers.get(p)||1500)));return{...r,individualAverage,pairEffect:r.rating-individualAverage}})}}
 copy.ratingHistory={...copy.ratingHistory,tables:{},players:{}};copy.doublesRatingHistory={...copy.doublesRatingHistory,tables:{}};
 for(const item of data.ratingHistory?.rounds||[]){const n=+item.round,d=data.doublesRatingHistory?.tables?.[n],r=tables(matches.filter(m=>m.round<=n),data.ratingHistory.tables?.[n],d?.doublesPlayers,d?.pairs);copy.ratingHistory.tables[n]=r.singles;copy.doublesRatingHistory.tables[n]={doublesPlayers:r.doublesPlayers,pairs:r.pairs};for(const p of r.singles)(copy.ratingHistory.players[p.player]??=[]).push([n,p.rating,p.se,p.matches,p.team])}
 const latest=tables(matches,data.singles,data.doublesIndividuals,data.doubles);copy.singles=latest.singles;copy.doublesIndividuals=latest.doublesPlayers;copy.doubles=latest.pairs;
 const ms=dated(matches),fits={[base]:calculate(matches).fit};if(model==='RM4.1 Ensemble'){for(const name of ['RM3','RM3b','RM4a'])fits[name]=M.fit(ms,name,{covariance:false});
 // freeze each pre-match day/round; no scorecard ordering or same-day leakage.
 for(const target of matches){if(!target.date)continue;const past=matches.filter(r=>r.date&&r.date<target.date&&r.round<target.round);if(new Set(past.map(r=>r.round)).size<3)continue;const f=calculate(past).fit;target.preProbability=M.sigmoid(bundle.baseAlpha*M.logit(M.win(M.gap(f,target),{target:target.target,green:target.green,bestOf:target.bestOf,matchTiebreak:target.matchTiebreak})))}}
 copy.rm4={model,base,fits,matches:matches.filter(m=>m.date),elo:M.elo(ms)};copy.meta={...copy.meta,modelChoice:model,ratingModel:base,predictionModel:model,ratingCentre:1500,ratingScale:450,ratingProbabilityScale:450,scoreSchema:2,needsScoreRefit:false};copy.note='Experimental '+model+'. Ratings are local to this section; RM4.1 uses RM4b ratings and a frozen prediction ensemble.';
 const sm=new Map(copy.singles.map(r=>[r.player,r]));copy.teams=(copy.teams||[]).map(t=>{const players=copy.singles.filter(r=>r.team===t.team);return{...t,avg:players.length?avg(players.map(r=>r.rating)):1500,best4:players.length?avg(players.slice(0,4).map(r=>r.rating)):1500}});
 copy.strengthOfSchedule=(copy.singles||[]).map(r=>{const opponents=matches.filter(m=>m.type==='Singles'&&(m.home.includes(r.player)||m.away.includes(r.player))).map(m=>sm.get(m.home.includes(r.player)?m.away[0]:m.home[0])?.rating).filter(Number.isFinite);return{player:r.player,team:r.team,matches:opponents.length,averageOpponent:Math.round(avg(opponents))}}).sort((a,b)=>b.averageOpponent-a.averageOpponent).map((r,i,a)=>({...r,rank:i+1,total:a.length}));for(const r of copy.singles){const s=copy.strengthOfSchedule.find(x=>x.player===r.player);Object.assign(r,{averageOpponent:s?.averageOpponent,scheduleRank:s?.rank,scheduleTotal:s?.total})}
 for(const team of Object.values(copy.teamOrderEvidence||{}))for(const p of team.players||[])if(sm.has(p.player))p.rating=sm.get(p.player).rating;
 // these source-generated diagnostics belong to RM3; omit stale claims under RM4.
 copy.resultsExpectation={players:[],matches:[],note:'RM3-only diagnostic; use the selected model in Prediction Centre.'};copy.playerInsights={};copy.matchupMatrix=null;copy.leader=null;if(copy.roundOverview){for(const key of ['topPerformance','biggestUpset','dominantWin','closestMatch'])copy.roundOverview[key]=null;const rounds=(copy.ratingHistory.rounds||[]).map(x=>+x.round).sort((a,b)=>a-b),now=rounds.at(-1),before=rounds.at(-2),prior=new Map((copy.ratingHistory.tables[before]||[]).map(r=>[r.player,r.rating])),moves=(copy.ratingHistory.tables[now]||[]).filter(r=>prior.has(r.player)).map(r=>({player:r.player,change:r.rating-prior.get(r.player)})).sort((a,b)=>b.change-a.change);if(copy.roundOverview.summary){copy.roundOverview.summary.topMover=moves[0]||null;copy.roundOverview.summary.biggestDrop=moves.at(-1)||null}}
 return copy;
}
function automatic(data,bundle,baselineEngine){
 const result=display(recalculate(data,'RM4.1 Ensemble',bundle));
 return {...result,meta:{...result.meta,modelChoice:'Automatic',automatic:true,ratingChoice:'RM4b',automaticPolicyVersion:2},note:'Automatic uses RM4.1 Ensemble.'};
}
function ascension(data,bundle){
 const copy=recalculate(data,'RM4.1 Ensemble',bundle);
 // transform each player's current and historical skill with the same deterministic joke signal.
 // work in display units so the lower limit remains 500 after display conversion.
 const { centre, probabilityScale } = policy('RM1000 Ascension');
 const score=(name,rating)=>{
   const skill=M.ascensionSkill(name,(rating-1500)/450);
   const power=centre+probabilityScale*skill;
   const bounded=power>=1000?power:500+500*Math.exp((power-1000)/500);
   return 1500+450*(Math.max(501,Math.round(bounded))-centre)/probabilityScale;
 };
 function apply(row){if(!row||typeof row.player!=='string'||!Number.isFinite(row.rating))return;const old=row.rating;row.rating=score(row.player,old);if(Number.isFinite(row.se)){row.lo=Math.max(1500+450*(500-centre)/probabilityScale,row.rating-Math.round(1.96*row.se));row.hi=row.rating+Math.round(1.96*row.se)}if(Number.isFinite(row.ratingChange))row.ratingChange=0}
 for(const rows of [copy.singles,copy.doublesIndividuals,copy.doubles,...Object.values(copy.ratingHistory?.tables||{}),...Object.values(copy.doublesRatingHistory?.tables||{}).flatMap(x=>[x.doublesPlayers,x.pairs])])if(Array.isArray(rows)){rows.forEach(apply);sort(rows)}
 for(const [name,list] of Object.entries(copy.ratingHistory?.players||{}))for(const point of list)if(Number.isFinite(point[1]))point[1]=score(name,point[1]);
 copy.meta={...copy.meta,predictionModel:'RM1000 Ascension',ratingModel:'RM1000 Ascension',noveltyModel:true};copy.note='RM 1000 Ascension. The pinnacle of mathematical achievement.';return copy;
}
const absolute=new Set(['rating','power','lo','hi','averageOpponent','individualAverage','singlesRating','doublesRating','overallRating','singlesPower','doublesPower','ratingAtTime','opponentRatingAtTime','winnerRating','loserRating','performance','avg','best4']);
const differences=new Set(['se','powerSe','singlesSe','doublesSe','overallSe','pairEffect','pairSynergy','ratingChange','change','dominanceGap','runnerUpGap']);
function policy(model='RM4.1 Ensemble'){
 const scales={RM1:375,RM2:275,RM3:435,RM3b:275,RM4a:1125,RM4b:765,'RM4.2':765,'RM4.1 Ensemble':765,'RM1000 Ascension':765,Automatic:765};
 if(/^(?:4\.2 Orchestra|4(?:foundation|melody|harmony|brass|woodwind|strings|percussion|choir)\.2)$/.test(model))return{centre:2000,probabilityScale:765};
 return {centre:(model.startsWith('RM4')||model==='RM1000 Ascension'||model==='Automatic')?2000:['RM1','RM2'].includes(model)?1000:1500,probabilityScale:scales[model]??435};
}
function display(data){const p=policy(data.meta?.predictionModel);return centre(data,p.centre,p.probabilityScale)}
function centre(data,value=2000,probabilityScale=null){
 const previous=data.meta?.ratingCentre??1500,target=probabilityScale??(data.meta?.predictionModel==='RM4.1 Ensemble'?765:data.meta?.predictionModel==='RM1'?400/Math.log(10):data.meta?.predictionModel==='RM2'?187.5:450),factor=target/(data.meta?.ratingProbabilityScale||450),copy=JSON.parse(JSON.stringify(data));
 const scaled=(v,absoluteValue)=>{const n=absoluteValue?value+factor*(v-previous):factor*v;return Number.isInteger(v)?Math.round(n):n};
 function walk(x,key=''){if(!x||typeof x!=='object'||key==='rm4'||key==='orchestra'||key==='meta')return;if(Array.isArray(x)){x.forEach(v=>walk(v));return}for(const [k,v]of Object.entries(x)){if(typeof v==='number'&&absolute.has(k))x[k]=scaled(v,true);else if(typeof v==='number'&&differences.has(k))x[k]=scaled(v,false);else walk(v,k)}}
 walk(copy);for(const list of Object.values(copy.ratingHistory?.players||{}))for(const point of list){point[1]=scaled(point[1],true);if(Number.isFinite(point[2]))point[2]=scaled(point[2],false)}
 copy.meta={...copy.meta,ratingCentre:value,ratingScale:(data.meta?.ratingScale||(data.rm4?450:600))*factor,ratingProbabilityScale:target};return copy;
}
const api={prepare,recalculate,centre,policy,display,automatic,ascension};root.BRTARM4Engine=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);

/* BRTA Power Ratings 9.9g */
