(function(){
 const normal=renderRatings;let history=null,historyError=null,historyPending=false;
 window.addEventListener('vtd-association-change',()=>{history=null;historyError=null;historyPending=false});
 function rowsForHistory(){
   if(history)return history;
   if(historyError||historyPending)return null;
   const association=window.VTDData?.currentId();
   historyPending=true;
   const load=async task=>{
     try{
       const response=await (window.VTDData?.fetch||fetch)('data/archive/rating-search.json?v='+encodeURIComponent(associationData().globalSync.checkedAt||''),{cache:'no-store'},association);
       if(!response.ok)throw Error('Search statistics are not available yet.');
       const data=await response.json();
       task?.stage(75,'Preparing historical rating statistics…');
       if(association!==window.VTDData?.currentId())return null;
       history={};
       for(const cohort of ['all','ranked']){
         history[cohort]={};
         for(const [view,rows] of Object.entries(data[cohort]))history[cohort][view]=rows.map(([section,player,team,rating,wins,losses,gf,ga,qualified])=>({...data.sections[section],player,team,rating,wins,losses,gf,ga,qualified}));
       }
     }catch(error){if(association===window.VTDData?.currentId()){history=null;historyError=error.message}return false}
     finally{if(association===window.VTDData?.currentId()){historyPending=false;if(ratingScope==='history')renderRatings()}}
   };
   if(activePage==='ratings')BRTAActivity.run('Loading historical ratings',load);else load();
   return null;
 }
 renderRatings=function(){const q=$('#search').value.trim().toLowerCase(),rule=BRTASearchCommands.commands[q];if(!rule||ratingView.startsWith('orthographic')||q.includes('score')){normal();return}
 renderRatingRoundNotice();let rows=[],notice='',external=ratingScope!=='section';
 if(ratingScope==='history'){const data=rowsForHistory();rows=data?.[showProv?'all':'ranked']?.[ratingView]||[];notice=historyError||(historyPending?'Loading all-history rating statistics…':'')}
 else if(ratingScope==='all'){const archived=activeHistorySeasonId?archiveGlobalRows():null;rows=archived&&!archived.rows?[]:globalRatingRows(archived?.rows);if(archived&&!archived.rows){rows=[];notice=archived.error?'Could not load this season.':'Loading sections…'}}
 else rows=currentRows().rows;
 rows=rows.filter(r=>ratingScope==='section'||(!r.is_custom&&!String(r.sectionCode||'').startsWith('local-'))).map(r=>({...r,wins:r.wins??((r.s?.wins||0)+(r.d?.wins||0)),losses:r.losses??((r.s?.losses||0)+(r.d?.losses||0)),gf:r.gf??((r.s?.gf||0)+(r.d?.gf||0)),ga:r.ga??((r.s?.ga||0)+(r.d?.ga||0))})).filter(r=>showProv||(external?r.qualified:BRTAHistory.qualified(r,ratingView))).filter(r=>external||!$('#teamFilter').value||r.team===$('#teamFilter').value);
 const result=BRTASearchCommands.select(rows,q);$('#ratingsTitle').textContent=ratingInfo[ratingView][0]+' · '+q;$('#ratingsDesc').textContent=(ratingScope==='history'?'All published association history · published RM3 ratings':ratingScope==='all'?'All sections in this season':'This section')+'. Ranked entries only unless Provisional entries is enabled.';$('#ratingsHint').textContent=external?'Section ratings are fitted independently.':'';$('#teamFilter').disabled=external;renderBandInfo({bounds:[]});$('#ratingFilters').classList.remove('hidden');
 $('#ratingHead').innerHTML='<tr><th>Player / pair</th><th>Team</th>'+(external?'<th>Section / season</th>':'')+'<th>Power</th><th>W–L</th><th>Game %</th></tr>';
 $('#ratingBody').innerHTML=result.map(r=>'<tr><td>'+(external?globalPersonButton(r):ratingView==='pairs'?lab8PairLink(r.player,ratingRound):ratingPerson(r))+'</td><td>'+teamName(r.team)+'</td>'+(external?'<td>'+esc([r.sectionLabel,r.competitionLabel,r.seasonLabel].filter(Boolean).join(' · '))+'</td>':'')+'<td><b>'+r.rating+'</b></td><td>'+r.wins+'–'+r.losses+'</td><td>'+(r.gf+r.ga?(100*r.gf/(r.gf+r.ga)).toFixed(1)+'%':'—')+'</td></tr>').join('')||'<tr><td colspan="6">'+esc(notice||'No eligible entries.')+'</td></tr>';
 };
 const options=renderRatingOptions;renderRatingOptions=function(){options();let host=$('#searchCommandHelp');if(!host){host=document.createElement('section');host.id='searchCommandHelp';$('#searchOptionsOverlay .search-options-sheet').append(host)}host.innerHTML='<h3>Search commands</h3><p>Type a command in the player search. Singular rating commands include ties; plural commands show up to 10 entries. Commands follow the selected scope and provisional-entry setting.</p><dl>'+Object.keys(BRTASearchCommands.commands).filter(c=>!c.includes('score')).map(c=>'<dt><code>'+c+'</code></dt><dd>'+({':best-wl':'Best win percentage; most wins breaks ties.',':worst-wl':'Worst win percentage; most losses breaks ties.',':highest-game-percentage':'Highest share of games won.',':lowest-game-percentage':'Lowest share of games won.'}[c]|| (c.includes('lowest')?'Lowest':'Highest')+' rating'+(c.endsWith('ratings')?'s · top 10.':'.'))+'</dd>').join('')+'</dl>'};
 $('#search').oninput=renderRatings;
})();
/* BRTA Power Ratings 9.9g */
