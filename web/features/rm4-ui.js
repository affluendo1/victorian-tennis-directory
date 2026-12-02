(function(){'use strict';
const ratings=renderRatings;renderRatings=function(...args){ratings(...args);if(ratingScope==='all'&&!$('#search').value.trim()&&!BRTAOrchestra.isModel(selectedRatingModel()))$('#ratingsHint').textContent='Search a name to explore their rating.'};$('#search').oninput=renderRatings;
const availableChoices=()=>['4melody.2','4foundation.2',
 ...(D?.meta?.association==='wdta'?
   [...(D.meta.rating_rehearsal?.schema===1?['4harmony.2']:[]),'4.2 Orchestra']:[]),
 'RM4.2','RM4.1 Ensemble','RM4b','RM4a','RM3','RM3b',
 ...(rm2Unlocked()?['RM2']:[]),...(rm1Unlocked()?['RM1']:[]),...(ascensionUnlocked()?['RM1000 Ascension']:[])];
function modelFields(id='eightModel'){return '<label class="default-field"><b>Rating model</b><select id="'+id+'" data-rm4-model aria-label="Rating model">'+availableChoices().map(n=>'<option value="'+n+'"'+(['RM1','RM2'].includes(n)?' class="legacy-extra rm2-extra"':'')+'>'+modelDisplayName(n)+'</option>').join('')+'</select></label><span class="model-setting-note">Your selection is saved on this device.</span><p data-rm4-status role="status"></p>'}

async function choose(model,host){const oldModel=localStorage.getItem('brta-rating-model'),status=host?.querySelector('[data-rm4-status]'),controls=[...document.querySelectorAll('[data-rm4-model],[data-automatic841]')];localStorage.setItem('brta-rating-model',model);controls.forEach(x=>x.disabled=true);if(status)status.textContent='Calculating ratings…';try{layoutSearchCache.clear();if(await loadSection(D?.meta?.section_code||choiceValue('sectionSelect')||DATA.defaultSectionCode)===false)throw Error('Could not update the model. Previous settings have been restored.');if(status)status.textContent='Updated and saved on this device.'}catch(error){oldModel==null?localStorage.removeItem('brta-rating-model'):localStorage.setItem('brta-rating-model',oldModel);if(status)status.textContent=error.message}finally{controls.forEach(x=>{x.disabled=false;if(x.hasAttribute('data-rm4-model'))x.value=selectedRatingModel();else x.setAttribute('aria-pressed',String(selectedRatingModel()==='Automatic'))})}}
function change(select){return choose(select.value,select.closest('.settings-group,.eight-reading,.reading-guide'))}
document.addEventListener('click',e=>{const b=e.target.closest('[data-automatic841]');if(b)choose('Automatic',b.closest('.reading-guide'))});

function bind(){for(const x of document.querySelectorAll('[data-rm4-model]')){x.value=x.hasAttribute('data-rm4-model')?selectedRatingModel():String(selectedRatingCentre());x.onchange=()=>change(x)}}
const settings=openSettings;openSettings=function(){settings();const group=[...document.querySelectorAll('#settingsContent .settings-group')].find(e=>e.querySelector('[data-layout-open="methodology"]'));if(group)group.insertAdjacentHTML('afterbegin',modelFields('rm4SettingsModel'));bind()};$('#settingsBtn').onclick=openSettings;
eightBindModel=bind;window.BRTAModelFields={html:modelFields,bind,choices:availableChoices};
const refreshLegacy=async()=>{layoutSearchCache.clear();document.querySelectorAll('[data-legacy-model]').forEach(e=>e.hidden=!legacyModelUnlocked(e.dataset.legacyModel));const saved=localStorage.getItem('brta-rating-model');if((['RM1','RM2'].includes(saved)&&!legacyModelUnlocked(saved)||saved==='RM1000 Ascension'&&!ascensionUnlocked())){localStorage.setItem('brta-rating-model','4melody.2');if(D)await loadSection(D.meta.section_code)}for(const select of document.querySelectorAll('[data-rm4-model]')){select.innerHTML=availableChoices().map(n=>'<option value="'+n+'"'+(['RM1','RM2'].includes(n)?' class="legacy-extra rm2-extra"':'')+'>'+modelDisplayName(n)+'</option>').join('');select.value=selectedRatingModel()}};for(const event of ['brta-extraModels-toggle','brta-module-toggle'])window.addEventListener(event,refreshLegacy);
function targetFor(row,fixture){const f=fixture||currentPredictionMatch(),last=D.rm4?.matches?.map(m=>m.date).filter(Boolean).sort().at(-1)||new Date().toISOString().slice(0,10),date=BRTALayoutModel.sourceDate?.(f?.date)||new Date(Date.parse(last)+7*86400000).toISOString().slice(0,10);const type=/^Doubles/.test(row.label)?'Doubles':'Singles',rules=D.meta.customRules||D.meta.competition_rules;return{type,...(rules?.[type==='Singles'?'singlesFormat':'doublesFormat']?{formatRules:rules[type==='Singles'?'singlesFormat':'doublesFormat']}:{}),home:row.home.split(' / '),away:row.away.split(' / '),target:row.targetGames||6,green:!!D.greenBall,bestOf:row.bestOf||1,matchTiebreak:row.matchTiebreak!==false,position:row.label,round:Number(f?.round)||Math.max(...(D.ratingHistory?.rounds||[]).map(r=>+r.round),0)+1,date}}
function enrich(row,fixture){
 const m=targetFor(row,fixture),model=D.meta.predictionModel||selectedRatingModel();
 let decision=null,calibration=m.formatRules?null:row.p,eta=BRTARM4.logit(row.gameProbability),components=null;
 if(D.orchestra){
  decision=BRTAOrchestra.forecast(D.orchestra,m,window.BRTAOrchestraBundle,window.BRTARM4Frozen,model);
  components=decision.components;
 }else if(D.rm4){
  const result=BRTARM4.forecast(D.rm4,m,window.BRTARM4Frozen,model);
  const scale=model==='RM4.2'&&D.meta?.association==='wdta'?D.meta.rating_rehearsal?.disciplines?.[m.type]?.mainScale:1;
  const outcome=scale&&scale!==1?BRTARM4.scaleOutcome(result.p,result.draw,scale):result;
  calibration=outcome.draw>0?{homeWin:outcome.homeWin,awayWin:outcome.awayWin,draw:outcome.draw}:outcome.homeWin??result.p;
  eta=result.eta;
  components=result.components;
 }
 const forecastDistribution=decision?BRTAOrchestra.distribution(D.orchestra,m,decision,window.BRTAOrchestraBundle,window.BRTARM4Frozen).rows:
  BRTARM4.distribution(eta,{target:m.target,green:m.green,bestOf:m.bestOf,matchTiebreak:m.matchTiebreak,
   formatRules:m.formatRules,native:!!D.rm4},calibration);
 const totals=new Map();let p=0,awayProbability=0,drawProbability=0;
 for(const result of forecastDistribution){
  const key=[result.homeSets,result.awaySets,result.margin].join(':');
  if(!totals.has(key))totals.set(key,{...result,probability:0});
  totals.get(key).probability+=result.probability;
  if(result.draw)drawProbability+=result.probability;
  else if(result.homeWin)p+=result.probability;
  else awayProbability+=result.probability;
 }
 return{...row,p,awayProbability,drawProbability,components,forecastDistribution,scoreDistribution:[...totals.values()]};
}
const math=predictionMath;
window.BRTAForecastRubbers = (home, away, fixture, cache) => math(home, away, false)?.rubbers.map(row => {
  const key = JSON.stringify([fixture.fixtureId, row.label, row.home, row.away]);
  if (!cache.has(key)) {
    const { label, gameProbability, bestOf, targetGames, matchTiebreak, forecastDistribution } = enrich(row, fixture);
    cache.set(key, { label, gameProbability, bestOf, targetGames, matchTiebreak, forecastDistribution });
  }
  return cache.get(key);
});
predictionMath=function(...args){const r=math(...args);if(!r)return r;const rubbers=r.rubbers.map(row=>enrich(row,args[3]));if(args[2]===false)return{rubbers};const order=(D.meta.customRules||D.meta.competition_rules)?.fixtureOrder;return{rubbers,...BRTAPrediction.teamOutcome(rubbers,{order,gamesDecideTies:true,setWinsDecideTies:D.format==='rubbers'||!!D.meta?.competition_rules})}};
const home=openPredictionHome;openPredictionHome=function(team=''){home(team);if(D.meta?.singlesOnly)return;const fixtures=(D.upcomingFixtures||[]).flatMap(g=>(g.fixtures||[]).filter(f=>!fixtureIsBye(f)&&f.status==='Scheduled'&&!findFixtureResult(f,g.round)).map(f=>({...f,round:g.round}))).slice(0,8);$('#predictionContent').insertAdjacentHTML('beforeend','<section class="prediction-outlook"><h3>Upcoming fixtures</h3>'+(fixtures.length?fixtures.map(f=>'<button class="outlook-fixture" type="button" data-predict-id="'+esc(f.fixtureId)+'"><span>Round '+esc(f.round)+'</span><b>'+teamName(f.home)+' vs '+teamName(f.away)+'</b><span>Explore outlook →</span></button>').join(''):'<p class="small-note">No scheduled fixtures remain. Build a custom matchup above.</p>')+'</section>')};
function orchestra85Target(type,home,away,round){const matches=D.orchestra.matches,limit=round==null?Infinity:+round,last=matches.filter(m=>m.round<=limit).map(m=>m.date).sort().at(-1)||'2000-01-01';return BRTAOrchestra.configured(D,{type,home,away,date:new Date(Date.parse(last)+86400000).toISOString().slice(0,10),round:round==null?Math.max(0,...matches.map(m=>m.round))+1:+round+1})}
function orchestra85Matchup(name,opponent,round,html){const m=orchestra85Target('Singles',[name],[opponent],round),r=BRTAOrchestra.forecast(D.orchestra,m,window.BRTAOrchestraBundle,window.BRTARM4Frozen);return html.replace(/(<span>Projected win chance<\/span><b>)\d+%/,'$1'+Math.round(100*r.p)+'%')}
const pairComparison=lab8PairComparison;lab8PairComparison=function(name,opponent,round){const html=pairComparison(name,opponent,round);if(!D.orchestra)return html;const home=name.split(' / '),away=opponent.split(' / ');if(new Set([...home,...away]).size!==4)return html;const r=BRTAOrchestra.forecast(D.orchestra,orchestra85Target('Doubles',home,away,round),window.BRTAOrchestraBundle,window.BRTARM4Frozen);return html.replace(/(<span>Projected win chance<\/span><b>)\d+%/,'$1'+Math.round(100*r.p)+'%')};
const matchup=profileMatchupResult;profileMatchupResult=function(name,opponent,round=null){if(D.orchestra)return orchestra85Matchup(name,opponent,round,matchup(name,opponent,round));if(!D.rm4||round)return matchup(name,opponent,round);const options=D.meta.customRules||D.meta.competition_rules,m=targetFor({label:'Singles 1',home:name,away:opponent,targetGames:options?.setTarget||6,bestOf:options?.singlesBestOf||(D.format==='rubbers'?3:1),matchTiebreak:options?.matchTiebreak!==false}),r=BRTARM4.forecast(D.rm4,m,window.BRTARM4Frozen,D.meta.predictionModel);return matchup(name,opponent,round).replace(/(<span>Projected win chance<\/span><b>)\d+%/,'$1'+Math.round(100*r.p)+'%')};
})();


/* predictions require completed current-section evidence, independently of historical rating priors. */
function predictionEvidenceRounds(round=null){if(!D)return 0;const observations=BRTALayoutModel.observations(D);return new Set(observations.filter(m=>round==null||m.round<=Number(round)).map(m=>m.round)).size}
function predictionEvidenceReady(round=null){return predictionEvidenceRounds(round)>=3}
function predictionEvidenceNotice(){return '<section class="guide-hero prediction-evidence-gate"><span class="guide-tag">Prediction Centre</span><h3>More evidence is on the way</h3><p>Predictions open after three rounds of completed results. Come back when there is more current-season evidence.</p><p>Player ratings remain available as the season develops.</p></section>'}
(function(){
const home=openPredictionHome,math=predictionMath,simulation=simulateRound,comparison=profileMatchupResult,pair=lab8PairComparison;
openPredictionHome=function(...args){if(predictionEvidenceReady())return home(...args);activePredictionMatch=null;selectedPrediction=null;$('#predictionContent').innerHTML=predictionEvidenceNotice();$('#predictionOverlay').classList.remove('hidden');document.body.classList.add('modal-open')};
predictionMath=function(...args){if(!predictionEvidenceReady())return null;return math(...args)};
simulateRound=function(round){if(!predictionEvidenceReady(Number(round)-1))return openPredictionHome();return simulation(round)};
profileMatchupResult=function(name,opponent,round=null){return predictionEvidenceReady(round)?comparison(name,opponent,round):predictionEvidenceNotice()};
lab8PairComparison=function(name,opponent,round=null){return predictionEvidenceReady(round)?pair(name,opponent,round):predictionEvidenceNotice()};
})();
/* BRTA Power Ratings 9.9g */
