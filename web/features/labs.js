let lab8Context=null,lab8GraphModes={},lab8Return=[];
const L8=window.BRTALabModel;
function lab823Pressure(single,double,pair){
 const groups=pair?[['Partnership',double]]:L8.doublesOnly(D)?[['Doubles',double]]:[['Singles',single],['Doubles',double]];
 const records=groups.filter(([,matches])=>matches.length).map(([label,matches])=>[label,L8.pressure(matches)]);
 const closeMetrics=[['Close sets (margin ≤ 2 games)','closeSets'],['Sets reaching 5–5','fromFiveAll'],['Set tiebreaks','setTiebreaks']];
 const rubberMetrics=[['Match tiebreaks','matchTiebreaks'],['After losing the first set','afterFirstLost'],
   ['After winning the first set','afterFirstWon'],['Straight sets','straightSets'],['Deciding matches','decidingMatches']];
 function card([label,key],stats){
   const r=stats[key];
   const rate=r.total?Math.round(100*r.wins/r.total):null;
   return '<li class="lab-analytics-card"><h5>'+label+'</h5>'+
     (rate==null?'<span class="lab-analytics-empty">No recorded results</span>':
       '<strong>'+rate+'%</strong><span>won · '+r.total+' played</span>'+
       '<div class="lab-analytics-bar" aria-hidden="true"><i style="width:'+rate+'%"></i></div>'+
       '<div class="lab-analytics-record"><span>'+r.wins+' won</span><span>'+r.losses+' lost</span></div>')+'</li>';
 }
 function panel(title,groups,metrics,note=''){
   const content=groups.map(([label,stats])=>'<div><h4>'+label+'</h4><ul>'+metrics.map(metric=>card(metric,stats)).join('')+'</ul>'+
     (metrics===rubberMetrics&&stats.unknownTiebreaks?'<p class="small-note">'+stats.unknownTiebreaks+' match tiebreak'+
       (stats.unknownTiebreaks===1?' has':'s have')+' a recorded outcome and no points score.</p>':'')+'</div>').join('');
   return '<details class="lab-analytics-panel"><summary>'+title+'</summary>'+
     (content?'<div class="lab-analytics-groups">'+content+'</div>':'<p class="small-note">No completed matches yet.</p>')+note+'</details>';
 }
 const rubbers=records.filter(([,stats])=>stats.rubbers);
 return '<section class="profile-section lab-section lab-analytics"><h3>Advanced analytics</h3>'+
   panel('Close sets & pressure',records,closeMetrics)+
   (rubbers.length?panel('Rubbers record',rubbers,rubberMetrics,
     '<p class="small-note">First-set records use completed multi-set matches.</p>'):'')+'</section>';
}
function lab8PairLink(pair,round=null,label=null){return '<button type="button" class="person pair-lab-link" data-eight-pair="'+esc(pair)+'" data-eight-round="'+(round??'')+'">'+esc(label||pair)+'</button>'}
function lab8Short(pair){return L8.members(pair).map(n=>{const parts=n.split(/\s+/);return parts[0]+(parts.length>1?' '+parts.slice(1).map(x=>x[0]+'.').join(''):'')}).join(' / ')}
function lab801PerformanceClass(m,kind){const c=lab8Context,round=c?.round??null,reference=kind==='singles'?L8.row(D,'singles',c?.name,round)?.rating:L8.pairPower(D,m.pair||c?.name,round).rating;if(reference==null||m.performance==null)return '';return m.performance>reference?'performance-above':m.performance<reference?'performance-below':''}
function lab8Rows(matches,kind='singles',gap=false){return '<div class="match-list lab8-matches">'+(matches.length?matches.map(m=>'<button type="button" class="match-row" data-match-id="'+esc(m.fixtureId)+'"><span class="match-round">'+esc(roundNumberHeading(m.round,true))+'</span><b class="match-score '+(m.won?'win':'loss')+'">'+(m.won?'W':'L')+' '+esc(m.score)+'</b><span class="match-opponent"><b>'+esc(kind==='singles'?m.opp:lab8Short(m.opp))+'</b>'+'<small>'+(gap?'At match: '+signed(m.gap,0)+' Power':(kind==='singles'?'Opponent':'Pair')+' '+(m.oppRating??'—')+(m.fallback?'*':''))+'</small>'+(m.partner&&kind==='doublesPlayers'?'<small>with <em>'+esc(m.partner)+'</em></small>':'')+'</span><span class="match-meta '+lab801PerformanceClass(m,kind)+'">Perf. '+(m.performance??'—')+'</span></button>').join(''):'<p class="small-note">No completed matches.</p>')+'</div>'}
function lab8Comparison(name, round){
 const series=[['Singles','singles'],['Individual doubles','doublesPlayers']].map(([label,view])=>({
   label,values:L8.history(D,view,name,round).filter(row=>Number.isFinite(row.rating))
 }));
 const all=series.flatMap(({values})=>values);
 if(!all.length)return '<p class="small-note">No singles or doubles rating history yet.</p>';
 const rounds=all.map(row=>row.round),ratings=all.map(row=>row.rating);
 const first=Math.min(...rounds),last=Math.max(...rounds),low=Math.min(...ratings),high=Math.max(...ratings);
 const x=round=>first===last?50:5+90*(round-first)/(last-first);
 const y=rating=>low===high?50:85-75*(rating-low)/(high-low);
 return '<svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Singles and individual doubles ratings by round">'+
   series.map(({values},index)=>values.length===1?'<circle class="lab-compare-'+index+'" cx="'+x(values[0].round)+'" cy="'+y(values[0].rating)+'" r="1.25"/>':
     values.length?'<path class="lab-compare-'+index+'" d="'+values.map((row,i)=>(i?' L':'M')+x(row.round)+','+y(row.rating)).join('')+'"/>':'').join('')+
   '</svg><div class="lab8-chart-labels"><span>R'+first+'</span><span>R'+last+'</span></div><div class="lab-compare-key">'+
   series.map(({label,values},index)=>'<span class="lab-compare-'+index+'">'+label+' · '+(values.at(-1)?.rating??'No history')+'</span>').join('')+'</div>';
}
function lab8Graph(view,name,title,round){
 const mode=lab8GraphModes[view]||'rating',hist=(view==='singles'&&auxiliaryPlayer(name)?auxiliaryCache.history.filter(x=>round==null||x[0]<=round).map(([round,rating])=>({round,rating})):L8.history(D,view,name,round)).filter(x=>x[mode]!=null),values=hist.map(x=>x[mode]),lo=Math.min(...values),hi=Math.max(...values),points=hist.map((x,i)=>[hist.length===1?50:5+90*i/(hist.length-1),hi===lo?50:mode==='rank'?10+75*(x[mode]-lo)/(hi-lo):85-75*(x[mode]-lo)/(hi-lo)]),smooth=localStorage.getItem('brta-rounded-graphs')==='1';
 let path=points.length?'M'+points[0].join(','):'';for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],mid=(a[0]+b[0])/2;path+=smooth?' C'+mid+','+a[1]+' '+mid+','+b[1]+' '+b.join(','):' L'+b.join(',')}
 return '<section class="lab8-graph '+(view==='overall'?'lab8-overall':'')+'" data-graph-view="'+view+'"><header><h3>'+title+'</h3><div class="lab801-graph-tabs" role="tablist" aria-label="'+title+' chart">'+[['rating','Rating'],['rank','Ranking'],...(view==='overall'?[['compare','Singles + doubles']]:[])].map(([value,label])=>'<button type="button" role="tab" aria-selected="'+(mode===value)+'" class="'+(mode===value?'selected':'')+'" data-eight-graph="'+view+'" data-graph-mode="'+value+'">'+label+'</button>').join('')+'</div></header>'+(view==='overall'?'<p class="small-note">Power '+(L8.row(D,view,name,round)?.rating??'—')+' – '+(L8.rank(D,view,name,round)?'#'+L8.rank(D,view,name,round):'Provisional')+'</p>':'')+(mode==='compare'?lab8Comparison(name,round):hist.length?'<svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="'+esc(title+' '+mode+' history')+'"><path d="'+path+'"/>'+(points.length===1?'<circle cx="'+points[0][0]+'" cy="'+points[0][1]+'" r="1.25"/>':'')+'</svg><div class="lab8-chart-labels">'+hist.map(x=>'<span>R'+x.round+'<b>'+(mode==='rank'?'#':'')+x[mode]+'</b></span>').join('')+'</div>':'<p class="small-note">No ranked history yet.</p>')+'</section>';
}
function eightRaise(el){const max=Math.max(100,...[...document.querySelectorAll('.overlay:not(.hidden)')].filter(o=>o!==el).map(o=>parseInt(getComputedStyle(o).zIndex)||0));el.style.zIndex=String(max+2)}
let lab8Focus;
function lab8Modal(title,html){lab8Focus=document.activeElement;let el=$('#lab8Overlay');if(!el){el=document.createElement('div');el.id='lab8Overlay';el.className='overlay hidden lab8-overlay';document.body.append(el)}el.innerHTML='<div class="overlay-backdrop" data-eight-back></div><section class="settings-sheet" role="dialog" aria-modal="true" aria-labelledby="lab8Title"><button class="button secondary" data-eight-back>← Back</button><h2 id="lab8Title">'+esc(title)+'</h2>'+html+'</section>';el.classList.remove('hidden');eightRaise(el);document.body.classList.add('modal-open');el.querySelector('button').focus()}
function lab8Highlights(matches){const wins=matches.filter(x=>x.won),best=[...wins].sort((a,b)=>(b.oppRating??-Infinity)-(a.oppRating??-Infinity))[0],perf=[...wins].sort((a,b)=>(b.performance??-Infinity)-(a.performance??-Infinity))[0];return '<div class="lab8-highlights">'+(best?profileHighlight('Best-rated win',best,'Opponent – '+(best.oppRating??'—')).replace(' · ',' – '):'<p class="small-note">No wins yet.</p>')+(perf?profileHighlight('Top performance win',perf,'Perf. '+(perf.performance??'—')).replace(' · ',' – '):'')+'</div>'}
function lab8TeamModel(team,round){const m=BRTATeamLab.build(L8.contextData(D,round),team);if(round!=null&&!D.meta?.is_custom){const position=p=>{const entries=Object.entries(p.slots),n=entries.reduce((s,[k,v])=>s+v,0);return n?entries.reduce((s,[k,v])=>s+Number(k)*v,0)/n:99};m.core.sort((a,b)=>position(a)-position(b)||a.name.localeCompare(b.name))}return m}
function lab8Hero(view,name,matches,team,round){const royal=view==='singles'&&auxiliaryPlayer(name)?auxiliaryCache:null,r=royal?.row||L8.row(D,view,name,round),rank=royal?null:L8.rank(D,view,name,round),wins=matches.filter(m=>m.won).length,label=view==='singles'?'Singles':view==='pairs'?'Pair':L8.doublesOnly(D)?'Player':'Individual doubles';let lineup='—';if(royal)lineup='#1';else if(view==='singles'){const model=lab8TeamModel(team,round),i=model.core.findIndex(p=>p.name===name);lineup=i>=0?'#'+(i+1):model.emergencies.some(p=>p.name===name)?'E':'—'}else if(matches.length){const count={};matches.forEach(m=>count[m.position]=(count[m.position]||0)+1);lineup='D'+Object.keys(count).sort((a,b)=>count[b]-count[a])[0]}
return '<section class="lab8-hero"><div class="lab8-power"><div><span>'+label+' Power</span><strong>'+(r?.rating??'—')+'</strong></div><div><span>Section rank</span><strong>'+(rank?'#'+rank:'—')+'</strong></div></div><div class="lab8-facts">'+profileMetric('Record',wins+'–'+(matches.length-wins))+'<button type="button" class="lab-metric" data-eight-lineup="'+esc(team)+'"><span>Lineup position</span><b>'+lineup+'</b></button></div>'+lab8Highlights(matches)+'</section>'}
function lab8Partners(name,round){const pairs=L8.rows(D,'pairs',round).filter(p=>L8.members(p.player).includes(name));return '<div class="lab8-partners">'+pairs.map(p=>{const ms=L8.matches(D,p.player,'pairs',round),position=ms.length?(ms.reduce((n,m)=>n+m.position,0)/ms.length).toFixed(1):'—';return '<div>'+lab8PairLink(p.player,round,[name,...L8.members(p.player).filter(n=>n!==name)].join(' / '))+'<span>'+p.rating+' – '+(p.wins??ms.filter(m=>m.won).length)+'–'+(p.losses??ms.filter(m=>!m.won).length)+' – D'+position+'</span></div>'}).join('')+'</div>'}
const labBandDescriptions={
 Apex:'Among the section’s strongest.',
 Elite:'Well above the section average.',
 Advanced:'Above the section’s main group.',
 Strong:'At the upper end of the main group.',
 'Middle Class':'Near the section midpoint.',
 Developing:'Below the section midpoint.',
 Struggling:'Toward the lower end of the section.',
 Foundational:'In the section’s lowest standard band.'
};
function labBandEvidence(evidence,rating,view){
 const tile=(label,value,target)=>'<div><span>'+esc(label)+'</span><b>'+esc(value)+'</b>'+(target?'<small>'+esc(target)+'</small>':'')+'</div>';
 if(evidence.band==='b18'){
  const {opponent,opponentPower,opponentMinimum,minimumPower,score,round}=evidence;
  const label=view==='doublesPlayers'?'Opposing pair average':view==='overall'?'Opponent Overall Power':'Opponent Power';
  return '<div class="lab-band-metrics">'+tile('Power',rating,'Minimum '+minimumPower)+tile(label,opponentPower,'Minimum '+opponentMinimum)+
   '</div><div class="lab-band-result"><b>W '+esc(score)+'</b> '+esc(opponent)+(Number.isFinite(round)?' · R'+esc(round):'')+'</div>';
 }
 const {maximumPower,scorelineRoute,wins,losses,gamesWon,gamesPlayed}=evidence;
 const share=100*gamesWon/gamesPlayed, limit=scorelineRoute?10:22;
 return '<div class="lab-band-metrics">'+tile('Record',wins+'–'+losses)+
  tile('Games won',gamesWon+' / '+gamesPlayed,share.toFixed(1)+'% · max '+limit+'%')+
  (scorelineRoute?'':tile('Power',rating,'Maximum '+maximumPower))+
  '</div><meter aria-label="Share of games won" min="0" max="100" value="'+share+'"></meter>'+
  '<p>'+(scorelineRoute?'Qualified after going winless over at least six matches and winning 10% or fewer of the games.':
    'Qualified through low section Power and a sustained low share of matches and games won.')+'</p>';
}
function labPerformanceBands(name,round,pair,doublesOnly){
 const views=pair?[['pairs','Partnership']]:doublesOnly?[['doublesPlayers','Doubles']]:
  D.meta?.singlesOnly?[['singles','Singles']]:[['singles','Singles'],['doublesPlayers','Individual doubles'],['overall','Overall']];
 const cards=views.flatMap(([view,label])=>{
  const rows=L8.rows(D,view,round),entry=rows.find(row=>pair?L8.key(row.player)===L8.key(name):row.player===name);
  if(!entry||!Number.isFinite(entry.rating))return [];
  const model=bandModel(rows,0,view,view,round),id=model.classForEntry?.(entry)??model.classFor(entry.rating);
  const index=Number(id.slice(1)),band=model.names[index];
  if(!band)return [];
  const evidence=model.qualificationForEntry?.(entry);
  return ['<article class="lab-performance-band band-key '+id+'"><div class="lab-band-top"><span>'+label+'</span><span>'+esc(entry.rating)+' Power</span></div>'+
   '<h4>'+esc(band)+'</h4>'+(evidence?'<div class="lab-band-evidence" aria-label="Qualification for '+esc(band)+'">'+labBandEvidence(evidence,entry.rating,view)+'</div>':
   '<p>'+esc(labBandDescriptions[band]||('Power range '+model.bounds[index]))+'</p>')+'</article>'];
 });
 return '<section class="profile-section lab-section lab-performance-bands"><h3>Performance bands</h3>'+
  (cards.length?'<div>'+cards.join('')+'</div>':'<p class="small-note">A section band is unavailable for this entry.</p>')+'</section>';
}
function lab8Open(name,round=null,pair=false){
 const royal=!pair&&auxiliaryPlayer(name)?auxiliaryCache:null;
 const doublesOnly=!royal&&L8.doublesOnly(D);lab8Context={name,round,pair};activeProfilePlayer=name;
 const single=pair?[]:royal?royal.matches.filter(m=>round==null||m.round<=round).map(m=>({...m,oppRating:m.opponentRating,gap:m.opponentRating-m.ratingAtTime,higher:m.opponentRating>m.ratingAtTime,sets:BRTAScores.parse(m.score),multiSet:true,close:Math.abs(m.gf-m.ga)<=2})):L8.matches(D,name,'singles',round),double=L8.matches(D,name,pair?'pairs':'doublesPlayers',round),view=L8.discipline(D,pair),primary=royal?.row||L8.row(D,view,name,round)||L8.row(D,'doublesPlayers',name,round),team=primary?.team||double.at(-1)?.team||single.at(-1)?.team||'',qualified=primary&&BRTAHistory.qualified(primary,primary===L8.row(D,'doublesPlayers',name,round)?'doublesPlayers':view),record=(pair||doublesOnly?double:single),wins=record.filter(m=>m.won).length;
 let html='<div class="profile-head lab-head"><div><div class="kicker">'+(pair?'DOUBLES PAIR LAB':'PLAYER LAB')+'</div><h2>'+esc(name)+'</h2><p>'+teamName(team)+' – '+esc(D.meta.section_label)+(round!=null?' – After Round '+round:'')+'</p></div><span class="confidence '+(qualified?'conf-high':'conf-low')+'"><b>'+(qualified?'Ranked':'Provisional')+'</b><small>'+wins+'–'+(record.length-wins)+' · ±'+(primary?.se??'—')+'</small></span></div>';
 if(!pair&&!doublesOnly)html+=lab8Hero('singles',name,single,team,round);
 html+=lab8Hero(pair?'pairs':'doublesPlayers',name,double,team,round);
 if(!pair)html+=lab8Partners(name,round);
 if(!D.meta?.is_archive)html+='<div class="lab8-graphs">'+(!pair&&!doublesOnly?lab8Graph('singles',name,'Singles',round):'')+lab8Graph(pair?'pairs':'doublesPlayers',name,pair?'Pair':doublesOnly?'Rating':'Individual doubles',round)+'</div>'+(!pair&&!doublesOnly?lab8Graph('overall',name,'Overall',round):'');
 const all=pair||doublesOnly?double:single,higher=all.filter(m=>m.higher),lower=all.filter(m=>!m.higher),rec=ms=>ms.filter(x=>x.won).length+'–'+ms.filter(x=>!x.won).length;
 const scheduleRows=!pair&&!doublesOnly?L8.schedule(D,round,true):[];
 const schedule=royal?.schedule||scheduleRows.find(row=>row.player===name&&!row.provisional);
 html+='<section class="profile-section lab-section"><h3>Match Insights</h3><div class="lab8-insights">'+(!pair&&!doublesOnly?profileSchedule(schedule,scheduleRows):'')+'<button class="lab-metric" data-eight-split="higher"><span>vs higher-rated</span><b>'+rec(higher)+'</b></button><button class="lab-metric" data-eight-split="lower"><span>vs lower-rated</span><b>'+rec(lower)+'</b></button>'+profileMetric(D.format==='rubbers'?'Deciding-set matches':'Close matches',all.filter(m=>m.close).length+'/'+all.length)+'</div>'+(!pair&&!doublesOnly?(royal?auxiliaryMatchupSection(royal):profileMatchupSection(name,single,round)):pair?lab8PairCompareSection(name,round):'')+'</section>';
 if(!pair){const days=royal?single:(D.results||[]).filter(g=>round==null||g.round<=round).flatMap(g=>g.fixtures||[]).filter(f=>(f.home===team||f.away===team)&&f.status!=='Scheduled'&&f.status!=='Bye'),appear=new Set([...single,...double].map(m=>m.fixtureId)).size,roleMatches=doublesOnly?double:single,positions=[...new Set(roleMatches.map(m=>m.position))].sort((a,b)=>a-b);html+='<section class="profile-section lab-section"><h3>Team role</h3><p>'+appear+'/'+days.length+' ties – '+(days.length?Math.round(100*appear/days.length):0)+'%</p><div class="table-wrap"><table><thead><tr><th>Position</th><th>Matches</th><th>W–L</th></tr></thead><tbody>'+positions.map(pos=>{const ms=roleMatches.filter(m=>m.position===pos);return '<tr><td>'+(doublesOnly?'D':'S')+pos+'</td><td>'+ms.length+'</td><td>'+rec(ms)+'</td></tr>'}).join('')+'</tbody></table></div></section><section class="profile-section lab-section"><h3>Partnerships</h3>'+lab8Partners(name,round)+'</section>'}
 if(royal)html+='<section class="profile-section lab-section"><h3>Season notes</h3><button class="button secondary" type="button" data-aux-backstory>See Backstory</button></section>';
 html+=lab823Pressure(single,double,pair);
 html+=labPerformanceBands(name,round,pair,doublesOnly);
 html+='<div class="profile-inline-explorer">'+(!pair?'<h3>Singles matches</h3>'+lab8Rows(single):'')+'<h3>Doubles matches</h3>'+lab8Rows(double,pair?'pairs':'doublesPlayers')+'</div>';
 $('#profileContent').innerHTML=html;$('#profileContent').classList.add('lab8');$('#profileOverlay').classList.remove('hidden');eightRaise($('#profileOverlay'));
 const explorer=$('#profileMatchExplorerContent');explorer.innerHTML='<div class="floating-explorer-head"><div class="kicker">MATCH EXPLORER</div><h3>'+(pair||doublesOnly?double.length+' doubles matches':single.length+' singles match'+(single.length===1?'':'es'))+'</h3></div>'+(!pair?lab8Rows(single):'')+(pair?'':'<h3>'+double.length+' doubles match'+(double.length===1?'':'es')+'</h3>')+lab8Rows(double,pair?'pairs':'doublesPlayers')+'';$('#profileMatchExplorer').classList.remove('hidden');document.body.classList.add('modal-open');lab801Order(single,double,pair);
 if(!pair)rainbowPlayerHeading();
 if(royal)lab8Context.royalMatches=single;
}
const originalSinglesProfile=openProfile,originalSinglesHistory=openHistoricalProfile;
openProfile=function(name){
 if(!D.meta?.singlesOnly)return lab8Open(name);
 originalSinglesProfile(name);
 if(L8.row(D,'singles',name))$('#profileContent').insertAdjacentHTML('beforeend',labPerformanceBands(name,null,false,false));
};
openHistoricalProfile=(name,round)=>{
 if(!D.meta?.singlesOnly)return lab8Open(name,Number(round));
 const snapshot=historicalSnapshot(name,round);
 if(!snapshot)return;
 originalSinglesHistory(name,round);
 $('#profileContent').insertAdjacentHTML('beforeend',labPerformanceBands(name,Number(snapshot[0]),false,false));
};
function lab8Split(tab){const {name,round,pair}=lab8Context,kind=L8.discipline(D,pair),ms=(lab8Context.royalMatches||L8.matches(D,name,kind,round)).filter(m=>m.higher===(tab==='higher'));lab8Modal('Opponent ratings','<div class="segmented"><button data-eight-split="higher" class="'+(tab==='higher'?'selected':'')+'">Higher-rated</button><button data-eight-split="lower" class="'+(tab==='lower'?'selected':'')+'">Lower-rated</button></div>'+lab8Rows(ms,kind,true))}
openSchedule=function(){
 const round=lab8Context?.round??null, all=L8.schedule(D,round,true);
 function draw(show){
  let lastBand='';
  const rows=(show?all:all.filter(row=>!row.provisional)).map(row=>{
   const band=scheduleBand(row.averageOpponent,all),divider=band===lastBand?'':scheduleDivider(band);
   lastBand=band;
   const player=round?'<button class="person" data-history-player="'+esc(row.player)+'" data-history-round="'+round+'">'+esc(row.player)+'</button>':personButton(row.player);
   return divider+'<tr class="'+(row.provisional?'provisional':'')+'"><td>'+(row.rank??'—')+'</td><td>'+player+
    (row.provisional?' <small>Provisional</small>':'')+'</td><td>'+teamName(row.team)+'</td><td>'+row.averageOpponent+'</td><td>'+row.matches+'</td></tr>';
  }).join('');
  $('#sosContent').innerHTML='<div class="overlay-title"><h2>Strength of schedule</h2><p>Average opponent Power through '+
   (round?'Round '+round:'the latest results')+'.</p></div><label><input type="checkbox" data-eight-sos '+
   (show?'checked':'')+'> Show provisional entries</label><div class="table-wrap"><table class="schedule-table"><thead><tr><th>#</th><th>Player</th><th>Team</th><th>Opponent Power</th><th>Matches</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
  $('#sosContent [data-eight-sos]').onchange=e=>draw(e.target.checked);
 }
 draw(false);
 $('#sosOverlay').classList.remove('hidden');
 eightRaise($('#sosOverlay'));
 document.body.classList.add('modal-open');
};
document.addEventListener('click',e=>{const synthetic=e.target.closest('[data-match-id]');if(synthetic&&lab8Context?.royalMatches&&auxiliaryPlayer(lab8Context.name)){const match=lab8Context.royalMatches.find(m=>m.fixtureId===synthetic.dataset.matchId);if(match){e.preventDefault();e.stopImmediatePropagation();openAuxiliaryMatch(match);return}}const pair=e.target.closest('[data-eight-pair]');if(pair){e.preventDefault();e.stopImmediatePropagation();lab8Open(pair.dataset.eightPair,pair.dataset.eightRound?Number(pair.dataset.eightRound):null,true);return}const back=e.target.closest('[data-eight-back]');if(back){close('#lab8Overlay');lab8Focus?.focus?.({preventScroll:true});return}const graph=e.target.closest('[data-eight-graph]');if(graph&&lab8Context){const view=graph.dataset.eightGraph,mode=graph.dataset.graphMode;if(lab8GraphModes[view]===mode||(mode==='rating'&&!lab8GraphModes[view]))return;lab8GraphModes[view]=mode;const {name,round}=lab8Context,card=graph.closest('.lab8-graph'),title=card.querySelector('h3').textContent;card.outerHTML=lab8Graph(view,name,title,round);$('#profileContent [data-graph-view="'+view+'"] [data-graph-mode="'+mode+'"]').focus({preventScroll:true});return}const split=e.target.closest('[data-eight-split]');if(split){lab8Split(split.dataset.eightSplit);return}const lineup=e.target.closest('[data-eight-lineup]');if(lineup){const m=lab8TeamModel(lineup.dataset.eightLineup,lab8Context?.round);lab8Modal(lineup.dataset.eightLineup,'<div class="lab8-lineup">'+[...m.core.map((p,i)=>({p,n:'#'+(i+1)})),...m.emergencies.filter(p=>!m.core.some(c=>c.name===p.name)).map(p=>({p,n:'E'}))].map(({p,n})=>'<p class="'+(p.name===lab8Context?.name?'lab8-selected':'')+'">'+n+' – '+esc(p.name)+'</p>').join('')+'</div>');return}},true);
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;const overlays=['#lab8Overlay','#sosOverlay','#resultOverlay'].map(s=>$(s)).filter(o=>o&&!o.classList.contains('hidden')).sort((a,b)=>(parseInt(b.style.zIndex)||0)-(parseInt(a.style.zIndex)||0));if(overlays.length){e.preventDefault();e.stopImmediatePropagation();close('#'+overlays[0].id)}},true);
function lab8PairComparison(name,opponent,round){const a=L8.row(D,'pairs',name,round),b=L8.row(D,'pairs',opponent,round);if(!a||!b)return '<p class="small-note">No comparable pair rating.</p>';const ms=L8.matches(D,name,'pairs',round).filter(m=>L8.key(m.opp)===L8.key(opponent)),wins=ms.filter(m=>m.won).length,p=BRTAPrediction.gameProbability(a.rating,b.rating,D.meta?.ratingProbabilityScale||450),rules=D.meta?.customRules,dist=BRTAPrediction.matchDistribution(p,{bestOf:rules?.doublesBestOf||1,targetGames:rules?.doublesTarget??(D.format==='rubbers'?8:6)}),chance=dist.filter(x=>x.homeWin).reduce((n,x)=>n+x.probability,0);return '<div class="lab-matchup-result">'+profileMetric('Projected win chance',Math.round(chance*100)+'%')+profileMetric('Power gap',signed(a.rating-b.rating,0))+profileMetric('Past meetings',wins+'–'+(ms.length-wins))+'</div>'}
function lab8PairCompareSection(name,round){const opponents=L8.rows(D,'pairs',round).filter(p=>L8.key(p.player)!==L8.key(name));return opponents.length?'<div class="lab-matchup"><label class="lab-matchup-label">Compare with<select data-eight-pair-opponent>'+opponents.map(p=>'<option value="'+esc(p.player)+'">'+esc(p.player)+' – '+p.rating+'</option>').join('')+'</select></label><div data-eight-pair-comparison>'+lab8PairComparison(name,opponents[0].player,round)+'</div></div>':''}
document.addEventListener('change',e=>{if(e.target.matches('[data-eight-pair-opponent]')&&lab8Context)$('#profileContent [data-eight-pair-comparison]').innerHTML=lab8PairComparison(lab8Context.name,e.target.value,lab8Context.round)});

let lab801PairSource,lab801PairTeams=new Map();
function lab8OrderedNames(pair,team,lead=null){const names=L8.members(pair);if(lead)return [lead,...names.filter(n=>n!==lead)];if(lab801PairSource!==D){lab801PairSource=D;lab801PairTeams.clear()}if(!lab801PairTeams.has(team)){const m=BRTATeamLab.build(D,team);lab801PairTeams.set(team,[...m.core,...m.emergencies.filter(p=>!m.core.includes(p))].map(p=>p.name))}const list=lab801PairTeams.get(team);return names.sort((a,b)=>(list.indexOf(a)<0?999:list.indexOf(a))-(list.indexOf(b)<0?999:list.indexOf(b))||a.localeCompare(b))}
function lab801Order(single,double,pair){const first=localStorage.getItem('brta-discipline-order')||'doubles',content=$('#profileContent'),heroes=[...content.querySelectorAll('.lab8-hero')],anchor=heroes.at(-1)?.nextSibling;heroes.sort((a,b)=>Number(a.textContent.startsWith('Singles')!==(first==='singles'))-Number(b.textContent.startsWith('Singles')!==(first==='singles'))).forEach(h=>content.insertBefore(h,anchor));const graphs=content.querySelector('.lab8-graphs');if(graphs)[...graphs.children].sort((a,b)=>Number(a.querySelector('h3').textContent==='Singles'!==(first==='singles'))-Number(b.querySelector('h3').textContent==='Singles'!==(first==='singles'))).forEach(g=>graphs.append(g));const block=(kind,ms)=>'<section><h3>'+ms.length+' '+(L8.doublesOnly(D)?'':kind+' ')+'match'+(ms.length===1?'':'es')+'</h3>'+lab8Rows(ms,kind==='singles'?'singles':pair?'pairs':'doublesPlayers')+'</section>',blocks={singles:pair||L8.doublesOnly(D)?'':block('singles',single),doubles:block('doubles',double)},html=(first==='singles'?blocks.singles+blocks.doubles:blocks.doubles+blocks.singles)+'<p class="small-note">* Missing Pair Power uses the two individual doubles ratings’ average. Perf. uses pre-match ratings.</p>';$('#profileMatchExplorerContent').innerHTML='<div class="kicker">MATCH EXPLORER</div>'+html;content.querySelector('.profile-inline-explorer').innerHTML=html;}

/* BRTA Power Ratings 9.9g */
