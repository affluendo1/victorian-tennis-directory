/* optional ratings presentation. loaded after the ordinary labs and preferences. */
(function(){
 'use strict';
 const originalModel=window.BRTAOrthography,analysisCache=new Map(),model={...originalModel,analyse:name=>{if(!analysisCache.has(name))analysisCache.set(name,originalModel.analyse(name));return analysisCache.get(name)},analysePair:name=>{const key='pair:'+name;if(!analysisCache.has(key))analysisCache.set(key,originalModel.analysePair(name));return analysisCache.get(key)}},key='orthographic',pairKey='orthographicPairs',overallKey='orthographicOverall';
 const isOverall=()=>ratingView===overallKey;ratingInfo[overallKey]=['BETTER overall','An equal blend of Ultra and singles Power.'];let overallRevealed=false,labRows=[];
 ratingInfo[pairKey]=['BETTER doubles pairs','Two names. One combined score.'];
 const isPair=()=>ratingView===pairKey;
 const tableAnalysis=originalModel.createSummaryScorer(),rankCache=new WeakMap();let visibleLimit=150,visibleSignature='';
 let pairRevealed=false,revealed=false,revealing=false,labFocus=null,labAnalysis=null;
 ratingInfo[key]=['BETTER singles','RM3ultra — finally, a rating that reads the name.'];
 function pick(view=key){if(!auxiliaryEnabled()||revealing)return;ratingView=view;cancelAuxiliaryReveal();$$('#ratingTabs .subtab').forEach(b=>b.classList.toggle('active',b.dataset.rating===view));renderRatings()}
 async function reveal(pair=false,overall=false){

  if((overall?overallRevealed:pair?pairRevealed:revealed)||revealing||!auxiliaryEnabled()||activePage!=='ratings')return;
  if(overall)overallRevealed=true;else if(pair)pairRevealed=true;else revealed=true;revealing=true;
  const tabs=$('#ratingTabs'),anchor=tabs.querySelector('[data-rating="'+(overall?'overall':pair?'pairs':'singles')+'"]'),others=[...tabs.children].slice([...tabs.children].indexOf(anchor)+1),before=others.map(b=>b.getBoundingClientRect()),button=document.createElement('button');
  button.type='button';button.className='subtab lexicon-tab'+(overall?' lexicon-overall-tab':pair?' lexicon-pair-tab':'');button.dataset.rating=overall?overallKey:pair?pairKey:key;button.textContent=overall?'BETTER overall':pair?'BETTER doubles pairs':'BETTER singles';button.onclick=()=>pick(overall?overallKey:pair?pairKey:key);button.style.visibility='hidden';anchor.after(button);
  const motions=others.map((b,i)=>{const after=b.getBoundingClientRect();return b.animate?.([{transform:'translate('+ (before[i].left-after.left)+'px,'+(before[i].top-after.top)+'px)'},{transform:'translate(0,0)'}],{duration:4200,easing:'cubic-bezier(.22,.65,.3,1)'})});
  await Promise.all(motions.map(a=>a?.finished?.catch(()=>{})));
  if(!button.isConnected||!auxiliaryEnabled()){revealing=false;return}
  button.style.visibility='';await button.animate?.([{opacity:0,filter:'blur(5px)'},{opacity:1,filter:'blur(0)'}],{duration:1900,easing:'ease-out'})?.finished?.catch(()=>{});
  revealing=false;
 }
 // phones fire contextmenu on a long press too
 $('#ratingTabs').addEventListener('contextmenu',e=>{if(e.target.closest('[data-rating="singles"]')&&auxiliaryEnabled()&&activePage==='ratings'){e.preventDefault();reveal()}else if(e.target.closest('[data-rating="pairs"]')&&auxiliaryEnabled()&&activePage==='ratings'){e.preventDefault();reveal(true)}else if(e.target.closest('[data-rating="overall"]')&&auxiliaryEnabled()&&activePage==='ratings'){e.preventDefault();reveal(false,true)}});
 function sync(){
  if(!auxiliaryEnabled()){
   $('#ratingTabs [data-rating="'+key+'"]')?.remove();$('#ratingTabs [data-rating="'+pairKey+'"]')?.remove();$('#ratingTabs [data-rating="'+overallKey+'"]')?.remove();overallRevealed=false;revealed=false;pairRevealed=false;revealing=false;
   if((ratingView===key||isPair()||isOverall())){ratingView='singles';$$('#ratingTabs .subtab').forEach(b=>b.classList.toggle('active',b.dataset.rating==='singles'))}
   closeLab();
  }
  $('#updatedMethodology')?.classList.toggle('hidden',(ratingView!==key&&!isPair()&&!isOverall())||!auxiliaryEnabled());
 }
 function source(){
 if(isPair()||isOverall())return BRTAPairSource.source(isPair()?'pairs':'singles');
  if(ratingScope==='history'){
   const q=$('#search').value.trim();if(!q)return {rows:[],notice:'Type a player name to search all Saturday and Sunday history.'};
   if(playerSearchError)return {rows:[],notice:'History search could not load. Switch to Singles to retry.'};
   if(!playerSearchIndex){ensurePlayerSearchIndex();return {rows:[],notice:'Loading the player index…'}}
   return {rows:[':highest-score',':highest-scores'].includes(q.toLowerCase())?playerSearchIndex.entries.map(([nameId,sectionId,team])=>({...playerSearchIndex.sections[sectionId],player:playerSearchIndex.players[nameId],team})):BRTAPlayerSearch.find(playerSearchIndex,q)};
  }
  if(ratingScope==='all'){
   const archive=activeHistorySeasonId?archiveGlobalRows():null;
   if(archive?.error)return {rows:[],notice:'This season’s player index could not load.'};
   if(archive&&!archive.rows)return {rows:[],notice:'Loading every section…'};
   let rows=archive?.rows||associationData().globalPlayers||[];
   if(!activeHistorySeasonId&&window.CustomSections)rows=rows.concat(CustomSections.catalog().flatMap(meta=>archiveGlobalRowsFromSection(CustomSections.payload(meta.section_code),meta)));
   return {rows};
  }
  return {rows:BRTAHistory.withMovement(D,'singles',ratingRound)};
 }
 function bandInfo(band){$('#page-ratings').dataset.bandCount=model.bandNames.length;$('#bandInfo').innerHTML='<div class="band-info-head"><b>Name bands</b><label>Filter <select id="lexiconBand"><option value="">All bands</option>'+model.bandNames.map((n,i)=>'<option value="b'+i+'">'+esc(n)+'</option>').join('')+'</select></label></div><div class="band-keys">'+model.bandNames.map((n,i)=>'<div class="band-key b'+i+'"><i></i><span><b>'+esc(n)+'</b><small>'+esc(band.bounds[i]||'—')+'</small></span></div>').join('')+'</div>';$('#lexiconBand').value=window.lexiconBandFilter||'';$('#lexiconBand').onchange=e=>{window.lexiconBandFilter=e.target.value;renderRatings()}}
 function ranked(input){let cached=rankCache.get(input);if(cached?.view===ratingView)return cached.rows;const data=input.map(r=>({...r,tennisRating:r.singlesRating??r.rating}));let rows=originalModel.rank(data,name=>tableAnalysis(name,isPair()));if(isOverall()){rows=rows.map(r=>({...r,rating:BRTARefinement.blend(r.analysis.score,r.tennisRating)})).filter(r=>r.rating!=null).sort((a,b)=>b.rating-a.rating||a.player.localeCompare(b.player));let prior=null,place=0;rows=rows.map((r,i)=>{if(r.rating!==prior)place=i+1;prior=r.rating;return{...r,rank:place}})}rankCache.set(input,{view:ratingView,rows});return rows}
 function render(){
  const src=source(),q=$('#search').value.toLowerCase().trim(),tf=$('#teamFilter').value,external=ratingScope!=='section',rows=external&&!q?[]:ranked(src.rows),band=BRTALayoutModel.bands(rows),signature=ratingView+'|'+ratingScope+'|'+activeHistorySeasonId+'|'+q+'|'+tf;if(signature!==visibleSignature){visibleSignature=signature;visibleLimit=150}
  $('#teamFilter').disabled=external;$('#ratingFilters').classList.remove('hidden');$('#ratingsTitle').textContent=(external?(ratingScope==='history'?'All history':'All sections')+' · ':'')+(isOverall()?'BETTER overall':isPair()?'BETTER doubles pairs':'BETTER singles');$('#ratingsDesc').textContent=isOverall()?'Half Ultra. Half singles Power. One peculiar leaderboard.':isPair()?'Each partner scored separately, then added. Search either partner in your selected scope.':'Long names. Rare letters. Absolutely no tennis.';$('#ratingsHint').textContent='RM3ultra';
  $('#ratingRoundNotice').classList.toggle('hidden',ratingRound==null||external);if(ratingRound!=null&&!external)$('#ratingRoundNotice').innerHTML='<div><b>After Round '+ratingRound+'</b><span>Same name. Same destiny.</span></div><button class="button secondary" data-rating-round="latest">Latest ratings</button>';
  if(!$('#updatedMethodology')){const button=document.createElement('button');button.id='updatedMethodology';button.className='lexicon-method';button.type='button';button.textContent='Updated Methodology';$('.ratings-toolbar').append(button);button.onclick=()=>{openLayoutOverlay('methodology');eightRaise($('#layoutOverlay'));$('#orthographicMethod')?.scrollIntoView({block:'start',behavior:'smooth'})}}
  $('#updatedMethodology').classList.remove('hidden');bandInfo(band);
  $('#ratingHead').innerHTML='<tr>'+['#','Player','Team',...(external?['Section']:[]),...(isOverall()?['Combined','Singles','Ultra']:['Ultra','Letters','Tile value','Spaces','Digraphs','Trigraphs','Quadgraphs'])].map(x=>'<th>'+x+'</th>').join('')+'</tr>';
  let last='',out='';const colspan=(isOverall()?6:10)+(external?1:0);labRows=rows;const chosen=BRTASearchCommands.select(rows.filter(r=>(external||!tf||r.team===tf)&&(!window.lexiconBandFilter||band.classFor(r.rating)===window.lexiconBandFilter)),q);const selected=chosen?new Set(chosen):null;
  const matches=!selected&&q?new Set(BRTARefinement.search(rows,q)):null;let visible=0;
  for(const [rowIndex,r] of rows.entries()){const a=r.analysis,cls=band.classFor(r.rating);if(selected&&!chosen.some(x=>x.player===r.player&&x.team===r.team&&x.sectionCode===r.sectionCode&&x.seasonKey===r.seasonKey)||matches&&!matches.has(r)||!external&&tf&&r.team!==tf||window.lexiconBandFilter&&cls!==window.lexiconBandFilter)continue;
   if(external&&++visible>visibleLimit)continue;
   if(cls!==last){const i=+cls.slice(1);out+='<tr class="band-divider '+cls+'"><td colspan="'+colspan+'"><div><i></i><b>'+esc(model.bandNames[i])+'</b><span>'+esc(band.bounds[i])+'</span></div></td></tr>';last=cls}
   const section=r.sectionLabel||D.meta.section_label,context=[r.competitionLabel||'',r.seasonLabel||'',section].filter(Boolean).join(' · ');
   out+='<tr class="'+cls+'"><td>'+r.rank+'</td><td><button class="person" data-lexicon-index="'+rowIndex+'" data-lexicon-player="'+esc(r.player)+'" data-lexicon-team="'+esc(r.team)+'" data-lexicon-context="'+esc(context)+'">'+esc(r.player)+'</button></td><td>'+teamName(r.team)+'</td>'+(external?'<td>'+esc(context)+'</td>':'')+(isOverall()?'<td><b>'+r.rating+'</b></td><td>'+r.tennisRating+'</td><td>'+a.score+'</td>':'<td><b>'+a.score+'</b></td><td>'+a.letters+'</td><td>'+a.tileValue+'</td><td>'+a.spaces+'</td><td>'+a.digraphs.length+'</td><td>'+a.trigraphs.length+'</td><td>'+a.quadgraphs.length+'</td>')+'</tr>';
  }
  if(external&&visible>visibleLimit)out+='<tr><td colspan="'+colspan+'"><button class="export-link" data-lexicon-more>Show more entries</button></td></tr>';
  $('#ratingBody').innerHTML=out||'<tr><td colspan="'+colspan+'">'+esc(src.notice||(external&&!q?'Type a name or search command.':'No matching names.'))+'</td></tr>';
 }
 const ordinaryRender=renderRatings;renderRatings=function(){sync();if((ratingView===key||isPair()||isOverall())&&D&&auxiliaryEnabled()){render();return}ordinaryRender()};
 // the history selector still refers to the rounds in which these names existed.
 const ordinaryOptions=renderRatingOptions;renderRatingOptions=function(){const view=ratingView;try{if(view===key||view===overallKey)ratingView='singles';if(view===pairKey)ratingView='pairs';ordinaryOptions();$$('[data-search-scope]').forEach(b=>{b.disabled=false;b.title=''})}finally{ratingView=view}};
 window.BRTAUltraAvailable=()=>auxiliaryEnabled()&&(revealed||pairRevealed||overallRevealed);
 const ordinaryMethod=eightMethodologyHTML;eightMethodologyHTML=function(){return ordinaryMethod()+((revealed||pairRevealed||overallRevealed)&&auxiliaryEnabled()?'<section id="orthographicMethod" class="reading-guide"><article class="guide-model"><span class="guide-tag">Discovered model</span><h3>RM3ultra</h3><p>A study of the competitive potential hidden in a name. Letter composition, unusual spelling and recurring patterns combine into an individual Ultra score.</p><p>Pair Ultra combines both partners. BETTER overall combines Ultra with singles Power. Explore the contributions in Letter Lab.</p></article></section>':'')};
 function closeLab(){const lab=$('#lexiconLab');if(!lab||lab.classList.contains('hidden'))return;lab.classList.add('hidden');if(!document.querySelector('.overlay:not(.hidden)'))document.body.classList.remove('modal-open');labFocus?.focus?.({preventScroll:true})}
 const ordinaryPosition=applyProfilePosition;applyProfilePosition=function(){ordinaryPosition();const host=$('#lexiconLab');if(host)host.dataset.position=['left','center','right'].includes(profilePosition)?profilePosition:'right'};
 const signedPoints=n=>(n>0?'+':n<0?'−':'')+Math.abs(n);
 function ledger(filter='all'){
  if(!labAnalysis)return;const a=labAnalysis,max=Math.max(1,...a.parts.map(p=>Math.abs(p.points)));
  $('#lexiconLedger').innerHTML=a.parts.filter(p=>filter==='all'||(filter==='earned'?p.points>0:p.points<0)).map(p=>'<div class="lexicon-rule '+(p.points<0?'is-penalty':p.points>0?'is-earned':'is-zero')+'"><span><b>'+esc(p.label)+'</b><small>'+esc(p.detail)+'</small><i aria-hidden="true" style="width:'+Math.round(Math.abs(p.points)/max*100)+'%"></i></span><strong>'+signedPoints(p.points)+'</strong></div>').join('')||'<p class="small-note">No deductions. Suspiciously immaculate.</p>';
  $$('#lexiconLab [data-lexicon-ledger]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lexiconLedger===filter)));
 }
 function analysisHTML(a){const c=a.composition;
  const metric=(label,value,detail='')=>'<div class="lab-metric"><span>'+label+'</span><b>'+value+'</b>'+(detail?'<small>'+detail+'</small>':'')+'</div>';
  const patternList=(items)=>items.length?items.map(x=>'<span class="lexicon-token '+(x.points<0?'is-penalty':'')+'"><b>'+esc(x.pattern.toUpperCase())+'</b> <strong>'+signedPoints(x.points)+'</strong><small>'+esc(a.words[x.wordIndex])+' · letter '+(x.at+1)+(x.repeat?' · repeat rate':'')+'</small></span>').join(''):'<span class="small-note">None found.</span>';
  const section=(title,items)=>'<h3>'+title+'</h3><div class="lexicon-patterns">'+patternList(items)+'</div>';
  const share=c.vowelShare==null?'—':Math.round(c.vowelShare*100)+'%';
  const compositionTotal=c.vowels+c.consonants+c.other||1;
  const compositionBar='<div class="lexicon-composition" role="img" aria-label="'+c.vowels+' vowels, '+c.consonants+' consonants, '+c.other+' other letters"><i style="width:'+c.vowels/compositionTotal*100+'%"></i><i style="width:'+c.consonants/compositionTotal*100+'%"></i><i style="width:'+c.other/compositionTotal*100+'%"></i></div><p class="lexicon-key"><span>Vowels '+c.vowels+'</span><span>Consonants '+c.consonants+'</span>'+(c.other?'<span>Other '+c.other+'</span>':'')+'</p>';
return '<section class="lab-panel"><h3>Name composition</h3>'+compositionBar+'<div class="lexicon-metrics">'+metric('Vowel share',share,'Of Latin letters · balance bonus peaks at 40%.')+metric('Letter variety',a.unique+' / '+a.letters,'Distinct letters / all letters.')+metric('Letter entropy',c.entropy.toFixed(2)+' bits',Math.round(c.entropyRatio*100)+'% of the maximum for this length.')+metric('Alternating rhythm',c.transitions+' switches','Vowel ↔ consonant, within each word.')+metric('Most used letter',c.dominant?esc(c.dominant.letter.toUpperCase())+' ×'+c.dominant.count:'—',c.dominant?Math.round(c.dominant.share*100)+'% of the name.':'')+metric('Word initials',esc(a.initials.letters.join(' · ').toUpperCase())||'—',a.initials.distinct+' different initial'+(a.initials.distinct===1?'':'s')+'.')+'</div></section><section class="lab-panel"><h3>Letter portfolio</h3><div class="table-wrap"><table class="lexicon-portfolio"><thead><tr><th>Letter</th><th>Type</th><th>Count</th><th>Base</th><th>Tiles</th></tr></thead><tbody>'+a.letterRows.map(x=>'<tr><td><b>'+esc(x.letter.toUpperCase())+'</b></td><td>'+x.type+'</td><td>'+x.count+'</td><td>+'+x.basePoints+'</td><td>+'+x.points+'<small>'+x.value+' × '+x.count+' × 14</small></td></tr>').join('')+'</tbody></table></div></section><section class="lab-panel">'+section('Digraphs',a.digraphs)+section('Trigraphs',a.trigraphs)+section('Quadgraphs',a.quadgraphs)+'</section><section class="lab-panel">'+section('Unusual combinations',a.combinations.rare)+section('Vowel ladders & consonant clusters',[...a.combinations.vowelRuns,...a.combinations.consonantRuns])+section('Mirror words',a.combinations.palindromes)+section('Familiar combinations · deductions',a.combinations.common)+'</section>';
 }
 function openLab(name,team,context){
  const a=isPair()?model.analysePair(name):model.analyse(name),rows=isOverall()?originalModel.rank(source().rows,name=>tableAnalysis(name)):ranked(source().rows),r=rows.find(x=>x.player===name&&x.team===team),rank=r?.rank||'—';labFocus=document.activeElement;labAnalysis=a;
  let host=$('#lexiconLab');if(!host){host=document.createElement('div');host.id='lexiconLab';host.className='overlay hidden lexicon-lab';document.body.append(host)}
  host.innerHTML='<div class="overlay-backdrop" data-lexicon-close></div><aside class="profile-sheet"><button type="button" class="close-btn" data-lexicon-close aria-label="Close Letter Lab">×</button><div class="overlay-title"><div class="kicker">Letter Lab</div><h2>'+esc(name)+'</h2><p>'+teamName(team)+' – '+esc(context)+'</p></div><section class="lab8-hero lexicon-hero"><div class="lab8-power"><div><span>Net Ultra</span><strong>'+a.score+'</strong></div><div><span>Name rank</span><strong>#'+rank+'</strong></div></div><div class="lexicon-score-summary"><span class="rank-up">Earned +'+a.grossScore+'</span><span class="rank-down">Deductions −'+a.penaltyPoints+'</span></div></section>'+(a.members?a.members.map(m=>'<h3 class="lexicon-member">'+esc(m.name)+' — '+m.score+' Ultra</h3>'+analysisHTML(m)).join(''):analysisHTML(a))+'<section class="lab-panel"><h3>Naming report</h3><p>'+esc(a.quadgraphs.length?'Four-letter chemistry detected. The alphabet committee has requested a recount.':a.trigraphs.length?'Three-letter combinations are doing some heavy lifting.':a.digraphs.length?'Two-letter partnerships are contributing. The quadgraph department is still recruiting.':'A solo-letter specialist, relying on composition and variety.')+'</p><p>'+a.repeats+' repeat letter'+(a.repeats===1?'':'s')+'; '+a.combinations.common.length+' familiar combination'+(a.combinations.common.length===1?'':'s')+'. '+a.penaltyPoints+' points deducted in total.</p><p class="small-note">Spelling analysis only. No tennis or pronunciation skills were assessed.</p></section></aside><aside class="profile-match-explorer" aria-label="Score breakdown"><div class="lexicon-ledger-head"><h3>Points ledger</h3><strong class="lexicon-net">'+a.score+' <small>net Ultra</small></strong><p><span class="rank-up">+'+a.grossScore+' earned</span> · <span class="rank-down">−'+a.penaltyPoints+' deductions</span></p><div class="lexicon-ledger-tabs" role="group" aria-label="Filter points ledger"><button type="button" data-lexicon-ledger="all" aria-pressed="true">All points</button><button type="button" data-lexicon-ledger="earned" aria-pressed="false">Earned</button><button type="button" data-lexicon-ledger="deductions" aria-pressed="false">Deductions</button></div></div><div id="lexiconLedger" class="lexicon-breakdown"></div></aside>';
  applyProfilePosition();ledger();host.classList.remove('hidden');eightRaise(host);document.body.classList.add('modal-open');host.querySelector('.close-btn').focus();
 }
 document.addEventListener('click',e=>{if(e.target.closest('[data-lexicon-more]')){visibleLimit+=150;renderRatings();return}const filter=e.target.closest('[data-lexicon-ledger]');if(filter){ledger(filter.dataset.lexiconLedger);return}const p=e.target.closest('[data-lexicon-player]');if(p){if(isOverall()){const row=labRows[+p.dataset.lexiconIndex],o=BRTAOverlays.openSheet('Open '+row.player,'<p>Choose which side of the score to explore.</p><div class="settings-action-row"><button class="button primary" data-better-letter>Letter Lab</button><button class="button secondary" data-better-tennis>Player Lab</button></div>');o.querySelector('[data-better-letter]').onclick=()=>{BRTAOverlays.dismissSheet();openLab(row.player,row.team,p.dataset.lexiconContext)};o.querySelector('[data-better-tennis]').onclick=()=>{BRTAOverlays.dismissSheet();BRTAPairSource.openRow(row,false)};return}openLab(p.dataset.lexiconPlayer,p.dataset.lexiconTeam,p.dataset.lexiconContext);return}if(e.target.closest('[data-lexicon-close]'))closeLab()});
 document.addEventListener('keydown',e=>{const lab=$('#lexiconLab');if(!lab||lab.classList.contains('hidden'))return;if(e.key==='Escape'){e.preventDefault();closeLab()}if(e.key==='Tab'){const nodes=[...lab.querySelectorAll('button,a[href]')],first=nodes[0],last=nodes.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}});
 window.BRTALexicon={openLab,reveal};
 window.addEventListener('brta-module-toggle',sync);
})();

/* BRTA Power Ratings 9.9g */
