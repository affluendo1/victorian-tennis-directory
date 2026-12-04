((root)=>{
  let hooks={},active=null,model=null,returnFocus=null,source=null,cache=new Map(),mode='best';
  const $=s=>document.querySelector(s),E=value=>hooks.escape?hooks.escape(value):String(value??''),T=name=>hooks.teamName?hooks.teamName(name):E(name);
  const pairNames=(names,m)=>names.slice().sort((a,b)=>{const list=[...m.core,...m.emergencies].map(p=>p.name),at=n=>list.includes(n)?list.indexOf(n):999;return at(a)-at(b)||a.localeCompare(b)});
  const person=name=>'<button type="button" class="person tl-person" data-player="'+E(name)+'">'+E(name)+'</button>';
  const ordinal=n=>n==null?'—':n+([11,12,13].includes(n%100)?'th':({1:'st',2:'nd',3:'rd'}[n%10]||'th'));
  function getModel(data,team){if(source!==data){source=data;cache=new Map()}if(!cache.has(team))cache.set(team,VTDTeamLab.build(data,team));return cache.get(team)}
  function summary(m){const s=m.standing;return m.position==null?'No ladder published':ordinal(m.position)+' on the ladder'+(s?.points!=null?' · '+s.points+' points':'')}
  function grid(data){
    const names=VTDTeamLab.teamNames(data).sort((a,b)=>(getModel(data,a).position??999)-(getModel(data,b).position??999)||a.localeCompare(b));
    $('#teamCards').innerHTML='<div class="tl-team-tabs" role="tablist" aria-label="Teams">'+names.map((name,i)=>{const m=getModel(data,name);return '<button role="tab" id="teamTab-'+i+'" aria-controls="teamLabContent" type="button" class="subtab" data-tl-open="'+E(name)+'" aria-selected="false">'+T(name)+' – '+(m.position==null?'—':'#'+m.position)+'</button>'}).join('')+'</div>';
    if(names.length)open(names.includes(active)?active:names[0]);else $('#teamLabContent').innerHTML='<p class="notice">No teams recorded yet.</p>';
  }
  function playerRow(p,index,m,emergency=false){
    const fillIn = emergency || p.emergencyDays.length > 0;
    const slot = emergency ? '<span class="tl-order tl-empty-order" aria-hidden="true"></span>' :
      '<span class="tl-order">'+(p.order??index+1)+'</span>';
    return '<article class="tl-roster-row'+(fillIn?' tl-roster-emergency':'')+'">'+slot+
      '<div class="tl-player-copy"><div class="tl-lineup-name">'+person(p.name)+(fillIn?emergencyPlayerMark():'')+
      '</div><small>'+p.appearances+' tie'+(p.appearances===1?'':'s')+'</small></div><div class="tl-player-power"><b>'+
      (p.singlesPower??p.doublesPower??'—')+'</b></div></article>';
  }
  function pairPosition(m,p){const slots={};for(const day of m.days)for(const r of day.rubbers.filter(r=>r.type==='Doubles'))if(VTDTeamLab.pairKey(String(r[day.side]).split(' / '))===p.key){const n=Number(String(r.position).match(/\d+/)?.[0])||1;slots[n]=(slots[n]||0)+1}return Object.keys(slots).sort((a,b)=>slots[b]-slots[a])[0]||'—'}
  function doublesPanel(m){
   const configurations={};for(const day of m.days){const doubles=day.rubbers.filter(r=>r.type==='Doubles').sort((a,b)=>Number(String(a.position).match(/\d+/)?.[0])-Number(String(b.position).match(/\d+/)?.[0]));const combos=doubles.map(r=>String(r[day.side]).split(' / ').map(n=>{const single=day.rubbers.find(s=>s.type==='Singles'&&s[day.side]===n);return single?'S'+(String(single.position).match(/\d+/)?.[0]||'?'):'D-only'}).join(' + ')).join(' / ');if(combos)configurations[combos]=(configurations[combos]||0)+1}
   const main=Array.from({length:m.rules.doubles},(_,i)=>m.pairs.find(p=>Number(pairPosition(m,p))===i+1)).filter(Boolean),other=m.pairs.filter(p=>!main.includes(p));const card=p=>'<article class="tl-pair-card"><b>D'+pairPosition(m,p)+'</b> '+(root.lab8PairLink?root.lab8PairLink(p.key,null,pairNames(p.names,m).join(' / ')):p.names.map(person).join(' / '))+'<p>'+p.matches+' tie'+(p.matches===1?'':'s')+' – '+p.wins+'–'+p.losses+'</p></article>';return '<section class="tl-section"><h3>Doubles</h3>'+main.map(card).join('')+(other.length?'<details class="clubs9-other-pairs"><summary>Other partnerships</summary>'+other.map(card).join('')+'</details>':'')+'<h4>Usual combinations</h4>'+Object.entries(configurations).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([label,n])=>'<p class="tl-muted">'+E(label)+' – '+n+' tie'+(n===1?'':'s')+'</p>').join('')+'</section>';
  }
  function matrix(m){
    const players=[...new Map([...m.core,...m.emergencies,...m.historical].map(p=>[p.name,p])).values()];
    const fixtures = VTDTeamLab.fixtures(m.data,m.team,true);
    const scored = new Map(m.days.map(day=>[day.id+'|'+day.round,day]));
    const days = fixtures.map(day=>scored.get(day.id+'|'+day.round)||day);
    if(!days.length)return'<p class="tl-empty">Round-by-round selections will appear when scorecards are published.</p>';
    const heading=day=>roundHeading({round:day.round,label:day.label,stage:day.raw?.stage},true).replace(/\s*[·–-]?\s*scheduled\b/gi,'').trim()||'—';
    const head='<tr><th scope="col">Player</th>'+days.map(day=>'<th scope="col"><button type="button" data-tl-fixture="'+E(day.id)+'" '+(day.openable?'':'disabled')+'><b>'+E(heading(day))+'</b><small>'+E(day.opponent)+'</small></button></th>').join('')+'</tr>';
    const body=players.map(p=>'<tr><th scope="row">'+person(p.name)+(p.emergencyOnly?emergencyPlayerMark():'')+'</th>'+days.map(day=>{const pick=day.selected[p.name],label=pick?pick.roles.join(' · '):'—',title=pick?day.label+' · '+pick.roles.map(r=>r[0]==='S'?'Singles '+r.slice(1):'Doubles '+r.slice(1)).join(', ')+(pick.emergency?' · emergency':''):Object.keys(day.selected).length?'Not listed on this scorecard':day.status==='Scheduled'?'Scheduled':'Selection not recorded · '+day.status;return'<td class="'+(pick?'tl-selected'+(pick.emergency?' tl-emergency-cell':''):'tl-not-selected')+'" title="'+E(title)+'">'+(pick?'<span aria-label="'+E(title)+'">'+E(label)+(pick.emergency?' <b>E</b>':'')+'</span>':'<span aria-label="'+E(title)+'">—</span>')+'</td>'}).join('')+'</tr>').join('');
    return'<p class="tl-matrix-legend"><span><i></i> Regular lineup</span><span><i class="tl-legend-emergency"></i> Emergency</span></p><div class="tl-matrix-wrap" tabindex="0" role="region" aria-label="Round-by-round player selections. Scroll horizontally for more rounds."><table class="tl-matrix"><thead>'+head+'</thead><tbody>'+body+'</tbody></table></div><p class="tl-muted">Choose a round to open its scorecard.</p>'+(m.days.some(d=>d.unknown.length||d.uncertainEmergency)?'<p class="tl-muted">Some source scorecards have unnamed players or emergency flags that do not identify a specific partner.</p>':'');
  }
  function pairs(m){
    if(!m.pairs.length)return'<p class="tl-empty">No doubles pairings have been published for this team yet.</p>';
    return'<div class="tl-pair-grid">'+m.pairs.map((pair,i)=>'<article class="tl-pair-card"><div class="tl-pair-kicker">'+(i===0?'Most used partnership':pair.matches===1?'One appearance':pair.matches+' appearances together')+'</div><div class="tl-pair-names">'+pairNames(pair.names,m).map(person).join('<span aria-hidden="true">+</span>')+'</div><p><b>'+pair.wins+' win'+(pair.wins===1?'':'s')+' · '+pair.losses+' loss'+(pair.losses===1?'':'es')+'</b>'+(pair.unfinished?' · '+pair.unfinished+' without a recorded winner':'')+'</p><div class="tl-round-tags">'+pair.rounds.map((r,j)=>'<button type="button" data-tl-fixture="'+E(pair.fixtureIds[j])+'">R'+r+'</button>').join('')+'</div></article>').join('')+'</div>';
  }
  function suggestion(m,finals){
    const selected=VTDTeamLab.suggest(m,finals);
    if(selected.unavailable)return'<p class="tl-empty">'+E(selected.reason)+'</p>';
    const nameRow=(name,i)=>'<li><span>'+i+'</span>'+person(name)+'</li>';
    const roles=name=>{const s=selected.singles.includes(name),d=selected.pairs.some(pair=>pair.names.includes(name));return s&&d?'Singles + doubles':s?'Singles only':d?'Doubles only':'Reserve'};
    return'<div class="tl-suggestion-intro"><h4>'+(m.rules.singles===0?'Doubles squad':finals?'A finals-style squad':'Their strongest regular-day lineup')+'</h4><p>'+(m.rules.singles===0?'Four players; partnerships can repeat across matches.':finals?'Keep the '+m.rules.singles+' strongest singles players and make room for a doubles specialist or reserve.':'Choose the strongest singles players, then find their best doubles combination.')+'</p></div><div class="tl-squad-chips">'+selected.roster.map(name=>'<div>'+person(name)+'<small>'+roles(name)+'</small></div>').join('')+'</div><div class="tl-projection-grid"><div><h4>Singles order</h4><ol class="tl-suggest-singles">'+selected.singles.map((name,i)=>nameRow(name,i+1)).join('')+'</ol></div><div><h4>Doubles pairs</h4>'+(selected.pairs.length?selected.pairs.map((pair,i)=>'<div class="tl-suggest-pair"><span>D'+(i+1)+'</span><div>'+pairNames(pair.names,m).map(person).join('<small> + </small>')+'<small>'+(pair.observed?pair.observed+' recorded appearance'+(pair.observed===1?'':'s')+' together':'Untested partnership · estimated')+(pair.fallback?' · singles Power used where doubles data is missing':'')+'</small></div></div>').join(''):'<p>No doubles are scheduled in this format.</p>')+'</div></div><p class="tl-projection-note">Power-based suggestion. Availability and finals eligibility are not verified.'+(selected.provisional?' Some selected players have limited singles evidence.':'')+(selected.limited?' This large custom format uses a bounded search.':'')+'</p>';
  }
  function open(team){
    const data=hooks.getData();if(!VTDTeamLab.teamNames(data).includes(team))return;
    model=getModel(data,team);active=team;mode='best';returnFocus=document.activeElement;
    $('#teamLabContent').setAttribute('aria-labelledby',[...document.querySelectorAll('[data-tl-open]')].find(b=>b.dataset.tlOpen===team)?.id||'');
    const m=model,points=m.standing?.points,topPair=m.pairs[0];
    const count=(n,word)=>n+' '+word+(n===1?'':word==='loss'?'es':'s'),standing=m.standing,record=standing?[[standing.officialWins??standing.wins,'win'],[standing.officialDraws??(data.meta?.is_archive&&standing.officialWins!=null?null:standing.draws),'draw'],[standing.officialLosses??(data.meta?.is_archive&&standing.officialWins!=null?null:standing.losses),'loss']].filter(([n])=>n!=null).map(([n,label])=>count(n,label)).join(' · '):'';
    $('#teamLabContent').innerHTML='<header class="tl-hero"><div><span class="kicker">'+E(data.meta?.season_label||'')+' · '+E(data.meta?.section_label||'')+'</span><h2 id="teamLabTitle" data-team-name="'+E(team)+'">'+T(team)+'</h2><p class="tl-standing">'+E(summary(m))+'</p><p class="tl-ladder-record">'+record+'</p></div><button class="button secondary" data-team-predict="'+E(team)+'">Predict a lineup</button></header><div class="tl-team-story"><p><b>Highest Rated Player:</b> '+(m.strongest?person(m.strongest.name):'—')+'</p><p><b>Most Used Pair:</b> '+(topPair?(root.lab8PairLink?root.lab8PairLink(topPair.key,null,pairNames(topPair.names,m).join(' / ')):E(topPair.key))+' (D'+pairPosition(m,topPair)+')':'—')+'</p></div><div class="tl-overview-grid"><section class="tl-section" id="tl-squad"><h3>Club Lineup</h3><div class="tl-roster">'+m.core.map((p,i)=>playerRow(p,i,m)).join('')+m.emergencies.filter(p=>!m.core.some(c=>c.name===p.name)).map((p,i)=>playerRow(p,i,m,true)).join('')+'</div>'+(m.historical.length?'<details><summary>Past players</summary>'+m.historical.map((p,i)=>playerRow(p,i,m)).join('')+'</details>':'')+'</section>'+doublesPanel(m)+'</div><section class="tl-section" id="tl-rounds"><h3>Round selections</h3>'+matrix(m)+'</section><section class="tl-section" id="tl-build"><h3>Suggested lineup</h3><div class="tl-build-tabs"><button class="selected" aria-pressed="true" data-tl-mode="best">Best Power lineup</button><button aria-pressed="false" data-tl-mode="finals">Finals-style squad</button></div><div id="teamLabSuggestion">'+suggestion(m,false)+'</div></section>';
    if(localStorage.getItem('vtd-discipline-order')!=='singles'){const grid=$('#teamLabSuggestion .tl-projection-grid');if(grid)grid.prepend(grid.lastElementChild)}
    document.querySelectorAll('[data-tl-open]').forEach(button=>{const selected=button.dataset.tlOpen===team;button.classList.toggle('active',selected);button.setAttribute('aria-selected',String(selected))});
  }
  function close(){}
  function configure(value){hooks=value}
  document.addEventListener('click',event=>{
    const openButton=event.target.closest('[data-tl-open]');if(openButton){open(openButton.dataset.tlOpen);return}
    if(event.target.closest('[data-tl-close]')){close();return}
    const jump=event.target.closest('[data-tl-jump]');if(jump){$('#tl-'+jump.dataset.tlJump)?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});return}
    const fixture=event.target.closest('[data-tl-fixture]');if(fixture){if(fixture.dataset.tlFixture)hooks.openMatch?.(fixture.dataset.tlFixture);return}
    const tab=event.target.closest('[data-tl-mode]');if(tab&&model){mode=tab.dataset.tlMode;$('#teamLabSuggestion').innerHTML=suggestion(model,mode==='finals');if(localStorage.getItem('vtd-discipline-order')!=='singles'){const grid=$('#teamLabSuggestion .tl-projection-grid');if(grid)grid.prepend(grid.lastElementChild)}document.querySelectorAll('[data-tl-mode]').forEach(button=>{button.classList.toggle('selected',button===tab);button.setAttribute('aria-pressed',String(button===tab))});return}
  });
  document.addEventListener('keydown',event=>{const tab=event.target.closest('[data-tl-open]');if(!tab||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const all=[...document.querySelectorAll('[data-tl-open]')],index=all.indexOf(tab),next=event.key==='Home'?0:event.key==='End'?all.length-1:(index+(event.key==='ArrowRight'?1:-1)+all.length)%all.length;open(all[next].dataset.tlOpen);all[next].focus()});
  root.VTDTeamLabUI={configure,renderGrid:grid,open,close};
})(window);
