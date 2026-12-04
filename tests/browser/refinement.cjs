const {JSDOM,VirtualConsole}=require('jsdom');
const fs=require('fs'),path=require('path'),vm=require('vm');
const ROOT=path.resolve(__dirname,'../..');
const errors=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.stack));
const dom=new JSDOM(fs.readFileSync(ROOT+'/index.html','utf8'),{url:'https://affluendo1.github.io/brta-power-ratings/',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc});
const w=dom.window;w.localStorage.setItem('vtd-onboarding-v1','1');
const closeDOM=require('../fixtures/dom-lifecycle.cjs')(w);
w.localStorage.setItem('vtd-rating-model','RM3');w.localStorage.setItem('vtd-rating-centre','1500');
w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
w.CSS={supports:()=>true};w.structuredClone=structuredClone;w.TextEncoder=TextEncoder;
w.Response=Response;w.DecompressionStream=DecompressionStream;w.scrollTo=()=>{};
w.IntersectionObserver=class {observe(){}unobserve(){}disconnect(){}};
w.ResizeObserver=class {observe(){}disconnect(){}};
Object.defineProperty(w.HTMLElement.prototype,'inert',{get(){return this.hasAttribute('inert')},set(value){this.toggleAttribute('inert',!!value)}});
w.HTMLElement.prototype.getClientRects=function(){return this.closest('.hidden,[hidden]')?[]:[{width:100,height:50}]};
w.HTMLElement.prototype.scrollIntoView=function(){};
w.Element.prototype.getAnimations=()=>[];w.document.getAnimations=()=>[];
w.Element.prototype.animate=function(){return{finished:Promise.resolve(),cancel(){},finish(){}}};
const canvas={clearRect(){},fillRect(){},scale(){},stroke(){},beginPath(){},moveTo(){},lineTo(){},fillText(){},measureText:s=>({width:String(s).length*12}),save(){},restore(){},translate(){},rotate(){}};
w.HTMLCanvasElement.prototype.getContext=()=>canvas;w.HTMLMediaElement.prototype.play=()=>Promise.resolve();w.HTMLMediaElement.prototype.pause=function(){};w.HTMLMediaElement.prototype.load=function(){};
w.confirm=()=>true;
w.localStorage.setItem('vtd-following-v1',JSON.stringify({pins:[null,{},false],pending:[null,{}]}));
w.fetch=async url=>{const file=path.join(ROOT,decodeURIComponent(new URL(url,w.document.baseURI).pathname).replace('/brta-power-ratings/',''));if(!fs.existsSync(file))return {ok:false,status:404,json:async()=>null};if(file.endsWith('.gz'))return new Response(fs.readFileSync(file));return{ok:true,json:async()=>JSON.parse(fs.readFileSync(file,'utf8'))}};
const ctx=dom.getInternalVMContext();
for(const s of [...w.document.scripts]){try{vm.runInContext(s.src?fs.readFileSync(path.join(ROOT,decodeURIComponent(new URL(s.src).pathname).replace('/brta-power-ratings/','')),'utf8'):s.textContent,ctx,{filename:s.src||'bootstrap'})}catch(e){errors.push(e.stack)}}
w.addEventListener('error',e=>errors.push(e.error?.stack||e.message));
const tick=()=>new Promise(r=>setTimeout(r,25));

(async()=>{await w.VTDDirectory.ready; await w.VTDDirectory.openOfficial("brta","#brta"); await vm.runInContext("loadSection('UA009')",ctx);await tick();await tick();const assert=require('assert/strict'),run=s=>vm.runInContext(s,ctx),click=s=>{const e=w.document.querySelector(s);assert(e,'Missing '+s);e.click()},escape=()=>w.document.activeElement.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
click('.main-tab[data-page="ratings"]');click('#settingsBtn');click('#showExtrasBtn');await tick();escape();await tick();w.localStorage.setItem('vtd-animations','off');
for(const [tab,view,label]of [['singles','orthographic','BETTER singles'],['pairs','orthographicPairs','BETTER doubles pairs'],['overall','orthographicOverall','BETTER overall']]){
 const button=w.document.querySelector('[data-rating="'+tab+'"]');button.dispatchEvent(new w.MouseEvent('contextmenu',{bubbles:true,cancelable:true}));await tick();await tick();click('[data-rating="'+view+'"]');await tick();const team=w.document.querySelector('#teamFilter');team.value=team.options[1].value;team.dispatchEvent(new w.Event('change',{bubbles:true}));await tick();assert.equal(run('ratingView'),view);assert(w.document.querySelector('#ratingsTitle').textContent.includes(label));assert(w.document.querySelector('#ratingBody [data-lexicon-player]'));team.value='';team.dispatchEvent(new w.Event('change',{bubbles:true}));
}
console.log('All three BETTER tabs preserve their model through team filtering');
click('#ratingBody [data-lexicon-player]');await tick();assert(w.document.querySelector('[data-better-letter]'));assert(w.document.querySelector('[data-better-tennis]'));click('[data-better-letter]');await tick();assert(!w.document.querySelector('#lexiconLab').classList.contains('hidden'));click('[data-lexicon-close]');await tick();console.log('BETTER overall offers Letter Lab / Player Lab through a custom dialog');
const pair=run('D.doubles[0].player'),section=run('D.meta.section_code'),season=run('D.meta.season_id'),otherSection=run('currentCatalog().find(s=>s.section_code!==D.meta.section_code).section_code');const index={version:1,sections:[{sectionCode:section,sectionLabel:'This section',seasonKey:'UA:current',seasonId:season,isCurrent:true,dataPath:'data/brta/site/sections/'+section+'.json'},{sectionCode:otherSection,sectionLabel:'Another section',seasonKey:'UA:current',seasonId:season,isCurrent:true,dataPath:'other.json'},{sectionCode:'OLD001',sectionLabel:'Old section',seasonKey:'UA:old',seasonId:'old',isCurrent:false,dataPath:'old.json'}],entries:[[0,pair,'A',1700,2,0,12,3,2,50,true,0,1700],[1,pair,'B',1800,3,0,18,2,3,40,true,0,1800],[2,pair,'C',1600,1,1,10,10,2,60,true,0,1600]]};const fetchBefore=w.fetch;w.fetch=async url=>String(url).includes('pair-search.json')?{ok:true,json:async()=>index}:fetchBefore(url);
run("ratingView='pairs';ratingScope='all';$('#search').value="+JSON.stringify(pair.split(' / ')[0])+";renderRatings()");await tick();await tick();assert.equal(w.document.querySelectorAll('[data-wide-pair]').length,2);run("setRatingScope('history')");await tick();assert.equal(w.document.querySelectorAll('[data-wide-pair]').length,3);run("ratingView='orthographicPairs';renderRatings()");await tick();assert.equal(run('ratingScope'),'history');assert.equal(w.document.querySelectorAll('[data-lexicon-player]').length,3);console.log('Normal and BETTER pairs search current sections and old seasons without forcing section scope');
const realSource=w.VTDPairSource.source,largeRows=Array.from({length:301},(_,i)=>({player:pair,team:'Team '+i,sectionCode:section,seasonKey:'UA:old',rating:1500}));w.VTDPairSource.source=()=>({rows:largeRows});run("$('#search').value='';renderRatings()");assert.equal(w.document.querySelectorAll('[data-lexicon-player]').length,0);assert(w.document.querySelector('#ratingBody').textContent.includes('Type a name'));run("$('#search').value="+JSON.stringify(pair.split(' / ')[0])+";renderRatings()");assert.equal(w.document.querySelectorAll('[data-lexicon-player]').length,150);click('[data-lexicon-more]');assert.equal(w.document.querySelectorAll('[data-lexicon-player]').length,300);w.VTDPairSource.source=realSource;console.log('Large name searches wait for input and paginate without changing the full-scope ranks');
run("activeHistorySeasonId='UA:old';localStorage.setItem('vtd:brta:history-selection',JSON.stringify({seasonId:'UA:old',sectionCode:D.meta.section_code}))");await w.VTDPairSource.openRow({player:pair,sectionCode:section,isCurrent:true,dataPath:'data/brta/site/sections/'+section+'.json'});await tick();assert.equal(run('activeHistorySeasonId'),null);assert.equal(w.localStorage.getItem('vtd:brta:history-selection'),null);escape();await tick();console.log('Opening the same section code in the current season clears the previous archived selection');
run("ratingScope='section';ratingView='singles';$('#search').value='';renderRatings();switchPage('teams')");await tick();await tick();click('[data-clubs-action="panel"][data-value="stats"]');await tick();assert(w.document.querySelector('.team822-explorer.expanded'));assert(w.document.querySelectorAll('.team822-matches [data-match-id]').length);click('.team822-matches [data-match-id]');await tick();assert.equal(run('activePage'),'teams');escape();await tick();assert.equal(run('activePage'),'teams');assert(w.document.querySelector('.team822-explorer'));assert(w.document.querySelector('.team822-explorer.expanded'));assert(!w.document.querySelector('[data-team822-expand]'));console.log('Team Explorer scorecards preserve Clubs and the full-width explorer');
run("D.upcomingFixtures.push({round:99,fixtures:[{fixtureId:'test822',home:D.standings[0].team,away:D.standings[1].team,status:'Scheduled'}]});openPrediction('test822')");await tick();const choice=w.document.querySelector('[data-predict-pair-check]:checked');assert(choice);const side=choice.dataset.side,pairIndex=+choice.dataset.pair;choice.checked=false;choice.dispatchEvent(new w.Event('change',{bubbles:true}));await tick();assert.equal(run('selectedPrediction.'+side+'.doubles['+pairIndex+'].length'),1);assert(w.document.querySelector('.prediction-not-ready'));const replacement=w.document.querySelector('[data-predict-pair-check][data-side="'+side+'"][data-pair="'+pairIndex+'"]:not(:disabled):not(:checked)');assert(replacement);replacement.checked=true;replacement.dispatchEvent(new w.Event('change',{bubbles:true}));await tick();assert(!w.document.querySelector('.prediction-not-ready'));assert(w.document.querySelector('.prediction-rubber [data-player]'));run("D.doubles=[]");click('.prediction-rubber [data-projection-pair]');await tick();assert(w.document.body.textContent.includes('This pair has never been played before.'));escape();await tick();escape();await tick();console.log('Prediction uses compact checkbox pairings, incomplete selection stays incomplete, and unknown pairs explain their status');
run("VTDShareCards.open('result',D.results.flatMap(r=>r.fixtures).find(f=>f.status==='Completed').fixtureId)");await tick();const ratio=w.document.querySelector('#share82Ratio'),font=w.document.querySelector('#share82Font');for(const [r,dims]of Object.entries(w.VTDRefinement.layouts)){ratio.value=r;ratio.dispatchEvent(new w.Event('input',{bubbles:true}));assert.equal(w.document.querySelector('#share82Canvas').width,dims.w);assert.equal(w.document.querySelector('#share82Canvas').height,dims.h)}font.value='Georgia';font.dispatchEvent(new w.Event('input',{bubbles:true}));assert(canvas.font.includes('Georgia'));escape();await tick();console.log('Share previews adapt to every ratio and use the selected font');
// exercise the font rules as well as DOM values: a display font can disguise
// an otherwise correct English result without changing textarea.value.
const languageStyle=w.document.createElement('style');languageStyle.textContent=fs.readFileSync(ROOT+'/Definitely nothing here/web/optional/ambient.css','utf8').split('\n').slice(0,3).join('\n');w.document.head.append(languageStyle);
run("AmbientPresentation.language(true)");await tick();await tick();assert(w.document.querySelector('#kavac822'));click('[data-kavac-open]');
const input=w.document.querySelector('#kavac822Input'),output=w.document.querySelector('#kavac822Output'),direction=w.document.querySelector('#kavac822Direction');
const translate=()=>input.dispatchEvent(new w.Event('input',{bubbles:true}));
const assertReadable=()=>{for(const element of [input,output])assert(!w.getComputedStyle(element).fontFamily.includes('KavacDisplay'),'Translator must display literal characters');assert.equal(w.document.querySelector('#kavac822 header b').textContent,'Kâvąc translator');assert.equal(input.placeholder,'Paste or type text')};
assert(w.getComputedStyle(w.document.querySelector('#search')).fontFamily.includes('KavacDisplay'),'Ordinary site inputs retain the language font');
input.value=w.AmbientParameters.translate('Settings');translate();await tick();await tick();assert.equal(output.value.toLowerCase(),'settings');assertReadable();
direction.value='encode';direction.dispatchEvent(new w.Event('change',{bubbles:true}));input.value='Settings are available';translate();const encoded=output.value;assert.equal(encoded,w.AmbientParameters.translate(input.value));await tick();assert.equal(output.value,encoded);assertReadable();
direction.value='decode';direction.dispatchEvent(new w.Event('change',{bubbles:true}));input.value=encoded;translate();run("document.querySelector('#ratingsDesc').textContent='Settings are available'");await tick();await tick();assert.equal(output.value,'Settings are available');assertReadable();
const name=run('D.singles[0].player');input.value=w.AmbientParameters.register(name,true);const names=w.document.querySelector('#kavac822Names');names.checked=true;names.dispatchEvent(new w.Event('change',{bubbles:true}));await tick();assert.equal(output.value,name);assertReadable();
escape();await tick();assert(w.document.querySelector('#kavac822 section').hidden);run("AmbientPresentation.language(false)");await new Promise(r=>setTimeout(r,260));assert(!w.document.querySelector('#kavac822'));languageStyle.remove();console.log('Floating translator keeps literal text/fonts in both directions across page mutations, decodes names, and disappears');
w.localStorage.setItem('vtd-more-settings-v1',JSON.stringify({black:true}));click('#settingsBtn');assert(w.document.querySelector('#black822Accent'));const colour=w.document.querySelector('#black822Accent');colour.value='#00aa88';colour.dispatchEvent(new w.Event('input',{bubbles:true}));assert(w.document.querySelector('#black822AccentStyle').textContent.includes('#00aa88'));assert(w.document.querySelector('#black822AccentStyle').textContent.includes(':not([data-ms-void])'));escape();await tick();console.log('Unlocked Black + exposes an accent control without recolouring the void theme');

const mount=w.VTDClubMap.mountNetwork;
let mapSignal, finishMount;
w.VTDClubMap.mountNetwork=(container,clubs,onSelect,{signal})=>{
  assert(container.isConnected);assert(clubs.length);
  mapSignal=signal;
  return new Promise(resolve=>{finishMount=resolve});
};
click('[data-clubs-action="panel"][data-value="overview"]');await tick();
assert(w.document.querySelector('#clubs9Map'));
assert(w.document.querySelector('[aria-label="Map key"]'));
assert(mapSignal&&!mapSignal.aborted);
for(let i=0;i<30&&!w.document.querySelector('.clubs9-history-verdict');i++)await tick();
assert(w.document.querySelector('.clubs9-history-verdict'), 'Clubs retains the historical ladder comparison');
assert.doesNotMatch(w.document.querySelector('[data-clubs-history-stats]').textContent,
  /W–D–L|premierships|finals entries/i, 'Historical club totals stay in Diagnostics');
click('[data-clubs-action="panel"][data-value="participation"]');await tick();
assert(mapSignal.aborted);
finishMount({focusSelected(){}});await tick();
assert(!w.document.querySelector('#clubs9Map'));
w.VTDClubMap.mountNetwork=mount;
console.log('Clubs overview cancels an in-flight map when leaving the tab');

const pastGroups=[...w.document.querySelectorAll('.clubs9-past-block details')];
assert(pastGroups.length>1);
const pastGroup=pastGroups[1],originSeason=run('activeHistorySeasonId'),originCode=run('D.meta.section_code');
const originLabel=pastGroup.dataset.seasonLabel;
pastGroup.open=true;
const originEntry=pastGroup.querySelector('[data-clubs-action="entry"]:not(:disabled)');
assert(originEntry);
const originTeam=originEntry.querySelector('small:last-child').textContent;
const realFetch=w.fetch;
let releaseArchive,enteredFetch=false;
w.fetch=async url=>{
 if(String(url).includes('data/brta/archive/site/sections/')){
  enteredFetch=true;
  await new Promise(resolve=>releaseArchive=resolve);
 }
 return realFetch(url);
};
originEntry.click();
for(let i=0;i<8&&!enteredFetch;i++)await tick();
assert(enteredFetch,'The chosen entry must fetch an archive section');
for(let i=0;i<6;i++)await tick();
assert(!w.document.querySelector('#modeSwitchOverlay').classList.contains('hidden'));
assert.equal(run('D.meta.section_code'),originCode);
releaseArchive();w.fetch=realFetch;
for(let i=0;i<40&&!w.document.querySelector('#modeSwitchOverlay').classList.contains('hidden');i++)await tick();
assert(w.document.querySelector('#modeSwitchOverlay').classList.contains('hidden'));
assert.notEqual(run('activeHistorySeasonId'),originSeason);
assert(w.document.querySelector('#clubs9TeamRatings'));
click('[data-clubs-action="return"]');
for(let i=0;i<40&&run('D.meta.section_code')!==originCode;i++)await tick();
await tick();await tick();
assert.equal(run('activeHistorySeasonId'),originSeason);
assert.equal(run('D.meta.section_code'),originCode);
const restored=[...w.document.querySelectorAll('.clubs9-past-block details')].find(g=>g.dataset.seasonLabel===originLabel);
assert(restored.open);
assert.equal(w.document.activeElement.querySelector('small:last-child').textContent,originTeam);
w.fetch=async url=>String(url).includes('data/brta/archive/site/sections/')?{ok:false,status:404}:realFetch(url);
restored.querySelector('[data-clubs-action="entry"]:not(:disabled)').click();
await tick();await tick();
assert.equal(run('D.meta.section_code'),originCode);
assert.match(w.document.querySelector('[data-clubs-navigation]').textContent,/could not be opened/i);
assert(w.document.querySelector('#modeSwitchOverlay').classList.contains('hidden'));
w.fetch=realFetch;
console.log('Archived team navigation waits for data, restores the exact Participation entry and recovers from failed loads');
if(errors.length)throw Error(errors.join('\n'));console.log('8.2.2 UI checks passed without runtime errors');closeDOM();})().catch(e=>{console.error(e.stack);console.error(errors);closeDOM();process.exitCode=1});
