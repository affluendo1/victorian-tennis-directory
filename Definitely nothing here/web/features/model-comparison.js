(function(){'use strict';
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function stripRatings(value){if(Array.isArray(value))return value.map(stripRatings);if(!value||typeof value!=='object')return value;const out={};for(const [k,v]of Object.entries(value)){if(/rating|power|^se$|^lo$|^hi$|^avg$|^best4$|individualAverage|pairEffect|strengthOfSchedule|resultsExpectation|playerInsights|teamInsights|matchupMatrix|topMover|biggestDrop|topPerformance|biggestUpset|^rank$|^band$|^leader$|^rm4$|^orchestra$/i.test(k))continue;out[k]=stripRatings(v)}return out}
function table(rows){const keys=['player','team','rating','se','matches','wins','losses','gf','ga'];return '<div class="scroll"><table><thead><tr><th>Rank</th>'+keys.map(k=>'<th>'+escape(k)+'</th>').join('')+'</tr></thead><tbody>'+rows.map((r,i)=>'<tr><td>'+(i+1)+'</td>'+keys.map(k=>'<td>'+escape(r[k])+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function ratingBlock(data,name){let html='<section class="model-comparison" data-model="'+escape(name)+'"><h2>'+escape(modelDisplayName(name))+'</h2>';const views=[['singles','Singles'],['doublesPlayers','Individual doubles'],['pairs','Pairs'],['overall','Overall']];for(const [v,title]of views)html+='<h3>'+title+' · latest</h3>'+table(VTDHistory.withMovement(data,v));for(const r of VTDHistory.snapshotRounds(data,'singles')){html+='<details><summary>Round '+escape(r.round)+'</summary>';for(const [v,title]of views)html+='<h4>'+title+'</h4>'+table(VTDHistory.withMovement(data,v,+r.round));html+='</details>'}return html+'<details><summary>Computed rating data</summary><pre>'+escape(JSON.stringify({meta:data.meta,singles:data.singles,doublesIndividuals:data.doublesIndividuals,doubles:data.doubles,ratingHistory:data.ratingHistory,doublesRatingHistory:data.doublesRatingHistory},null,2))+'</pre></details></section>'}
function ultra(data){const copy=structuredClone(data),O=window.VTDOrthography;const apply=(rows,pair=false)=>(rows||[]).map(r=>({...r,rating:(pair?O.analysePair(r.player):O.analyse(r.player)).score,se:undefined,lo:undefined,hi:undefined})).sort((a,b)=>b.rating-a.rating||a.player.localeCompare(b.player));copy.singles=apply(copy.singles);copy.doublesIndividuals=apply(copy.doublesIndividuals);copy.doubles=apply(copy.doubles,true);for(const k of Object.keys(copy.ratingHistory?.tables||{}))copy.ratingHistory.tables[k]=apply(copy.ratingHistory.tables[k]);for(const t of Object.values(copy.doublesRatingHistory?.tables||{})){t.doublesPlayers=apply(t.doublesPlayers);t.pairs=apply(t.pairs,true)}for(const [name,points]of Object.entries(copy.ratingHistory?.players||{}))for(const point of points)point[1]=O.analyse(name).score;copy.meta={...copy.meta,modelChoice:'RM3ultra',ratingModel:'RM3ultra'};return copy}
function exportComparison(target=D,activity=null){
 if(!auxiliaryEnabled()||!target||document.body.classList.contains('section-loading'))return;
 const work=task=>writeComparison(target,task);
 return activity?work(activity):VTDActivity.run('Comparing rating models',work);
}
async function writeComparison(data,task){
 const source=layoutSources.get(data)||data,models=window.VTDModelFields.choices(),status=document.querySelector('#comparisonExportStatus');
 const clean=stripRatings(source);
 let html=VTDLayoutModel.report(clean,VTDHistory,{withoutRatings:true});
 let blocks='<h1>Rating model comparison</h1><p>Every model below uses the same section results. '+(source.meta?.is_archive?'':'Round tables use only that round’s available evidence. ')+'Provisional players are included.</p>';
 for(const [index,name] of models.entries()){
   if(!auxiliaryEnabled())return false;
   const message='Computing '+modelDisplayName(name)+' ('+(index+1)+' of '+models.length+')…';
   if(status)status.textContent=message;
   task.stage(60+Math.floor(30*index/models.length),message);
   blocks+=ratingBlock(await layoutApplyModel(source,name),name);
 }
 if(window.VTDUltraAvailable?.())blocks+=ratingBlock(ultra(await layoutApplyModel(source,'4melody.2')),'RM3ultra');
 if(!auxiliaryEnabled())return false;
 task.stage(95,'Preparing the report download…');
 html=html.replace('</html>',blocks+'</html>');
 downloadFile(html,(data.meta.section_label+'-rating-model-comparison').replace(/[^\w-]+/g,'-')+'.html','text/html;charset=utf-8');
 if(status)status.textContent='Comparison export ready.';
}
$('#exportSectionBtn')?.addEventListener('contextmenu',e=>{if(!auxiliaryEnabled()||document.body.classList.contains('section-loading'))return;e.preventDefault();let o=document.querySelector('#modelComparisonOverlay');if(!o){o=document.createElement('div');o.id='modelComparisonOverlay';o.className='overlay hidden';document.body.append(o)}o.innerHTML='<div class="overlay-backdrop" data-comparison-close></div><section class="settings-sheet" role="dialog" aria-modal="true" aria-label="Section export"><button class="close-btn" data-comparison-close aria-label="Close">×</button><h2>Compare rating models</h2><p>Section facts, then model ratings and round history.</p><button class="button primary" id="comparisonExportGo">Export comparison edition</button><p id="comparisonExportStatus" role="status"></p></section>';o.classList.remove('hidden');VTDOverlays.lock(o);const close=()=>{o.classList.add('hidden');VTDOverlays.unlock(o)};o.querySelectorAll('[data-comparison-close]').forEach(b=>b.onclick=close);VTDOverlays.register(o.id,close);o.querySelector('#comparisonExportGo').onclick=async e=>{e.target.disabled=true;try{await exportComparison()}catch(error){o.querySelector('#comparisonExportStatus').textContent=error.message}finally{e.target.disabled=false}};o.querySelector('#comparisonExportGo').focus()});
window.addEventListener('vtd-module-toggle',()=>{if(!auxiliaryEnabled()&&document.querySelector('#modelComparisonOverlay:not(.hidden)'))close('#modelComparisonOverlay')});
window.VTDModelComparison={export:exportComparison,stripRatings};
})();
