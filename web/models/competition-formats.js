/* explicit scoring contracts for future imports. observed scores never select rules. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.BRTACompetitionFormats=api})(typeof globalThis==='undefined'?this:globalThis,function(){'use strict';
const probability=x=>{if(!Number.isFinite(x)||x<0||x>1)throw Error('Probability must be between zero and one');return x};
function setRules(r){if(r?.kind&&r.kind!=='set')throw Error('Unsupported set kind');if(r&&Object.keys(r).some(k=>!['target','winBy','tiebreakAt','kind','fixedGames'].includes(k)))throw Error('Unsupported set rule field');if(!r||!Number.isInteger(r.target)||r.target<1||r.target>12||![1,2].includes(r.winBy))throw Error('Declare target games 1–12 and winBy 1 or 2');if(r.tiebreakAt!=null&&(!Number.isInteger(r.tiebreakAt)||r.tiebreakAt<r.target-1||r.tiebreakAt>r.target))throw Error('Unsupported tiebreak threshold');if(r.winBy===1&&r.tiebreakAt!=null)throw Error('First-to sets cannot also have a tiebreak');if(r.fixedGames!==undefined&&typeof r.fixedGames!=='boolean')throw Error('fixedGames must be boolean');if(r.fixedGames&&r.winBy!==1)throw Error('Fixed-game sets require winBy 1');if(r.fixedGames&&r.tiebreakAt!=null)throw Error('Fixed game count cannot have a set tiebreak');return{target:r.target,winBy:r.winBy,tiebreakAt:r.tiebreakAt??null,fixedGames:r.fixedGames===true}}
function rules(input) {
  if (input && Object.keys(input).some(key => !['mode', 'sets', 'regular', 'decider'].includes(key))) {
    throw Error('Unsupported match rule field');
  }
  if (!input || !['bestOf', 'fixedSets'].includes(input.mode) || !Number.isInteger(input.sets) ||
      input.sets < 1 || input.sets > 5 || (input.mode === 'bestOf' && input.sets % 2 !== 1)) {
    throw Error('Declare bestOf (1,3,5) or fixedSets (1–5)');
  }
  const regular = setRules(input.regular);
  if (regular.fixedGames && input.mode !== 'fixedSets') throw Error('Fixed-game drawn sets require fixedSets mode');

  const decidingRule = input.decider;
  let decider = null;
  if (decidingRule?.kind === 'matchTiebreak') {
    if (Object.keys(decidingRule).some(key => !['kind', 'target', 'countAsGame', 'recordedLoserGames'].includes(key))) {
      throw Error('Unsupported decider field');
    }
    const { target, recordedLoserGames } = decidingRule;
    const countAsGame = decidingRule.countAsGame === true;
    if (![7, 10].includes(target) || input.mode !== 'bestOf' || input.sets === 1) {
      throw Error('Unsupported deciding match tiebreak');
    }
    if (recordedLoserGames !== undefined &&
        (!Number.isInteger(recordedLoserGames) || recordedLoserGames < 0 || recordedLoserGames > 12 || countAsGame)) {
      throw Error('Declare one valid match tiebreak game total');
    }
    decider = { kind: 'matchTiebreak', target, countAsGame };
    if (recordedLoserGames !== undefined) decider.recordedLoserGames = recordedLoserGames;
  } else if (decidingRule) {
    decider = { ...setRules(decidingRule), kind: 'set' };
    if (decider.fixedGames) throw Error('A fixed-game decider is unsupported');
  }
  return { mode: input.mode, sets: input.sets, regular, decider };
}
function setDistribution(p,input,tiebreakProbability){p=probability(p);const r=setRules(input);if(r.fixedGames){const rows=[];let choose=1;for(let h=0;h<=r.target;h++){if(h)choose=choose*(r.target-h+1)/h;const a=r.target-h,draw=h===a;rows.push({homeGames:h,awayGames:a,homeWin:h>a,draw,homeSets:draw?.5:Number(h>a),awaySets:draw?.5:Number(a>h),probability:choose*p**h*(1-p)**a})}return rows}if(r.winBy===2&&r.tiebreakAt===null)throw Error('Advantage set has unbounded scores; use setWinProbability');if(r.tiebreakAt!=null)tiebreakProbability=probability(tiebreakProbability);const result=[];let states=new Map([['0:0',1]]);for(let step=0;states.size&&step<60;step++){const next=new Map();for(const [key,mass]of states){const [h,a]=key.split(':').map(Number);if(r.tiebreakAt!==null&&h===r.tiebreakAt&&a===r.tiebreakAt){for(const home of [true,false])result.push({homeGames:h+Number(home),awayGames:a+Number(!home),homeWin:home,homeSets:Number(home),awaySets:Number(!home),probability:mass*(home?tiebreakProbability:1-tiebreakProbability)});continue}for(const home of [true,false]){const x=h+Number(home),y=a+Number(!home),v=mass*(home?p:1-p);if(!v)continue;if(Math.max(x,y)>=r.target&&Math.abs(x-y)>=r.winBy)result.push({homeGames:x,awayGames:y,homeWin:home,homeSets:Number(home),awaySets:Number(!home),probability:v});else{const k=x+':'+y;next.set(k,(next.get(k)||0)+v)}}}states=next}return result}
function setWinProbability(p,input,tb){const r=setRules(input);p=probability(p);if(r.fixedGames||r.winBy!==2||r.tiebreakAt!==null)return setDistribution(p,r,tb).reduce((s,x)=>s+(x.homeWin?x.probability:0),0);const memo=new Map(),deuce=p*p/(p*p+(1-p)*(1-p));function go(h,a){if(Math.max(h,a)>=r.target&&Math.abs(h-a)>=2)return Number(h>a);if(h===a&&h>=r.target-1)return deuce;const key=h+':'+a;if(!memo.has(key))memo.set(key,p*go(h+1,a)+(1-p)*go(h,a+1));return memo.get(key)}return go(0,0)}
function matchDistribution(input,signals,{exactScorelines=false}={}){
 const r=rules(input),p=probability(signals.gameProbability),done=[];
 let active=[{homeSets:0,awaySets:0,homeGames:0,awayGames:0,score:'',probability:1}];
 for(let i=0;i<r.sets;i++){
  const next=new Map(),rr=i===r.sets-1&&r.decider||r.regular;
  let outcomes;
  if(rr.kind==='matchTiebreak'){
   const t=probability(signals.matchTiebreakProbability);
   const games = rr.recordedLoserGames ?? 0;
   const countsWinnerGame = rr.countAsGame || rr.recordedLoserGames !== undefined;
   outcomes=[true,false].map(home=>({score:home?'[TB W]':'[TB L]',homeSets:Number(home),awaySets:Number(!home),
     homeGames:games+Number(countsWinnerGame&&home),awayGames:games+Number(countsWinnerGame&&!home),probability:home?t:1-t}));
  }else outcomes=setDistribution(p,rr,signals.setTiebreakProbability);
  for(const state of active)for(const x of outcomes){
   const mass=state.probability*x.probability;
   if(!mass)continue;
   const score=x.score||x.homeGames+'-'+x.awayGames;
   const row={homeSets:state.homeSets+x.homeSets,awaySets:state.awaySets+x.awaySets,
     homeGames:state.homeGames+x.homeGames,awayGames:state.awayGames+x.awayGames,
     score:state.score?state.score+' '+score:score,probability:mass};
   if(r.mode==='bestOf'&&Math.max(row.homeSets,row.awaySets)>r.sets/2||i===r.sets-1){
    done.push({...row,homeWin:row.homeSets>row.awaySets,draw:row.homeSets===row.awaySets});
   }else{
    const key=exactScorelines?row.score:[row.homeSets,row.awaySets,row.homeGames,row.awayGames].join(':');
    const prior=next.get(key);
    if(prior)prior.probability+=mass;
    else next.set(key,row);
   }
  }
  if(next.size>100000)throw Error('Score distribution exceeds supported state limit');
  active=[...next.values()];
 }
 return done;
}
function matchOutcome(input,signals){const r=rules(input);if(r.regular.fixedGames){const d=matchDistribution(r,signals);return{homeWin:d.filter(x=>x.homeWin).reduce((s,x)=>s+x.probability,0),awayWin:d.filter(x=>!x.homeWin&&!x.draw).reduce((s,x)=>s+x.probability,0),draw:d.filter(x=>x.draw).reduce((s,x)=>s+x.probability,0)}}const p=probability(signals.gameProbability),base=setWinProbability(p,r.regular,signals.setTiebreakProbability),memo=new Map();function go(h,a){if(r.mode==='bestOf'&&Math.max(h,a)>r.sets/2||h+a===r.sets)return{homeWin:Number(h>a),awayWin:Number(a>h),draw:Number(h===a)};const key=h+':'+a;if(memo.has(key))return memo.get(key);const final=h+a===r.sets-1&&r.decider,q=final?(final.kind==='matchTiebreak'?probability(signals.matchTiebreakProbability):setWinProbability(p,final,signals.setTiebreakProbability)):base,x=go(h+1,a),y=go(h,a+1),result=Object.fromEntries(['homeWin','awayWin','draw'].map(k=>[k,q*x[k]+(1-q)*y[k]]));memo.set(key,result);return result}return go(0,0)}
function validateScore(events,input){const r=rules(input);if(!Array.isArray(events)||!events.length||events.length>r.sets)return false;let h=0,a=0;for(let i=0;i<events.length;i++){if(r.mode==='bestOf'&&Math.max(h,a)>r.sets/2)return false;const e=events[i],rr=i===r.sets-1&&r.decider||r.regular;if(!Number.isInteger(e.h)||!Number.isInteger(e.a)||e.h<0||e.a<0||e.h===e.a&&!rr.fixedGames)return false;if(rr.kind==='matchTiebreak'){if(!e.mt||!(Math.max(e.h,e.a)===rr.target&&Math.min(e.h,e.a)<=rr.target-2||Math.max(e.h,e.a)>rr.target&&Math.abs(e.h-e.a)===2))return false}else{if(e.mt)return false;if(rr.fixedGames){if(e.h+e.a!==rr.target)return false}else{const high=Math.max(e.h,e.a),low=Math.min(e.h,e.a),tb=rr.tiebreakAt!=null&&high===rr.tiebreakAt+1&&low===rr.tiebreakAt,normal=rr.winBy===1?high===rr.target:high===rr.target&&low<=rr.target-2||high>rr.target&&high-low===2&&(rr.tiebreakAt==null||low<rr.tiebreakAt);if(!tb&&!normal)return false}}if(e.h===e.a){h+=.5;a+=.5}else if(e.h>e.a)h++;else a++}return r.mode==='fixedSets'?events.length===r.sets:Math.max(h,a)>r.sets/2}
function fixtureOutcome(matches,order=['rubbers','sets','games']){if(!Array.isArray(matches)||!matches.length||matches.length>12||!Array.isArray(order)||!order.length||new Set(order).size!==order.length||order.some(k=>!['rubbers','sets','games'].includes(k)))throw Error('Declare supported fixture matches and deciding order');let states=new Map([['0:0:0',1]]);for(const rows of matches){if(!Array.isArray(rows)||!rows.length||Math.abs(rows.reduce((s,x)=>s+x.probability,0)-1)>1e-8)throw Error('Match distributions must be normalized');const next=new Map();for(const [key,p]of states){const state=key.split(':').map(Number);for(const x of rows){probability(x.probability);if(!p||!x.probability)continue;if(![x.homeSets,x.awaySets,x.homeGames,x.awayGames].every(Number.isFinite))throw Error('Missing fixture score totals');const d=[x.homeSets===x.awaySets?0:x.homeSets>x.awaySets?1:-1,x.homeSets-x.awaySets,x.homeGames-x.awayGames],k=state.map((v,i)=>v+d[i]).join(':');next.set(k,(next.get(k)||0)+p*x.probability)}}if(next.size>100000)throw Error('Fixture state limit exceeded');states=next}const result={homeWin:0,awayWin:0,draw:0,assumption:'conditional independence of constituent matches'};for(const [key,p]of states){const state=key.split(':').map(Number),v=order.map(k=>state[['rubbers','sets','games'].indexOf(k)]).find(x=>x!==0)||0;result[v>0?'homeWin':v<0?'awayWin':'draw']+=p}return result}
function fixturePoints(matches,contract){if(!contract||!contract.order||!contract.points)throw Error('Declare fixture deciding order and points');const p=contract.points,keys=['winBonus','drawBonus','setPoint','rubberPoint','gamePoint'];if(keys.some(k=>!Number.isFinite(p[k])||p[k]<0)||Object.keys(p).some(k=>!keys.includes(k)))throw Error('Declare all additive points explicitly');const outcome=fixtureOutcome(matches.map(x=>[{...x,probability:1}]),contract.order);let home=p.winBonus*outcome.homeWin+p.drawBonus*outcome.draw,away=p.winBonus*outcome.awayWin+p.drawBonus*outcome.draw;for(const x of matches){home+=p.setPoint*x.homeSets+p.gamePoint*x.homeGames+p.rubberPoint*(x.homeSets===x.awaySets?.5:Number(x.homeSets>x.awaySets));away+=p.setPoint*x.awaySets+p.gamePoint*x.awayGames+p.rubberPoint*(x.homeSets===x.awaySets?.5:Number(x.awaySets>x.homeSets))}return{homePoints:home,awayPoints:away,...outcome}}
return{rules,setRules,setDistribution,setWinProbability,matchDistribution,matchOutcome,validateScore,fixtureOutcome,fixturePoints};});
/* BRTA Power Ratings 9.9g */
