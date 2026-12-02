(function(root){'use strict';
 const members=v=>String(v||'').split(/\s*\/\s*/).filter(Boolean),slot=r=>(Number(String(r.position||'').match(/\d+/)?.[0])||1)-1;
 function rules(data){const r=data.meta?.customRules||data.meta?.competition_rules;return r?{singles:r.singlesSlots,doubles:r.doublesSlots,players:r.playersPerTeam??Math.max(r.singlesSlots,2),maxPlayers:r.maxPlayersPerTeam}:data.format==='rubbers'?{singles:2,doubles:1,players:2}:{singles:4,doubles:2,players:4}}
 function pairPositions(rules,count){
  if(rules.singlesSlots===3&&rules.doublesSlots===3&&count===3)return [[1,2],[0,2],[0,1]];
  if(rules.singlesSlots===0&&rules.doublesSlots===6&&count===4)return [[0,1],[2,3],[0,2],[1,3],[0,3],[1,2]];
  if(rules.singlesSlots===0&&rules.doublesSlots===4&&count===4)return [[0,1],[2,3],[0,2],[1,3]];
  return Array.from({length:rules.doublesSlots},(_,i)=>[2*i%count,(2*i+1)%count]);
 }
 function configurations(data,team,beforeRound=null){const format=rules(data),groups=new Map();for(const g of data.results||[]){if(beforeRound!=null&&Number(g.round)>=Number(beforeRound))continue;for(const f of g.fixtures||[]){if(f.home!==team&&f.away!==team||['Scheduled','Bye','Wash Out','Missing Result'].includes(f.status))continue;const side=f.home===team?'home':'away',singles=Array(format.singles).fill(null),pairs=Array(format.doubles).fill(null);for(const r of f.rubbers||[]){const i=slot(r),names=members(r[side]);if(r.type==='Singles'&&i<singles.length&&names.length===1)singles[i]=names[0];if(r.type==='Doubles'&&i<pairs.length&&names.length===2&&names[0]!==names[1])pairs[i]=names.slice().sort((a,b)=>a.localeCompare(b))}if(singles.some(x=>!x)||pairs.some(x=>!x)||!singles.length&&!pairs.length)continue;const players=[...new Set([...singles,...pairs.flat()])];if(players.length<format.players||players.length>(format.maxPlayers??format.players)||new Set(singles).size!==singles.length)continue;const key=JSON.stringify([singles,pairs]);if(!groups.has(key))groups.set(key,{key,team,singles,doubles:pairs,players,appearances:[]});groups.get(key).appearances.push({round:Number(g.round),label:g.label||'Round '+g.round,fixtureId:f.fixtureId,date:f.date||g.date})}}return [...groups.values()].map(g=>({...g,count:g.appearances.length,appearances:g.appearances.sort((a,b)=>a.round-b.round),latest:Math.max(...g.appearances.map(a=>a.round))})).sort((a,b)=>b.count-a.count||b.latest-a.latest||a.key.localeCompare(b.key))}
 function side(lineup){return{draft:lineup.players.slice(),singles:lineup.singles.slice(),doubles:lineup.doubles.map(p=>p.slice()),manualOrder:true,manualPairs:true}}
 const api={rules,pairPositions,configurations,side};root.BRTALineups=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
/* BRTA Power Ratings 9.9g */
