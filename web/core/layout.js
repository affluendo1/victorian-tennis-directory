function modelDisplayName(name){return ({'4melody.2':'4.2 Melody','4foundation.2':'4.2 Foundation','4choir.2':'4.2 Choir','4harmony.2':'4.2 Harmony','4brass.2':'4.2 Brass','4woodwind.2':'4.2 Woodwind','4strings.2':'4.2 Strings','4percussion.2':'4.2 Percussion'})[name]||name}
/* layout Overhaul — shared navigation, display preferences and section reports. */
let layoutOverlayFocus=null;
const layoutCache=new WeakMap(),layoutSources=new WeakMap();
function layoutDefaultCode(){const c=localStorage.getItem(associationKey('brta-default-competition')),s=localStorage.getItem(associationKey('brta-default-section'));return currentCatalog().find(x=>x.competition_code===c&&(!s||x.section_code===s))?.section_code||''}
let rm4FrozenPromise=null;
async function ensureRM4Frozen(){if(!rm4FrozenPromise)rm4FrozenPromise=fetch('web/models/rm4-frozen.json?v=8521').then(r=>{if(!r.ok)throw Error('Prediction model unavailable.');return r.json()}).then(b=>window.BRTARM4Frozen=b).catch(e=>{rm4FrozenPromise=null;throw e});return rm4FrozenPromise}
let orchestraPromise=null;
async function ensureOrchestra(){if(!orchestraPromise)orchestraPromise=Promise.all([fetch('web/models/orchestra-bundle.json?v=8543').then(r=>{if(!r.ok)throw Error('Orchestra unavailable.');return r.json()}),fetch('web/models/orchestra-history.json?v=8521').then(r=>r.ok?r.json():null).catch(()=>null)]).then(([bundle,history])=>{window.BRTAOrchestraBundle=bundle;window.BRTAOrchestraHistory=history;return bundle}).catch(e=>{orchestraPromise=null;throw e});return orchestraPromise}
function legacyModelUnlocked(){
 if(!auxiliaryEnabled())return false;
 try{
  const prefs=JSON.parse(localStorage.getItem('brta-more-settings-v1')||'{}');
  return prefs.extraModels ?? [prefs.rm1,prefs.rm2,prefs.ascension].includes(true);
 }catch{return false}
}
function rm1Unlocked(){return legacyModelUnlocked('RM1')}
function rm2Unlocked(){return legacyModelUnlocked('RM2')}
function ascensionUnlocked(){return legacyModelUnlocked('ascension')}
function selectedRatingModel(data=D){const saved=localStorage.getItem('brta-rating-model');return (saved==='RM1000 Ascension'?ascensionUnlocked():saved==='RM1'||saved==='RM2'?legacyModelUnlocked(saved):(['4harmony.2','4.2 Orchestra'].includes(saved)&&data?.meta?.association==='wdta'||['RM3','RM3b','RM4a','RM4b','RM4.1 Ensemble','RM4.2','4melody.2','4foundation.2'].includes(saved)))?saved:'4melody.2'}
function selectedRatingCentre(){return BRTARM4Engine.policy(selectedRatingModel()).centre}
async function layoutApplyModel(data,model=selectedRatingModel(data),activity=null){
 const source=layoutSources.get(data)||data;data=BRTAScores.normalise(source);
 model=BRTAOrchestra.effectiveModel(data,model);
 const centre=BRTARM4Engine.policy(model).centre,key=model+':'+centre;
 if(layoutCache.get(data)?.model===key)return layoutCache.get(data).result;
 if(BRTAOrchestra.isModel(model))await ensureOrchestra();
 let result=data;if(BRTAOrchestra.isModel(model)||model==='Automatic'||model==='RM1000 Ascension'||model.startsWith('RM4'))await ensureRM4Frozen();
 activity?.stage(55,'Calculating '+modelDisplayName(model)+' ratings…');
 if(model!=='RM3'||data.meta?.ratingModel==='V3B'||data.meta?.needsScoreRefit){result=await new Promise((resolve,reject)=>{const worker=new Worker('web/workers/rating-worker.js?v=wdta-archive'),timer=setTimeout(()=>{worker.terminate();reject(Error('Rating calculation timed out. Try RM3 in Settings.'))},90000);const finish=()=>{clearTimeout(timer);worker.terminate()};worker.onmessage=e=>{finish();e.data.error?reject(Error(e.data.error)):resolve(e.data.data)};worker.onerror=e=>{finish();reject(Error(e.message||'Could not calculate ratings.'))};worker.postMessage({data,model,orchestraBundle:window.BRTAOrchestraBundle,history:window.BRTAOrchestraHistory})})}
 result=BRTARM4Engine.display({...result,meta:{...result.meta,predictionModel:BRTAOrchestra.isModel(model)?(result.meta?.predictionModel||'4.2 Orchestra'):model}});layoutCache.set(data,{model:key,result});layoutSources.set(result,source);return result;
}

function ratingChangeCell(row){const n=row.ratingChange;return '<td class="rating-change '+(n>0?'rank-up':n<0?'rank-down':'rank-still')+'">'+(n==null?'—':(n>0?'+':'')+n)+'</td>'}
function standingsHeadHTML(){return '<tr><th>#</th><th>Team</th><th>W–D–L</th><th>%</th><th>Pts</th><th>Movement</th><th>Points Δ</th></tr>'}
function standingsArrow(up){return '<svg class="standings-arrow" viewBox="0 0 14 14" aria-hidden="true"><path d="'+(up?'M7 12V2M3 6l4-4 4 4':'M7 2v10M3 8l4 4 4-4')+'"/></svg>'}
const finalsBadges={qualified:['Q','Qualified'],semifinal:['SF','Eliminated in semifinal'],final:['F','Grand final qualifier'],finalist:['Finalist','Grand final runner-up'],champion:['Champion','Champion']};
function standingsRowsHTML(rows,qualifiers=null,{data=D,teamLabel=clubTeamButton,followed=new Set(),finals=null}={}){const cut=data.meta?.semifinalPlaces??(data.meta?.is_custom||!data.meta?.association||data.meta.legacy_schedule_defaults?4:0);return rows.map((r,i)=>{const pct=r.officialPercentage??BRTAStandings.percentage(r),movement=r.positionChange,delta=r.pointsChange,qualified=qualifiers?.has(r.team);const finish=finals?.statuses.get(r.team)||(qualified?'qualified':'');
const badge=finalsBadges[finish],outside=finals?.season.complete&&finals.qualifiers.size&&!finals.qualifiers.has(r.team);
const classes=[finish?'standing-'+(finish==='qualified'?'qualifier':finish):'',outside?'standing-out':'',followed.has(r.team)?'followed-standing':''].filter(Boolean);return '<tr'+(classes.length?' class="'+classes.join(' ')+'"':'')+'><td><b>'+(r.position??'—')+'</b></td><td><b>'+teamLabel(r.team)+'</b>'+(badge?' <strong class="finals-status finals-'+finish+'" aria-label="'+badge[1]+'" title="'+badge[1]+'">'+(finish==='champion'?trophyIcon:'')+badge[0]+'</strong>':'')+'</td><td class="standing-record"><span class="rank-up">'+esc(r.officialWins??r.wins??'—')+'</span>–<span class="rank-still">'+esc(r.draws??'—')+'</span>–<span class="rank-down">'+esc(r.losses??'—')+'</span></td><td>'+(Number.isFinite(Number(pct))?Number(pct).toFixed(2):'∞')+'</td><td><b>'+esc(r.points??'—')+'</b></td><td class="'+(movement>0?'rank-up':movement<0?'rank-down':'rank-still')+'">'+(movement==null?'—':movement>0?standingsArrow(true)+' '+movement:movement<0?standingsArrow(false)+' '+Math.abs(movement):'0')+'</td><td class="'+(delta>0?'rank-up':delta<0?'rank-down':'rank-still')+'">'+(delta==null?'—':(delta>0?'+':'')+delta)+'</td></tr>'+(i===cut-1&&rows.length>cut&&(!qualifiers||qualifiers.size===cut&&rows.slice(0,cut).every(row=>qualifiers.has(row.team)))?'<tr class="playoff-cut"><td colspan="7"><span class="sf-wave" aria-hidden="true">∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿</span><span>'+standingsArrow(true)+' SF</span></td></tr>':'')}).join('')}
function standingsView(data,options={}){
 const rows=BRTAStandings.current(data),finals=knockoutDraw(data),{season,qualifiers}=finals;
 const played=Math.max(0,...rows.map(r=>Number(r.played)||Number(r.wins||0)+Number(r.draws||0)+Number(r.losses||0)));
 const missing=season.missing;
 let caveat=missing?'<b>Incomplete: '+missing+' scorecard'+(missing===1?'':'s')+' missing.</b> ':'';
 if(usesBRTAJuniorRules(data))caveat+='% = games won ÷ games lost × 100. BRTA uses games percentage to separate teams tied on points.';
 else caveat+='Standings use the published ladder where available.';
 if(data.meta?.is_archive)caveat+=rows.some(r=>r.standingsSource==='TROLS')?
   ' Final positions and points are published by TROLS; match records are reconstructed.':
   ' The final ladder was unavailable; standings are reconstructed from published results.';
 if(data.sync?.sourceWarnings?.length)caveat+='<details class="standings-source-details"><summary>TROLS source discrepancy</summary><p>'+data.sync.sourceWarnings.map(esc).join(' ')+'</p></details>';
 return {head:standingsHeadHTML(),body:standingsRowsHTML(rows,season.complete?qualifiers:null,{data,...options,finals}),
   note:season.complete?'Final standings':played+' round'+(played===1?'':'s')+' played',caveat,knockout:knockoutHTML(data,{...options,draw:finals})};
}
function renderStandings(){
 const view=standingsView(D);
 $('#standingsHead').innerHTML=view.head;
 $('#standingsBody').innerHTML=view.body;
 $('#standingsNote').textContent=view.note;
 $('#standingsCaveat').innerHTML=view.caveat;
 $('#knockoutSummary').innerHTML=view.knockout;
}
function renderFixtures(){renderFixtureRounds();const host=$('#fixturesList'),sections=[...host.children],past=[];const completed=new Set((D.results||[]).filter(r=>(r.fixtures||[]).every(f=>!BRTAStandings.pending(f)||(!isPlayoff(r)&&f.status!=='Scheduled'))).map(r=>String(r.round)));for(const section of sections){const round=(D.upcomingFixtures||[])[sections.indexOf(section)];if(round&&completed.has(String(round.round)))past.push(section)}if(past.length){const details=document.createElement('details');details.className='previous-rounds';details.innerHTML='<summary>Previous rounds <span>'+past.length+' Played Rounds</span></summary>';host.prepend(details);past.forEach(s=>details.append(s));}}
function historyDialogHTML(){return'<div class="history-selects"><label>Competition<select id="historyCompetition"></select></label><label>Season<select id="historySeason"></select></label><label>'+esc(drawTerm())+'<select id="historySection"></select></label></div><p id="historyInfo" role="status">Loading seasons…</p><div class="history-actions"><button class="button primary" id="historyOpenBtn">View selected '+esc(drawTerm().toLowerCase())+'</button><button class="button secondary" id="historyCurrentBtn">Return to current season</button></div>'}
function associationLaws(profile=window.VTDDirectory?.officialRoute()?.source || window.VTDData?.currentProfile()) {
 if(window.VTDDirectory?.isCustom())return '<div class="settings-group"><h3>Rules for this section</h3><p>The section editor sets the match format, scoring and finals places.</p></div>';
 if(!window.VTDData||profile?.laws_template==='brta')return brtaRulesHTML();
 if(profile?.id==='wdta')return '<div class="eight-reading"><h3>WDTA results and ladder</h3>'+
   '<details open><summary>Weekend washouts and incomplete matches</summary><p>A draw or undecided tie earns one match point per side. Add one point per won set and half per uncompleted set. For an unplayed best-of-three rubber, two sets count. Regular fixtures end on the scheduled day. A washed-out or unfinished final continues later.</p></details>'+
   '<details><summary>Weekend forfeits</summary><p>A full-team forfeit gives the receiving team two match points plus one for each scheduled set. For best-of-three rubbers, count two sets per unplayed rubber. An individual forfeited set is worth one point to the receiving side. TROLS handles penalties and ladder adjustments.</p></details>'+
   '<details><summary>Night and other competitions</summary><p>Night washouts count as draws. A night forfeit generally awards maximum points, but the award is capped at four on a washout night. VTD keeps the reported points for night forfeits, midweek and G Series.</p></details>'+
   '<details><summary>Missing or late results</summary><p>A missing result stays pending until TROLS posts a decision. The association can penalise a late submission or remove the home team’s points if it fails to respond within the deadline. The official ladder takes precedence.</p></details>'+
   '<p><a href="https://www.waverleytennis.asn.au/weekend-by-laws.html">Weekend by-laws</a> · <a href="https://www.waverleytennis.asn.au/night-tennis-rules.html">Night Tennis rules</a> · <a href="https://www.waverleytennis.asn.au/finals-procedures.html">Finals procedures</a></p></div>';
 if(profile?.laws_url)return '<p><a href="'+esc(profile.laws_url)+'">Open official competition rules</a></p>';
 return '<p>Competition laws are unavailable for this association.</p>';
}
function associationLawsPanel(){
 const active=window.VTDDirectory?.officialRoute()?.source || window.VTDData?.currentProfile();
 const profiles=['brta','wdta'].map(id=>window.VTDData?.currentProfile(id)).filter(profile=>profile?.status==='published');
 return (profiles.length>1&&!window.VTDDirectory?.isCustom()?'<div class="segmented" role="group" aria-label="Association">'+
   profiles.map(profile=>'<button type="button" data-laws-association="'+profile.id+'" aria-pressed="'+(profile.id===active?.id)+'">'+
     esc(profile.abbreviation||profile.id.toUpperCase())+'</button>').join('')+'</div>':'')+
   '<div id="associationLawsContent">'+associationLaws(active)+'</div>';
}
function openLayoutOverlay(kind){
 let overlay=$('#layoutOverlay');if(!overlay){overlay=document.createElement('div');overlay.id='layoutOverlay';overlay.className='overlay hidden layout-overlay';document.body.append(overlay)}
 const titles={history:'Season History',methodology:'Rating Methodology',rules:window.VTDDirectory?.isCustom()?'Custom Competition Laws':'Association Laws',model:'Rating model'},method=kind==='methodology'?eightMethodologyHTML():'';
 overlay.innerHTML='<div class="overlay-backdrop" data-layout-close></div><section class="settings-sheet" role="dialog" aria-modal="true" aria-labelledby="layoutTitle"><button class="close-btn" data-layout-close aria-label="Close">×</button><div class="overlay-title"><h2 id="layoutTitle">'+titles[kind]+'</h2></div>'+(kind==='history'?historyDialogHTML():kind==='rules'?associationLawsPanel():kind==='model'?'<div class="settings-group"><p>'+(D?.meta?.association==='wdta'?'Harmony and Orchestra display Melody ratings. Harmony has its own forecasts, and Orchestra uses Baton to choose the prediction model.':'Choose the rating model. Orchestra automatically handles predictions for the frontier family.')+'</p>'+window.BRTAModelFields.html('homeModel')+'</div>':method)+'</section>';
 if(kind==='rules')for(const button of overlay.querySelectorAll('[data-laws-association]')){
   button.onclick=()=>{
     overlay.querySelector('#associationLawsContent').innerHTML=associationLaws(VTDData.currentProfile(button.dataset.lawsAssociation));
     for(const item of overlay.querySelectorAll('[data-laws-association]'))item.setAttribute('aria-pressed',String(item===button));
   };
 }
 layoutOverlayFocus=document.activeElement;overlay.classList.remove('hidden');BRTAOverlays.lock(overlay);document.body.classList.add('modal-open');overlay.querySelector('button').focus();if(kind==='history')BRTAActivity.run('Loading season history',()=>hydrateHistorySettings(),{message:'Getting the season directory…'});if(kind==='methodology'||kind==='model')eightBindModel();
}
function closeLayoutOverlay(){const o=$('#layoutOverlay');if(!o||o.classList.contains('hidden'))return;o.classList.add('hidden');BRTAOverlays.unlock(o);if(!document.querySelector('.overlay:not(.hidden)'))document.body.classList.remove('modal-open');layoutOverlayFocus?.focus?.({preventScroll:true})}
function openSettings(){
 const term=drawTerm();
 const install=$('#installBtn');if(install)$('#installSettingsStash').append(install);
 const classic=interfaceMode==='classic',on=auxiliaryEnabled(),palette=[['yellow','Yellow'],['green','Green'],['blue','Blue'],['red','Red'],['purple','Purple'],['black','Black'],['white','White']];
 const scheme=(mode,label,help)=>'<fieldset class="setting-block scheme-picker"><legend>'+label+'</legend><p>'+help+'</p><div class="accent-picker">'+
   [['default','Default'],...palette].map(([value,name])=>'<button type="button" class="accent-choice" data-palette-choice="'+mode+'" data-accent-choice="'+value+'"><i></i><span>'+name+'</span></button>').join('')+'</div>'+
   (mode==='colour'?'<label class="setting-row palette-contrast"><b>Higher contrast</b><input id="paletteContrast" type="checkbox"></label>':'')+'</fieldset>';
 const colors=classic?'':scheme('colour','Colour scheme','Changes backgrounds, panels and controls.')+
   scheme('accent','Accent scheme','Colours highlights and links on the default background. Pick any swatch to switch instantly.');

 $('#settingsContent').innerHTML='<div class="overlay-title"><div class="kicker">SITE SETTINGS</div><h2>Settings</h2></div><div class="settings-group display-settings"><h3>Display</h3><p class="settings-help">Make the site comfortable to read. These preferences are saved on this device.</p><label class="setting-row"><b>Theme</b><select id="themeSelect"><option value="auto">Automatic</option><option value="light">Light</option><option value="dark">Dark</option></select></label>'+colors+'<div class="setting-row"><b>Interface design</b><div class="segmented"><button id="futureModeBtn" class="'+(!classic?'selected':'')+'">Default</button><button id="classicModeBtn" class="'+(classic?'selected':'')+'">Classic</button></div></div><div class="setting-row"><b>Player Lab position</b><div class="segmented">'+[['left','Left'],['center','Centre'],['right','Right']].map(([v,l])=>'<button data-profile-position="'+v+'" class="'+(profilePosition===v?'selected':'')+'">'+l+'</button>').join('')+'</div></div></div>'+(BRTAChangelog?.settingsHTML()||'')+'<div class="settings-grid"><div class="settings-group"><h3>'+esc(term)+'</h3><p class="settings-help">Choose where the website opens. Changing competition clears its default '+esc(term.toLowerCase())+'.</p><label class="default-field"><b>Default Competition</b><select id="defaultCompetition"></select></label><label class="default-field"><b>Default '+esc(term)+'</b><select id="defaultSection"></select></label></div><div class="settings-group"><h3>Ratings & rules</h3><p class="settings-help">Explore how ratings and competition points work, or try another model.</p><div class="settings-action-row"><button class="button secondary" data-layout-open="methodology">Methodology</button><button class="button secondary" data-layout-open="rules">Association Laws</button></div></div></div><div class="settings-group settings-wide" id="installSettingsHost"><h3>App</h3></div><div id="moreSettingsEntry" class="settings-group settings-wide extras-panel '+(on?'':'hidden')+'"><button class="button secondary" data-more-settings>More Settings</button></div><div class="settings-group settings-wide extras-access"><button id="showExtrasBtn" class="button secondary '+(on?'hidden':'')+'">Show Extras</button><button id="hideExtrasBtn" class="button secondary '+(on?'':'hidden')+'">Hide Extras</button></div>';
 if(install)$('#installSettingsHost').append(install);$('#settingsOverlay').classList.remove('hidden');document.body.classList.add('modal-open');$('#themeSelect').value=theme;$('#themeSelect').onchange=e=>{theme=e.target.value;localStorage.setItem('brta-theme',theme);applyTheme()};
 function updatePalette(){
   $$('[data-palette-choice]').forEach(button=>{
     const mode=button.dataset.paletteChoice,value=button.dataset.accentChoice;
     const selected=paletteMode==='default'?value==='default':paletteMode===mode&&accent===value;
     button.classList.toggle('selected',selected);
     button.setAttribute('aria-pressed',String(selected));
   });
   const contrast=$('#paletteContrast');
   if(contrast){contrast.disabled=paletteMode!=='colour';contrast.checked=!contrast.disabled&&higherContrast}
 }
 $$('[data-palette-choice]').forEach(button=>button.onclick=()=>{
   const value=button.dataset.accentChoice;
   paletteMode=value==='default'?'default':button.dataset.paletteChoice;
   accent=value==='default'?'black':value;
   localStorage.setItem('vtd-palette-mode',paletteMode);
   localStorage.setItem('brta-accent',accent);
   applyTheme();updatePalette();
 });
 if($('#paletteContrast'))$('#paletteContrast').onchange=e=>{
   higherContrast=e.target.checked;localStorage.setItem('vtd-higher-contrast',higherContrast?'1':'0');applyTheme();
 };
 updatePalette();

 $$('[data-profile-position]').forEach(b=>b.onclick=()=>{profilePosition=b.dataset.profilePosition;localStorage.setItem('brta-profile-position',profilePosition);applyProfilePosition();$$('[data-profile-position]').forEach(x=>x.classList.toggle('selected',x===b))});$('#classicModeBtn').onclick=()=>switchInterface('classic');$('#futureModeBtn').onclick=()=>switchInterface('future');
 const comps=[...new Map(associationData().catalog.map(x=>[x.competition_code,sectionCompetitionLabel(x)])).entries()],comp=$('#defaultCompetition'),section=$('#defaultSection');comp.innerHTML='<option value="">None</option>'+comps.map(([v,l])=>'<option value="'+esc(v)+'">'+esc(l)+'</option>').join('');comp.value=localStorage.getItem(associationKey('brta-default-competition'))||'';
 function sections(){const list=associationData().catalog.filter(x=>x.competition_code===comp.value);section.innerHTML='<option value="">None</option>'+list.map(x=>'<option value="'+esc(x.section_code)+'">'+esc(x.section_label)+'</option>').join('');section.disabled=!comp.value;section.value=localStorage.getItem(associationKey('brta-default-section'))||'';}sections();comp.onchange=()=>{localStorage.setItem(associationKey('brta-default-competition'),comp.value);localStorage.removeItem(associationKey('brta-default-section'));sections()};section.onchange=()=>localStorage.setItem(associationKey('brta-default-section'),section.value);

 if(window.VTDDirectory?.officialRoute()?.source.id==='wdta'){
  $('#settingsContent .display-settings').insertAdjacentHTML('beforeend',
   '<label class="setting-row"><b>Abbreviate WDTA team names</b><input id="wdtaTeamAbbreviations" type="checkbox"></label>');
  const abbreviated=$('#wdtaTeamAbbreviations');abbreviated.checked=abbreviateWDTATeams();
  abbreviated.onchange=()=>{
   localStorage.setItem(wdtaTeamAbbreviationKey,abbreviated.checked?'1':'0');
   if(D?.meta?.association==='wdta')renderAll();
  };
 }
 window.AuxiliaryPortal?.bindSettings?.();window.CustomSections?.bindSettings();window.AmbientPanel?.bindSettings();$('#settingsClose').focus();
}
$('#settingsBtn').onclick=openSettings;// Export section is handled by the unified 8.5.4 chooser.
$('#provToggle').checked=showProv;$('#provToggle').onchange=e=>{showProv=e.target.checked;localStorage.setItem('brta-show-provisional',showProv?'1':'0');renderRatings()};
document.addEventListener('click',e=>{const o=e.target.closest('[data-layout-open]');if(o)openLayoutOverlay(o.dataset.layoutOpen);if(e.target.closest('[data-layout-close]'))closeLayoutOverlay();if(e.target.closest('[data-layout-settings]'))openSettings()});
document.addEventListener('keydown',e=>{const o=$('#layoutOverlay');if(!o||o.classList.contains('hidden'))return;if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();closeLayoutOverlay()}if(e.key==='Tab'){const items=[...o.querySelectorAll('button,select,summary,a[href]')].filter(x=>!x.disabled&&x.getClientRects().length),first=items[0],last=items.at(-1);if(e.shiftKey&&(document.activeElement===first||!o.contains(document.activeElement))){e.preventDefault();last.focus()}else if(!e.shiftKey&&(document.activeElement===last||!o.contains(document.activeElement))){e.preventDefault();first.focus()}}},true);

// search indexes retain names and records; fit only sections matching the user's query.
const layoutSearchCache=new Map(),layoutSearchJobs=[];
let layoutSearchBusy=0,layoutSearchActivity='';
window.addEventListener('brta-custom-sections-change',()=>layoutSearchCache.clear());
function layoutSearchPump(){
 while(layoutSearchBusy<2&&layoutSearchJobs.length){
   const job=layoutSearchJobs.shift();
   layoutSearchBusy++;
   job().finally(()=>{layoutSearchBusy--;layoutSearchPump()});
 }
}

function layoutSearchFit(key,code,model){
 const entry={rows:null,error:false,promise:null};
 const profile=window.VTDData?.currentProfile();
 const section=viewCatalog.find(row=>row.section_code===code);
 const active=D.meta.section_code===code?D:null;
 layoutSearchCache.set(key,entry);
 entry.promise=new Promise(resolve=>{
   layoutSearchJobs.push(async()=>{
     try{
       let payload=active;
       if(!payload){
         payload=section?.is_custom?CustomSections.payload(code):await (window.VTDData?.fetch || fetch)(section?.data_path||('data/site/sections/'+code+'.json'),{},profile?.id).then(response=>{
           if(!response.ok)throw Error('Section unavailable');
           return response.json();
         });
         payload=await layoutApplyModel(profile && !profile.bundled ? payload : normaliseTeamLabels(payload),model);
       }
       entry.rows=new Map(archiveGlobalRowsFromSection(payload,section||{section_code:code}).map(row=>[row.player,row]));
     }catch{entry.error=true}
     finally{resolve()}
     if(profile?.id===window.VTDData?.currentId()&&ratingScope==='all'&&activePage==='ratings')renderRatings();
   });
   queueMicrotask(layoutSearchPump);
 });
 return entry;
}

function layoutSearchRatings(rows){
 // static RM3 index: use the current fixed RM3 display units.
 const indexFactor=BRTARM4Engine.policy('RM3').probabilityScale/450;
 const ratings=['singlesRating','doublesRating','overallRating'];
 rows=rows.map(row=>({...row,...Object.fromEntries(ratings.filter(key=>Number.isFinite(row[key])).map(key=>[key,Math.round(1500+indexFactor*(row[key]-1500))])),...Object.fromEntries(['singlesSe','doublesSe','overallSe'].filter(key=>Number.isFinite(row[key])).map(key=>[key,Math.round(indexFactor*row[key])]))}));
 const model=selectedRatingModel(),query=$('#search').value.trim().toLowerCase();
 if(model==='RM3'||!query)return rows;
 const scope=associationKey([activeHistorySeasonId||'current',model,selectedRatingCentre()].join(':'));
 const fits=new Set();
 const results=rows.map(row=>{
   if(!row.player.toLowerCase().includes(query))return row;
   const key=scope+':'+row.sectionCode;
   const entry=layoutSearchCache.get(key)||layoutSearchFit(key,row.sectionCode,model);
   if(entry.rows)return entry.rows.get(row.player)||row;
   if(!entry.error)fits.add(entry.promise);
   return {...row,...Object.fromEntries(ratings.filter(key=>row[key]!=null).map(key=>[key,entry.error?'—':'…']))};
 });
 const signature=scope+'|'+query;
 if(activePage==='ratings'&&fits.size&&layoutSearchActivity!==signature){
   layoutSearchActivity=signature;
   BRTAActivity.run('Calculating search ratings',async task=>{
     let completed=0;
     await Promise.all([...fits].map(fit=>fit.then(()=>{
       completed++;
       task.stage(Math.round(95*completed/fits.size),'Fitted '+completed+' of '+fits.size+' matching sections…');
     })));
     if(layoutSearchActivity===signature)layoutSearchActivity='';
   },{key:'rating-search',message:'Preparing the rating model for matching sections…'});
 }
 return results;
}


/* BRTA Power Ratings 9.9g */
