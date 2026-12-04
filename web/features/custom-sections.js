(function(root){
  'use strict';
  const STORE='vtd-custom-sections-v1',M=root.CustomSectionModel,T=root.CustomSectionTools,$=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),id=()=>root.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  const payloadCache=new Map(),editorViews=new Map();
  let rosterText='',rosterReplace=false,rosterRenumber=false,rosterPreview=null;
  let pendingEditorView=null,viewedSectionId=null;
  let unlocked=true,sections=null,draft=null,tab='setup',roundId=null,fixtureId=null,dirty=false,importPreview=null,importText='',importNumber=1,importDate='';
  const enabled=()=>true;
  const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
  function read(){
    if(sections)return sections;
    const raw=localStorage.getItem(STORE);
    try{
      sections=raw?JSON.parse(raw):[];
      if(!Array.isArray(sections))throw Error();
      // old backups can contain TROLS's internal missing-name codes. match records reference
      // player IDs, so friendly, unique display names leave their results intact.
      for(const s of sections){
        const used=new Set((s.players||[]).filter(p=>!root.VTDPlayerDisplay?.isUnknown(p.name)).map(p=>String(p.name).toLowerCase()));
        for(const p of s.players||[]){
          if(!root.VTDPlayerDisplay?.isUnknown(p.name))continue;
          p.noCode=true;
          const team=(s.teams?.find(t=>t.id===p.teamId)?.name||'Unassigned').replace(/\//g,' ').replace(/\s+/g,' ').trim().slice(0,105);
          const label='Unidentified player ('+team+')';
          let display=label,n=2;
          while(used.has(display.toLowerCase()))display='Unidentified player ('+team+' '+n++ +')';
          p.name=display;used.add(display.toLowerCase());
        }
      }
      return sections;
    }catch(e){throw Error('The saved custom-section data could not be read. Import a backup to restore it.')}
  }
  function persist(next){localStorage.setItem(STORE,JSON.stringify(next));sections=next;payloadCache.clear();root.dispatchEvent(new Event('vtd-custom-sections-change'))}
  const metadata=s=>({section_code:s.id,section_label:s.name,competition_code:'LOCAL',competition_label:'Custom Competitions - '+(s.season||'Custom season'),season_id:s.id,season_label:s.season||'Custom season',competition_name:(typeof s.competition==='string'&&s.competition.trim())||s.season||'Custom Competition',is_custom:true});
  function catalog(){if(!enabled())return [];try{return read().map(metadata)}catch(e){return []}}
  function payload(code){const section=read().find(s=>s.id===code);if(!section)throw Error('This custom section is not saved in this browser.');if(!payloadCache.has(code))payloadCache.set(code,M.build(section));return payloadCache.get(code)}
  function editable(section){const next=M.clone(section);for(const r of next?.rounds||[])for(const f of r.fixtures||[]){const seen=new Set();for(const [index,m] of (f.rubbers||[]).entries()){if(!m.id||seen.has(m.id)){const key='match-'+f.id+'-'+index;let suffix=1;m.id=key;while(seen.has(m.id))m.id=key+'-'+suffix++}seen.add(m.id)}}return next}
  function section(){return draft}
  const round=()=>draft?.rounds.find(r=>r.id===roundId),fixture=()=>round()?.fixtures.find(f=>f.id===fixtureId);
  function options(rows,value,blank='Choose…'){return '<option value="">'+esc(blank)+'</option>'+rows.map(r=>'<option value="'+esc(r.id)+'" '+(r.id===value?'selected':'')+'>'+esc(r.name)+'</option>').join('')}
  const select=(key,rows,value,extra='')=>'<select data-ca="'+key+'" '+extra+'>'+options(rows,value)+'</select>';
  const field=(label,html)=>'<label class="ca-field"><span>'+label+'</span>'+html+'</label>';
  const input=(key,value,type='text',extra='')=>'<input data-ca="'+key+'" type="'+type+'" value="'+esc(value)+'" '+extra+'>';
  const button=(action,label,cls='secondary',extra='')=>'<button type="button" class="button '+cls+'" data-ca-action="'+action+'" '+extra+'>'+label+'</button>';
  function ensureOverlay(){if($('#customAdminOverlay'))return;const el=document.createElement('div');el.id='customAdminOverlay';el.className='overlay hidden';el.innerHTML='<div class="overlay-backdrop" data-ca-action="close"></div><section class="ca-sheet" role="dialog" aria-modal="true" aria-labelledby="caTitle"><header class="ca-head"><div><div class="kicker">YOUR TENNIS WORLD</div><h2 id="caTitle">Custom Competitions</h2></div>'+button('close','×','secondary','aria-label="Close creator"')+'</header><div id="caMessage" role="status" aria-live="polite"></div><div id="caBody"></div></section>';document.body.appendChild(el);el.addEventListener('click',click);el.addEventListener('change',change);el.addEventListener('input',inputEvent);el.addEventListener('keydown',e=>{if(e.key==='Enter'&&['score-h','score-a'].includes(e.target.dataset.ca)){e.preventDefault();const fields=[...el.querySelectorAll('input[data-ca="score-h"],input[data-ca="score-a"]')],next=fields[fields.indexOf(e.target)+1];next?.focus();next?.select();}});}
  function message(text,error=false){const box=$('#caMessage');if(box){box.textContent=text;box.className=text?'ca-message '+(error?'ca-error':'ca-success'):''}}
  function mountInline(host){
    ensureOverlay();
    const editor=$('#customAdminOverlay'), sheet=editor.querySelector('.ca-sheet');
    const closeButton=sheet.querySelector('.ca-head [data-ca-action=close]');
    closeButton.textContent=host?'Back to Stats':'×';
    closeButton.setAttribute('aria-label',host?'Back to Stats':'Close creator');
    (host||document.body).append(editor);
    editor.classList.toggle('overlay',!host);
    editor.classList.toggle('vtd-inline-editor',!!host);
    if(host){sheet.removeAttribute('role');sheet.removeAttribute('aria-modal');}
    else{sheet.setAttribute('role','dialog');sheet.setAttribute('aria-modal','true');}
  }
  function open(){
    if(!enabled())return;
    unlocked=true;
    const inline=window.VTDDirectory?.showEditor();
    mountInline(inline||null);
    $('#customAdminOverlay').classList.remove('hidden');
    if(!inline)document.body.classList.add('modal-open');
    message('');render();
  }
  const RETURN_VIEW_KEY='vtd-editor-return-8541';
  function rememberEditorView(view){
    if(!view?.sectionId)return;
    editorViews.set(view.sectionId,view);
    try{sessionStorage.setItem(RETURN_VIEW_KEY,JSON.stringify(view))}catch{}
  }
  function previousEditorView(code){
    if(editorViews.has(code))return editorViews.get(code);
    try{const view=JSON.parse(sessionStorage.getItem(RETURN_VIEW_KEY)||'null');return view?.sectionId===code?view:null}catch{return null}
  }
  function focusTargets(scope,focus){
    return [...scope.querySelectorAll('input,select,button,textarea')].filter(el=>
      el.tagName===focus.tag&&el.id===focus.id&&Object.entries(focus.keys).every(([key,value])=>el.dataset[key]===value)&&
      Object.keys(el.dataset).length===Object.keys(focus.keys).length);
  }
  const editorScroller=body=>body.closest('.vtd-inline-editor')?(document.scrollingElement||document.documentElement):body;
  const editorViewport=(body,scroller)=>scroller===body?body.getBoundingClientRect():{top:0,bottom:root.innerHeight};
  function captureEditorView(){
    const body=$('#caBody'),active=document.activeElement,match=active?.closest?.('.ca-rubber[data-ca-match-id]');
    const scroller=editorScroller(body),viewport=editorViewport(body,scroller),available=[...body.querySelectorAll('.ca-rubber[data-ca-match-id]')];
    const visible=available.filter(el=>{const box=el.getBoundingClientRect();return box.bottom>viewport.top+15&&box.top<viewport.bottom});
    const anchor=(match&&visible.includes(match)?match:null)||visible.sort((a,b)=>Math.abs(a.getBoundingClientRect().top-viewport.top)-Math.abs(b.getBoundingClientRect().top-viewport.top))[0];
    const focus=active&&body.contains(active)&&(active.id||active.dataset.ca||active.dataset.caAction)?
      {matchId:match?.dataset.caMatchId||null,tag:active.tagName,id:active.id,keys:{...active.dataset}}:null;
    if(focus)focus.index=focusTargets(match||body,focus).indexOf(active);
    return {sectionId:draft.id,tab,roundId,fixtureId,scroll:scroller.scrollTop,
      navScroll:body.querySelector('.ca-round-nav')?.scrollTop||0,
      openMatches:[...body.querySelectorAll('.ca-rubber[data-ca-match-id]')].filter(el=>el.querySelector('.ca-match-details')?.open).map(el=>el.dataset.caMatchId),
      openOthers:[...body.querySelectorAll('details:not(.ca-match-details)')].map(el=>el.open),
      anchor:anchor?{matchId:anchor.dataset.caMatchId,top:anchor.getBoundingClientRect().top-viewport.top}:null,focus};
  }
  function restoreEditorView(view){
    const body=$('#caBody');if(!view||!body)return;
    const matches=[...body.querySelectorAll('.ca-rubber[data-ca-match-id]')];
    const open=new Set(view.openMatches||[]);
    matches.forEach(el=>{const details=el.querySelector('.ca-match-details');if(details)details.open=open.has(el.dataset.caMatchId)});
    body.querySelectorAll('details:not(.ca-match-details)').forEach((el,i)=>{if(view.openOthers)el.open=!!view.openOthers[i]});
    const scroller=editorScroller(body);
    const scrollTo=top=>{
      if(typeof scroller.scrollTo==='function')scroller.scrollTo({top,behavior:'instant'});
      else scroller.scrollTop=top;
    };
    const locate=()=>{
      scrollTo(Number(view.scroll)||0);
      const nav=body.querySelector('.ca-round-nav');if(nav)nav.scrollTop=Number(view.navScroll)||0;
      const anchor=matches.find(el=>el.dataset.caMatchId===view.anchor?.matchId);
      if(anchor){const diff=anchor.getBoundingClientRect().top-editorViewport(body,scroller).top-Number(view.anchor.top);scrollTo(scroller.scrollTop+diff)}
    };
    locate();
    const f=view.focus;
    if(f){
      const scope=matches.find(el=>el.dataset.caMatchId===f.matchId)||body;
      const candidate=f.keys&&focusTargets(scope,f)[f.index??0];
      candidate?.focus?.({preventScroll:true});
    }
    locate();
  }
  function openSection(code){if(!enabled())return;rosterText='';rosterPreview=null;const saved=read().find(s=>s.id===code);if(!saved)return;if(dirty&&!confirm('Discard unsaved changes and return to this section?'))return;const view=previousEditorView(code);draft=editable(saved);tab=view?.tab||'setup';roundId=draft.rounds.some(r=>r.id===view?.roundId)?view.roundId:null;fixtureId=draft.rounds.flatMap(r=>r.fixtures).some(f=>f.id===view?.fixtureId)?view.fixtureId:null;dirty=false;pendingEditorView=view||null;open();}
  function openFixture(id){
    const saved=read().find(section=>section.id===viewedSectionId);
    const target=saved?.rounds.find(round=>round.fixtures.some(fixture=>fixture.id===id));
    if(!enabled()||!target)return;
    if(draft?.id!==saved.id){
      if(dirty&&!confirm('Discard unsaved changes and open this fixture?'))return;
      draft=editable(saved);
      rosterText='';rosterPreview=null;dirty=false;
    }
    const draftRound=draft.rounds.find(round=>round.id===target.id);
    if(!draftRound?.fixtures.some(fixture=>fixture.id===id)){
      open();
      message('This fixture was removed in your unsaved changes.',true);
      return;
    }
    tab='rounds';roundId=draftRound.id;fixtureId=id;pendingEditorView=null;
    open();
    eightRaise($('#customAdminOverlay'));
    return true;
  }
  function bindHeader(code=viewedSectionId){viewedSectionId=code;const btn=$('#customEditorBtn');if(!btn||btn.hasAttribute('data-vtd-editor'))return;btn.classList.toggle('hidden',!enabled()||!code);btn.onclick=()=>openSection(viewedSectionId);}
  function close(){
    if(dirty&&!confirm('Close without saving your section changes?'))return false;
    const code=draft?.id,exists=!!code&&read().some(s=>s.id===code);
    if(exists)rememberEditorView(captureEditorView());
    dirty=false;draft=null;pendingEditorView=null;
    $('#customAdminOverlay').classList.add('hidden');
    if(!document.querySelector('.overlay:not(.hidden)'))document.body.classList.remove('modal-open');
    // the section behind the editor should always be the saved competition just edited.
    if(window.VTDDirectory?.isEditor()){void VTDDirectory.openCustom(exists?code:null);return true;}
    if(exists)root.dispatchEvent(new CustomEvent('vtd-custom-section-open',{detail:code}));
    return true;
  }
  function bindSettings(){const host=$('#customAdminSettings');if(!host)return;host.classList.add('hidden');host.innerHTML=''}
  function newSection(){return {id:'local-'+id(),name:'New section',season:'My season',doublesSurnames:false,format:'sets',setTarget:6,doublesTarget:6,singlesBestOf:1,doublesBestOf:1,singlesSlots:4,doublesSlots:2,teams:[],players:[],rounds:[],updatedAt:new Date().toISOString()}}
  function save(){
    if(!unlocked||!enabled())throw Error('Unlock Admin before saving.');
    const saved=M.validate(M.clone(draft)),view=captureEditorView();
    const added=saved.sourceFinalsDates?T.completeCopiedDraw(saved):T.completeDraw(saved);
    const grandFinal=added.grandFinal||saved.rounds.some(round=>T.seedGrandFinal(saved,round));
    M.validate(saved);
    saved.updatedAt=new Date().toISOString();
    persist(read().filter(s=>s.id!==saved.id).concat(saved));
    draft=editable(saved);
    rememberEditorView(view);pendingEditorView=view;dirty=false;render();
    const additions=[];
    if(added.returnFixtures)additions.push(added.returnFixtures+' return fixtures');
    if(added.semifinals)additions.push(added.semifinals+' semifinals');
    if(grandFinal)additions.push('the grand final fixture');
    message('Section saved on this device.'+(additions.length?' Added '+additions.join(' and ')+'.':' Export a backup to keep another copy.'));
  }
  function render(){const body=$('#caBody'),domRound=body?.querySelector('.ca-round-nav>.button.primary')?.dataset.id,domFixture=body?.querySelector('.ca-fixture-tabs>.button.primary')?.dataset.id;const sameView=!body?.querySelector('.ca-rubber')||((domRound||null)===(roundId||null)&&(domFixture||null)===(fixtureId||null));const view=draft&&sameView&&body?.dataset.editorTab===tab?captureEditorView():null;const scroll=body?.scrollTop||0,navScroll=body?.querySelector('.ca-round-nav')?.scrollTop||0;if(!enabled())return;unlocked=true;let list;try{list=read()}catch(e){$('#caBody').innerHTML='<p>'+esc(e.message)+'</p><input id="caImport" type="file" accept=".json,application/json">';return}
    const nav='<div class="ca-toolbar"><label class="ca-picker">Your sections<select id="caSection">'+options(list.map(s=>({id:s.id,name:s.name})),draft?.id,'Select a section')+'</select></label>'+button('new','New section','primary')+button('import','Import backup')+button('export-all','Back up all')+'<input id="caImport" type="file" accept=".json,application/json" hidden></div>';
    if(!draft){$('#caBody').innerHTML=nav+'<div class="ca-empty"><h3>Your own competition, your own scorecards.</h3><p>Create a section, register its teams and players, then add rounds and fixtures. Saved sections appear on the Custom Competitions statistics page, grouped by competition name.</p>'+button('new','Create a section','primary')+'</div>';return}
    body.dataset.editorTab=tab;
    body.innerHTML=nav+'<div class="ca-section-head"><div><h3>'+esc(draft.name)+'</h3><span id="caSaveState">'+(dirty?'Unsaved changes':'Saved on this device')+'</span></div><div class="ca-actions">'+button('save','Save changes','primary')+button('view','View section')+button('export','Export backup')+button('delete','Delete section','danger')+'</div></div><nav class="ca-tabs">'+[['setup','Section setup'],['roster','Teams & players'],['rounds','Rounds & fixtures']].map(([value,label])=>button('tab',label,tab===value?'primary':'secondary','data-value="'+value+'"')).join('')+'</nav>'+(tab==='setup'?setupHTML():tab==='roster'?rosterHTML():roundsHTML());$('#caBody').scrollTop=scroll;const keep=pendingEditorView?.sectionId===draft.id&&pendingEditorView.tab===tab?pendingEditorView:view;if(keep){restoreEditorView(keep);pendingEditorView=null;}else if(tab==='rounds'){const rounds=body.querySelector('.ca-round-nav');if(rounds)rounds.scrollTop=navScroll;}
  }
  function setupHTML(){
  const standard=M.specialistCompatible(draft);
  const choices=[['RM4.2','RM4.2 fallback'],['4melody.2','4.2 Melody'],['4foundation.2','4.2 Foundation'],['RM4a','RM4a'],['RM4b','RM4b'],['RM4.1 Ensemble','RM4.1 Ensemble'],['V3','RM3 · legacy'],['V3B','RM3b · legacy']];
  const selectModel='<select data-ca="ratingModel">'+choices.map(([v,n])=>'<option value="'+v+'" '+(M.ratingModelFor(draft)===v?'selected':'')+(!standard&&!['RM4.2','V3','V3B'].includes(v)?' disabled':'')+'>'+n+'</option>').join('')+'</select>';
  const section=(name,desc,content)=>'<section class="ca-setup-card"><div class="ca-setup-intro"><h3>'+name+'</h3><p>'+desc+'</p></div><div class="ca-grid">'+content+'</div></section>';
  const optionsFor=(key,arr,current)=>'<select data-ca="'+key+'">'+arr.map(([v,n])=>'<option value="'+v+'" '+(Number(current)===v?'selected':'')+'>'+n+'</option>').join('')+'</select>';
  return '<div class="ca-setup-shell"><header class="ca-setup-hero"><span>COMPETITION DESIGN</span><h3>Section setup</h3><p>Design the rules, squads and ratings in clearly separated steps.</p></header>'+
    section('01 · Competition','Save a complete first leg to schedule the return fixtures. After the regular draw is complete, save to seed the semifinals. Set an empty round to Grand final to match the two semifinal winners.',
      field('Section name',input('name',draft.name))+field('Competition name',input('competition',draft.competition??draft.season??''))+field('Season',input('season',draft.season))+field('Semifinal places',input('semifinalPlaces',draft.semifinalPlaces??4,'number','min="0" max="32"')))+
    section('02 · Scoring rules','Configure the scoring format and match lengths.',
      field('Scoring preset','<select data-ca="wdtaPreset"><option value="">Manual scoring</option>'+Object.entries(M.wdtaPresets).map(([key,preset])=>'<option value="'+key+'" '+(draft.wdtaPreset===key?'selected':'')+'>'+preset.label+'</option>').join('')+'</select>')+
      field('Scoring format','<select data-ca="format"><option value="sets" '+(draft.format==='sets'?'selected':'')+'>Sets</option><option value="rubbers" '+(draft.format==='rubbers'?'selected':'')+'>Rubbers</option></select>')+
      field('Singles set target',optionsFor('setTarget',[[4,'4 games'],[6,'6 games'],[8,'8 games']],draft.setTarget))+
      field('Singles match length',optionsFor('singlesBestOf',[[1,'One set'],[3,'Best of three']],draft.singlesBestOf))+
      field('Doubles match length',optionsFor('doublesBestOf',[[1,'One set'],[3,'Best of three']],draft.doublesBestOf))+
      field('Doubles set target',optionsFor('doublesTarget',[[4,'4 games'],[6,'6 games'],[8,'8 games']],draft.doublesTarget)))+
    section('03 · Fixture format','Choose the number of matches in each team fixture.',
      field('Singles matches',input('singlesSlots',draft.singlesSlots,'number','min="0" max="8"'))+
      field('Doubles matches',input('doublesSlots',draft.doublesSlots,'number','min="0" max="8"')))+
    section('04 · Rating engine',standard?'Recognised scoring format: specialist engines are available.':'General-purpose format: RM4.2 fallback is recommended.',
      field('Rating model',selectModel)+
      '<p class="ca-model-note">Missing players count as forfeits in team scoring, but cannot earn or surrender rating points. Ratings are calculated from completed played matches.</p>')+
    section('05 · Presentation','Adjust how players are displayed.',
      field('Doubles pair labels','<span class="ca-checkbox-setting"><input type="checkbox" data-ca="doublesSurnames" '+(draft.doublesSurnames?'checked':'')+'> Use surnames in doubles pairings</span>'))+
    '<p class="ca-note">Save changes stays in the editor. View section opens the actual section separately.</p></div>';
  }
  function rosterHTML(){const teams=draft.teams.map(t=>'<div class="ca-team-row">'+input('team-name',t.name,'text','data-id="'+t.id+'" aria-label="Team name"')+button('remove-team','Remove','secondary','data-id="'+t.id+'"')+'</div>').join('');return '<div class="ca-roster-grid"><section><h3>Teams</h3>'+teams+'<div class="ca-add-row"><input id="caTeamName" placeholder="New team name" aria-label="New team name">'+button('add-team','Add team','primary')+'</div></section><section><h3>Players & registered order</h3><p class="ca-note">Emergency players can belong to another team or be unassigned. Mark Unidentified for someone who played but whose identity is unknown; their match still counts for the teams, but never contributes player-rating evidence. For an absent player, choose No Player in the match scorecard instead.</p><div class="ca-player-list">'+T.rosterPlayers(draft).map(p=>'<div class="ca-player-row" data-id="'+p.id+'">'+field('Name',input('player-name',p.name,'text','data-id="'+p.id+'"'))+field('Team',select('player-team',draft.teams,p.teamId,'data-id="'+p.id+'"'))+field('Order',input('player-order',p.order,'number','min="1" data-id="'+p.id+'"'))+field('Emergency','<input type="checkbox" data-ca="player-emergency" data-id="'+p.id+'" '+(p.emergency?'checked':'')+'>')+field('Unidentified','<label class="ca-checkbox-setting"><input type="checkbox" data-ca="player-nocode" data-id="'+p.id+'" '+(p.noCode?'checked':'')+'> Exclude from player ratings</label>')+button('remove-player','Remove','secondary','data-id="'+p.id+'"')+'</div>').join('')+'</div>'+button('add-player','Add player','primary')+button('edit-roster-text','Edit current roster as text')+rosterBulkHTML()+'</section></div>'}
  function captureRosterForm(){if(!$('#caBulkPlayers'))return;rosterText=$('#caBulkPlayers').value;rosterReplace=$('#caRosterReplace').checked;rosterRenumber=$('#caRosterRenumber').checked;}
  function rosterBulkHTML(){const history=draft.players.filter(p=>p.archived),summary=rosterPreview?.summary;return '<details class="ca-bulk" id="caRosterBulk"><summary>Paste multiple players / replace roster</summary><p>One player per line: <b>Name | Team | Order | E</b>. Existing names keep their match history regardless of row order. Leave Order blank to number players in pasted order.</p><textarea id="caBulkPlayers" rows="10" spellcheck="false" placeholder="Alex Smith | Kings Park | 1">'+esc(rosterText)+'</textarea><label class="ca-checkbox-setting"><input id="caRosterReplace" type="checkbox" '+(rosterReplace?'checked':'')+'> Replace current active roster (match existing players by name)</label><label class="ca-checkbox-setting"><input id="caRosterRenumber" type="checkbox" '+(rosterRenumber?'checked':'')+'> Use pasted row order as registered order within each team</label><p class="ca-note">Names match ignoring case and extra spaces. For a name or spelling change, edit that player’s Name field first to retain their identity. Omitted players with saved matches or squads remain in the history list below. Other omitted players are removed. Team fixtures and scores are preserved.</p><div class="ca-actions">'+button('load-roster-text','Load current roster')+button('preview-roster','Preview changes','primary')+'</div>'+(summary?'<div class="ca-roster-preview"><h4>Roster preview</h4><p>'+summary.retained.length+' matched · '+summary.added.length+' new · '+summary.updated.length+' updated · '+summary.archived.length+' moved to history · '+summary.removed.length+' removed</p>'+[['New players',summary.added],['Updated players',summary.updated],['New teams',summary.teamsAdded],['Kept in history',summary.archived],['Removed without match references',summary.removed]].filter(x=>x[1].length).map(([label,names])=>'<p><b>'+label+':</b> '+names.map(esc).join(', ')+'</p>').join('')+button('apply-roster','Apply roster changes','primary')+'</div>':'')+'</details>'+(history.length?'<details class="ca-bulk ca-history-players"><summary>History-only players ('+history.length+')</summary><p>These players remain attached to their saved matches. Include a name in a replacement list to restore that player to the active roster.</p><p>'+history.map(p=>esc(p.name)).join(' · ')+'</p></details>':'');}
  function roundsHTML(){const rounds=draft.rounds.slice().sort((a,b)=>a.number-b.number);if(!rounds.some(r=>r.id===roundId))roundId=rounds[0]?.id||null;const r=round();if(r&&!r.fixtures.some(f=>f.id===fixtureId))fixtureId=r.fixtures[0]?.id||null;return '<div class="ca-mobile-rounds">'+field('Round','<select data-ca="round-select" aria-label="Choose round">'+rounds.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===roundId?'selected':'')+'>'+esc(M.roundLabel(x))+' · '+esc(x.date)+'</option>').join('')+'</select>')+'<div class="ca-actions">'+button('add-round','Add round','primary')+button('open-round-import','Import fixtures')+'</div></div><div class="ca-round-layout"><aside class="ca-round-nav">'+rounds.map(x=>button('round','<b>'+esc(M.roundLabel(x))+'</b><small>'+esc(x.date)+' · '+x.fixtures.length+' fixtures</small>',x.id===roundId?'primary':'secondary','data-id="'+x.id+'"')).join('')+button('add-round','Add round','primary')+button('open-round-import','Import fixtures')+'</aside><section class="ca-round-main">'+(!r?'<div class="ca-empty">Add or select a round to create fixtures.</div>':'<div class="ca-grid">'+field('Round number',input('round-number',r.number,'number','min="1"'))+field('Date',input('round-date',r.date,'date'))+field('Stage','<select data-ca="round-stage">'+
      [['regular','Regular season'],['semi_final','Semifinals'],['preliminary_final','Preliminary final'],['grand_final','Grand final']].map(([value,label])=>
        '<option value="'+value+'"'+(M.roundStage(r)===value?' selected':'')+'>'+label+'</option>').join('')+'</select>')+
      (M.roundStage(r)==='regular'?field('Round label',input('round-label',r.label||'')):'')+'</div><div class="ca-actions">'+button('add-fixture','Add fixture','primary')+button('remove-round','Delete round','danger')+'</div><div class="ca-fixture-tabs">'+r.fixtures.map(f=>button('fixture',esc(draft.teams.find(t=>t.id===f.homeTeamId)?.name||'Home')+' v '+esc(draft.teams.find(t=>t.id===f.awayTeamId)?.name||'Bye'),f.id===fixtureId?'primary':'secondary','data-id="'+f.id+'"')).join('')+'</div>'+fixtureHTML())+'</section></div>'}
  function playerOptions(team,value){const rows=draft.players.filter(p=>p.teamId===team&&(!p.archived||p.id===value)).sort((a,b)=>a.order-b.order),others=draft.players.filter(p=>p.teamId!==team&&(!p.archived||p.id===value));return '<option value="">Choose player</option><option value="'+M.NO_PLAYER+'" '+(value===M.NO_PLAYER?'selected':'')+'>No Player · Forfeit</option>'+rows.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===value?'selected':'')+'>'+esc(p.order+'. '+p.name)+'</option>').join('')+(others.length?'<optgroup label="Other teams / emergencies">'+others.map(p=>'<option value="'+p.id+'" '+(p.id===value?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</optgroup>':'')}
  function lineupHTML(side,f){
    const ids=f[side+'Lineup']||[],team=f[side+'TeamId'],registered=draft.players.filter(p=>p.teamId===team&&(!p.archived||ids.includes(p.id))).sort((a,b)=>a.order-b.order),others=draft.players.filter(p=>p.teamId!==team&&(!p.archived||ids.includes(p.id))),needed=Math.max(Number(draft.singlesSlots),2*Number(draft.doublesSlots));
    const row=p=>{const position=ids.indexOf(p.id),attending=Array.isArray(f[side+'Attendees'])?f[side+'Attendees'].includes(p.id):f.rubbers?.some(m=>m.status!=='Scheduled')?M.attendance(f,side).includes(p.id):true;return '<div class="ca-squad-row '+(position>=0?'selected':'')+'"><label><input type="checkbox" data-ca="squad-player" data-side="'+side+'" data-id="'+p.id+'" '+(position>=0?'checked':'')+'><span><b>'+esc(p.name)+'</b><small>'+esc(draft.teams.find(t=>t.id===p.teamId)?.name||'Unassigned')+(p.emergency||p.teamId!==team?' · Emergency':'')+'</small></span><em>'+(position>=0?'#'+(position+1):p.order)+'</em></label>'+(position>=0?'<div>'+button('lineup-up','↑','secondary','data-side="'+side+'" data-index="'+position+'" aria-label="Move '+esc(p.name)+' up"')+button('lineup-down','↓','secondary','data-side="'+side+'" data-index="'+position+'" aria-label="Move '+esc(p.name)+' down"')+'</div>':'')+'</div>'};
    const other=side==='home'?'away':'home',opposing=f[other+'Lineup']||[];
    const current=ids.map(id=>draft.players.find(p=>p.id===id)).filter(Boolean);
    const available=[...registered,...others].filter(p=>!ids.includes(p.id)&&!opposing.includes(p.id));
    const replacement=current.length&&available.length?'<details class="ca-attendance-options"><summary>Replace a squad player</summary><div class="ca-grid">'+
      field('Player to replace',select('squad-out',current,'','data-side="'+side+'"'))+
      field('Replacement',select('squad-in',available,'','data-side="'+side+'"'))+'</div>'+
      button('squad-replace','Replace player','secondary','data-side="'+side+'"')+'</details>':'';
    return '<section class="ca-squad compact-lineup"><header><h4>'+esc(draft.teams.find(t=>t.id===team)?.name||side)+' squad</h4><span>'+ids.length+' selected</span></header><div class="ca-squad-actions">'+button('squad-first','First '+needed,'secondary','data-side="'+side+'"')+button('squad-previous','Last round','secondary','data-side="'+side+'"')+button('squad-clear','Clear','secondary','data-side="'+side+'"')+'</div><div class="ca-squad-list">'+registered.map(row).join('')+'</div><details class="ca-emergency-pool" '+(others.some(p=>ids.includes(p.id))?'open':'')+'><summary>Other players / emergencies</summary>'+others.map(row).join('')+'</details>'+replacement+doublesPairsHTML(side,f)+'<details class="ca-attendance-options"><summary>Attendance exceptions (optional)</summary><p class="ca-note">Everyone is assumed available. Only mark a player absent when needed; use No Player in their unplayed matches to record a forfeit.</p>'+ids.map(id=>{const p=draft.players.find(p=>p.id===id);return p?'<label class="ca-checkbox-setting"><input type="checkbox" data-ca="absent-player" data-side="'+side+'" data-id="'+esc(id)+'" '+(Array.isArray(f[side+'Attendees'])&&!f[side+'Attendees'].includes(id)?'checked':'')+'> '+esc(p.name)+' absent</label>':''}).join('')+'</details></section>';
  }

  function doublesPairsHTML(side,f){
    if(!Number(draft.doublesSlots))return '';const ids=f[side+'Lineup']||[],pairs=T.doublesPairs(draft,f,side);
    return '<div class="ca-pair-picker"><h4>Doubles pairs</h4><p class="ca-note">Choose two per pair. Any missing spot is only a placeholder, not a selected player.</p>'+pairs.map((pair,i)=>'<fieldset><legend>D'+(i+1)+' <span>'+pair.length+'/2 selected</span></legend><div>'+ids.map(id=>{const p=draft.players.find(p=>p.id===id);return p?'<label class="'+(pair.includes(id)?'selected':'')+'"><input type="checkbox" data-ca="pair-player" data-side="'+side+'" data-pair="'+i+'" data-id="'+esc(id)+'" '+(pair.includes(id)?'checked':'')+'><span>'+esc(p.name)+'</span></label>':''}).join('')+'</div>'+(pair.length<2?'<p class="ca-pair-vacant">'+(2-pair.length)+' empty spot'+(pair.length===1?'':'s')+' · Choose '+(2-pair.length===1?'one more player':'players')+' above</p>':'')+(!ids.length?'<p class="ca-note">Select your squad above first.</p>':'')+'</fieldset>').join('')+'</div>';
  }
  function fixtureHTML(){const f=fixture();if(!f)return '<p class="ca-note">Select a fixture to edit its scorecard.</p>';return '<div class="ca-fixture"><div class="ca-grid">'+field('Home team',select('fixture-home',draft.teams,f.homeTeamId))+field('Away team / bye','<select data-ca="fixture-away">'+options(draft.teams,f.awayTeamId,'Bye')+'</select>')+field('Fixture status','<select data-ca="fixture-status">'+['Scheduled','Completed','Wash Out','Forfeited To','Forfeited By','Bye'].map(x=>'<option '+(f.status===x?'selected':'')+'>'+x+'</option>').join('')+'</select>')+'</div><p class="ca-note">“Forfeited To” means the home team concedes; “Forfeited By” means the away team concedes.</p>'+(f.status==='Wash Out'?'<div class="ca-actions"><p class="ca-note">Keep scores for play that started, or clear the squads for a washout before play.</p>'+
      (!T.noPlayWashout(f)&&!T.hasPlayed(f)?button('washout-no-play','No play · clear lineups'):'')+'</div>':'')+(f.status==='Bye'||T.noPlayWashout(f)?(T.noPlayWashout(f)?'<p class="ca-note">Washout before play. No lineups or scorecard recorded.</p>':''):'<section class="ca-lineup-panel"><h3>1. Fixture squads</h3><p class="ca-note">Squads and pairs are filled automatically. Change only the players or pairings you need; everyone is assumed available.</p><div class="ca-grid">'+lineupHTML('home',f)+lineupHTML('away',f)+'</div>'+button('generate-card',f.rubbers.length?'Rebuild matches from squads':'Create matches','secondary')+button('jump-scores','Enter scores ↓','primary')+'<p class="ca-note">Squad changes clear scores for affected matchups. Use Swap player on the scorecard to change a single match. Missing squad players become forfeits.</p></section><div class="ca-score-toolbar"><h3>2. Enter scores</h3><label><input type="checkbox" data-ca="auto-status" '+(f.autoStatus!==false?'checked':'')+'> Automatically mark finished matches and fixture complete</label><p class="ca-note">Tap a common score or type into the boxes. Tab moves to the next box.</p></div><div class="ca-rubber-list">'+(f.rubbers||[]).map((m,i)=>rubberHTML(m,i,f)).join('')+'</div><div class="ca-actions">'+button('add-single','Add singles match')+button('add-double','Add doubles match')+'</div>')+'<details class="ca-bulk"><summary>Competition-point overrides</summary><p class="ca-note">Leave blank to calculate points from the scorecard. Enter both values for a manual adjustment.</p><div class="ca-grid">'+field('Home competition points',input('fixture-home-points',f.homePointsOverride??'','number','min="0" step="0.5"'))+field('Away competition points',input('fixture-away-points',f.awayPointsOverride??'','number','min="0" step="0.5"'))+'</div></details><div class="ca-actions ca-bottom">'+button('save','Save changes','primary')+button('remove-fixture','Delete fixture','danger')+'</div></div>'}
  const quickWinner=m=>m.quickWinner||((m.sets[0]?.h!==''&&Number(m.sets[0]?.a)>Number(m.sets[0]?.h))?'away':'home');
  function rubberHTML(m,index,f){
    const n=m.type==='Singles'?1:2,name=side=>(m[side]||[]).map(id=>id===M.NO_PLAYER?'No Player':draft.players.find(p=>p.id===id)?.name||'Choose player').join(' / '),length=Number(draft[m.type==='Doubles'?'doublesBestOf':'singlesBestOf']||1),winner=quickWinner(m),target=Number(m.type==='Doubles'?(draft.doublesTarget||draft.setTarget):draft.setTarget);
    const roster=side=>'<div class="ca-rubber-players">'+Array.from({length:n},(_,i)=>'<div><select data-ca="match-player" data-index="'+index+'" data-side="'+side+'" data-slot="'+i+'" aria-label="'+side+' player '+(i+1)+'">'+playerOptions(f[side+'TeamId'],m[side]?.[i]||'')+'</select><label class="ca-emergency"><input type="checkbox" data-ca="match-emergency" data-index="'+index+'" data-side="'+side+'" data-slot="'+i+'" '+(m[side+'Emergencies']?.[i]?'checked':'')+'> Emergency</label></div>').join('')+'</div>';
    const sets=Array.from({length:Math.max(length,m.sets.length)},(_,i)=>{const x=m.sets[i]||{h:'',a:'',mt:i===2&&M.wdtaFormat(draft)?.matchTiebreak!==false};return '<div class="ca-score-set"><b>Set '+(i+1)+'</b><div>'+input('score-h',x.h,'number','inputmode="numeric" min="0" max="99" data-index="'+index+'" data-set="'+i+'" aria-label="Set '+(i+1)+' home score"')+'<span>–</span>'+input('score-a',x.a,'number','inputmode="numeric" min="0" max="99" data-index="'+index+'" data-set="'+i+'" aria-label="Set '+(i+1)+' away score"')+'</div>'+(i===2?'<label><input type="checkbox" data-ca="score-mt" data-index="'+index+'" data-set="'+i+'" '+(x.mt?'checked':'')+'> Match tiebreak</label>':'')+(x.tbWinner?'<p class="ca-note">Published tiebreak: '+esc(x.tbWinner)+' won. Point score unavailable.</p>':'')+'</div>'}).join('');
    const scores=Array.from({length:target-1},(_,i)=>[target,i]).concat(M.wdtaFormat(draft)?.singlesFormat.regular.winBy===1?[[target,target-1]]:[[target+1,target-1],[target+1,target]]);
    return '<article class="ca-rubber ca-quick-rubber" data-ca-match-id="'+esc(m.id)+'"><header><b>'+(m.type==='Singles'?'S':'D')+m.position+' · '+m.type+'</b><span class="ca-match-state '+(m.status==='Completed'?'complete':'')+'" data-index="'+index+'">'+(m.status==='Completed'?'✓ Complete':esc(m.status))+'</span>'+button('edit-this-match','Swap player','secondary','data-index="'+index+'"')+'</header><div class="ca-score-names"><b>'+esc(name('home'))+'</b><span>v</span><b>'+esc(name('away'))+'</b></div><div class="ca-set-grid ca-quick-sets">'+sets+'</div>'+(length===1?'<div class="ca-score-presets"><div class="ca-winner-choice">'+button('quick-winner','Home won',winner==='home'?'primary':'secondary','data-index="'+index+'" data-side="home"')+button('quick-winner','Away won',winner==='away'?'primary':'secondary','data-index="'+index+'" data-side="away"')+'</div><div class="ca-preset-buttons">'+scores.map(([h,a])=>button('quick-score',h+'–'+a,'secondary','data-index="'+index+'" data-home="'+h+'" data-away="'+a+'"')).join('')+'</div></div>':'')+'<details class="ca-match-details"><summary>Edit players, pairs, order or special status</summary><div class="ca-match-sides">'+roster('home')+'<span class="ca-vs">v</span>'+roster('away')+'</div><div class="ca-grid">'+field('Match status','<select data-ca="match-status" data-index="'+index+'">'+['Scheduled','Completed','Unfinished','Retired','Forfeit','No Contest'].map(x=>'<option '+(m.status===x?'selected':'')+'>'+x+'</option>').join('')+'</select>')+field('Position',input('match-position',m.position,'number','min="1" data-index="'+index+'"'))+(['Forfeit','Retired'].includes(m.status)?field('Winner','<select data-ca="match-winner" data-index="'+index+'"><option value="">Choose winner</option><option value="home" '+(m.winner==='home'?'selected':'')+'>Home</option><option value="away" '+(m.winner==='away'?'selected':'')+'>Away</option></select>'):'')+'</div><p class="ca-note ca-status-help">'+(m.status==='Forfeit'?'A forfeit with blank scores awards '+(length===3?'two sets':'one set')+' at '+target+'–0. Entered scores are retained. Neither player receives rating credit.':m.status==='No Contest'?'No Player on both sides: no winner, games, sets or rating credit are awarded.':m.status==='Retired'?'Enter the score reached and choose the winner. Retirement results count for team scoring, but do not affect player ratings.':'')+'</p><div class="ca-actions">'+button('match-up','Play earlier ↑','secondary','data-index="'+index+'"')+button('match-down','Play later ↓','secondary','data-index="'+index+'"')+button('remove-match','Remove match','danger','data-index="'+index+'"')+'</div></details></article>';
  }
  function hasScores(f){return T.hasEnteredResults(f)}
  function fillDefaultSquads(f){
    if(f.status==='Bye')return;
    const needed=Math.max(Number(draft.singlesSlots),2*Number(draft.doublesSlots)),number=round()?.number||Infinity;
    for(const side of ['home','away']){
      const team=f[side+'TeamId'],active=new Set(draft.players.filter(p=>!p.archived).map(p=>p.id));
      const previous=draft.rounds.filter(r=>r.number<number).sort((a,b)=>b.number-a.number).flatMap(r=>r.fixtures).find(x=>(x.homeTeamId===team||x.awayTeamId===team)&&(x[x.homeTeamId===team?'homeLineup':'awayLineup']||[]).length);
      const oldSide=previous?.homeTeamId===team?'home':'away',prior=previous?.[oldSide+'Lineup']?.filter(id=>active.has(id));
      const ids=prior?.length?prior:draft.players.filter(p=>p.teamId===team&&!p.emergency&&!p.archived).sort((a,b)=>a.order-b.order).slice(0,needed).map(p=>p.id);
      T.lineup(draft,f,side,ids);
      if(prior?.length)f[side+'DoublesPairs']=T.doublesPairs(draft,previous,oldSide).map(pair=>pair.filter(id=>ids.includes(id)));
    }
    syncSquads(f);
  }
  function syncSquads(f){
    if(hasScores(f)){T.fillMissing(draft,f);return}
    try{f.rubbers=T.generate(draft,f)}catch(e){f.rubbers=[]}
    T.finish(f,draft);
  }
  function changeSquad(f,side,update){
    const next=M.clone(f);
    update(next);
    if(Array.isArray(f[side+'Attendees'])){
      const previous=new Set(f[side+'Lineup']||[]);
      next[side+'Attendees']=next[side+'Lineup'].filter(id=>!previous.has(id)||f[side+'Attendees'].includes(id));
    }
    const cleared=T.reconcileSquad(draft,f,next,side);
    if(cleared.length&&!confirm('Clear scores for '+cleared.map(key=>key[0]+key.split(':')[1]).join(', ')+'? Scores for unchanged matchups are kept.')){
      render();return false;
    }
    Object.assign(f,next);
    if(!(side+'DoublesPairs' in next))delete f[side+'DoublesPairs'];
    return true;
  }
  function refreshScores(){const f=fixture();if(!f)return;T.finish(f,draft);const status=$('[data-ca="fixture-status"]');if(status)status.value=f.status;document.querySelectorAll('.ca-match-state').forEach(el=>{const m=f.rubbers[Number(el.dataset.index)];if(m){el.textContent=m.status==='Completed'?'✓ Complete':m.status;el.classList.toggle('complete',m.status==='Completed')}})}

  function importExample(withMatches=false){
    const lines=['Round '+importNumber+' | '+importDate];for(let i=0;i<draft.teams.length;i+=2){const h=draft.teams[i],a=draft.teams[i+1];lines.push(h.name+' v '+(a?.name||'Bye'));if(withMatches&&a){const hp=draft.players.filter(p=>p.teamId===h.id).sort((a,b)=>a.order-b.order),ap=draft.players.filter(p=>p.teamId===a.id).sort((a,b)=>a.order-b.order);if(hp.length&&ap.length){const one=draft.setTarget+'-'+Math.min(3,Number(draft.setTarget)-2);lines.push('S1 | '+hp[0].name+' | '+ap[0].name+' | '+(Number(draft.singlesBestOf)===3?one+' '+one:one))};}}
    return lines.join('\n');
  }
  function captureImport(){importText=$('#caFixturePaste')?.value||importText;importNumber=Number($('#caImportRoundNumber')?.value)||importNumber;importDate=$('#caImportRoundDate')?.value||importDate;}
  function renderImport(){
    const body=$('#caBody'),scroll=body.dataset.editorTab==='import'?body.scrollTop:0;
    body.dataset.editorTab='import';
    const existing=importPreview?.filter(r=>draft.rounds.some(x=>Number(x.number)===r.number))||[];
    $('#caBody').innerHTML='<div class="ca-import-head">'+button('back-from-import','← Back to section')+'<h3>Import fixtures, round by round</h3><p>Paste one round or a whole draw. Individual matches and scores are optional. Your existing teams and players are matched by name.</p></div><div class="ca-grid">'+field('Starting round', '<input id="caImportRoundNumber" type="number" min="1" value="'+importNumber+'">')+field('Starting date','<input id="caImportRoundDate" type="date" value="'+esc(importDate)+'">')+'</div><p class="ca-note">Round headers can include dates. Without a date, an existing round keeps its date; new rounds advance weekly from the starting date above.</p><div class="ca-actions">'+button('round-import-file','Choose TXT / CSV / TSV / JSON')+button('round-import-example','Show fixture example')+button('round-import-match-example','Example with matches')+'<input id="caRoundFile" type="file" accept=".txt,.csv,.tsv,.json,text/plain,text/csv,application/json" hidden></div><label class="ca-field"><span>Paste fixtures</span><textarea id="caFixturePaste" rows="10" spellcheck="false" placeholder="Round 1 | 2026-10-18&#10;Home team v Away team&#10;Another team v Bye&#10;&#10;Round 2 | 2026-10-25&#10;Away team v Home team">'+esc(importText)+'</textarea></label><details class="ca-import-guide"><summary>Supported formats & optional match details</summary><p><b>Plain text:</b> Round 1 | 2026-10-18, then one Home team v Away team per line. “Home | Away” and pasted two-column tables also work. Use Bye as the away team for a bye.</p><p><b>CSV / spreadsheet:</b> Round, Date, Home, Away, Status. Only Home and Away are required; Status defaults to Scheduled.</p><p><b>Optional matches:</b> beneath a fixture, use <code>S1 | Player A | Player B | 6-4</code> or <code>D1 | Player A / Player C | Player B / Player D | 6-3</code>. Omit scores to import unplayed matchups. Best-of-three scores look like <code>6-4 4-6 [10-8]</code>.</p><p><b>JSON:</b> a rounds list with number, date and fixtures; each fixture has home, away and an optional matches list (type, position, home, away, score). Players from outside the selected team are marked as emergencies.</p></details><div class="ca-actions">'+button('preview-round-import','Preview import','primary')+'</div>'+(importPreview?'<section class="ca-import-preview"><h3>Check your rounds</h3><p>'+importPreview.length+' round(s), '+importPreview.reduce((n,r)=>n+r.fixtures.length,0)+' fixture(s). Tick the rounds you want to add.</p>'+importPreview.map(r=>'<div class="ca-import-round"><label><input type="checkbox" data-import-round="'+r.number+'" checked><b>'+esc(r.label||'Round '+r.number)+'</b><span>'+esc(r.date)+'</span></label><ul>'+r.fixtures.map(f=>'<li><b>'+esc(draft.teams.find(t=>t.id===f.homeTeamId)?.name)+' v '+esc(draft.teams.find(t=>t.id===f.awayTeamId)?.name||'Bye')+'</b><span>'+esc(f.status)+(f.rubbers.length?' · '+f.rubbers.length+' matches':' · fixtures only')+'</span></li>').join('')+'</ul></div>').join('')+(existing.length?'<label class="ca-replace-rounds"><input type="checkbox" id="caReplaceRounds"> Replace selected existing rounds, including their fixtures and scores</label><p class="ca-note">Leave unchecked to add fixtures without removing existing ones. Conflicting team fixtures will be rejected.</p>':'')+'<div class="ca-actions">'+button('apply-round-import','Add selected rounds','primary')+'</div></section>':'');
    body.scrollTop=scroll;
  }
  function mark(){dirty=true;const el=$('#caSaveState');if(el)el.textContent='Unsaved changes'}
  function inputEvent(e){if(e.target.id==='caBulkPlayers'){rosterText=e.target.value;rosterPreview=null;$('#caRosterBulk .ca-roster-preview')?.remove();return;}const key=e.target.dataset.ca;if(!key||e.target.tagName==='SELECT'||e.target.type==='checkbox')return;update(e.target,false)}
  function change(e){if(['caRosterReplace','caRosterRenumber'].includes(e.target.id)){captureRosterForm();rosterPreview=null;$('#caRosterBulk .ca-roster-preview')?.remove();return;}if(e.target.id==='caRoundFile'){const file=e.target.files[0];if(file){captureImport();if(file.size>2*1024*1024){message('Import up to 2 MB at a time.',true);return}file.text().then(text=>{importText=text;importPreview=null;renderImport()}).catch(error=>message(error.message,true))}return}if(e.target.id==='caImport'){importFile(e.target.files[0]);return}if(e.target.id==='caSection'){if(dirty&&!confirm('Discard unsaved changes and switch sections?')){render();return}draft=editable(read().find(s=>s.id===e.target.value)||null);roundId=fixtureId=null;dirty=false;rosterText='';rosterPreview=null;message('');render();return}if(e.target.dataset.ca)update(e.target,true)}
  function update(el,redraw){if(!unlocked||!enabled()||!draft)return;const key=el.dataset.ca,value=el.type==='checkbox'?el.checked:el.type==='number'?(el.value===''?'':Number(el.value)):el.value,p=draft.players.find(p=>p.id===el.dataset.id),f=fixture(),r=round(),m=f?.rubbers?.[Number(el.dataset.index)],i=Number(el.dataset.slot),set=Number(el.dataset.set);
    if(key==='squad-player'){
      const {side,id:pid}=el.dataset,other=side==='home'?'away':'home';
      if(value&&(f[other+'Lineup']||[]).includes(pid)){
        el.checked=false;message('This player is already selected for the other side.',true);return;
      }
      const selected=(f[side+'Lineup']||[]).filter(id=>id!==pid);
      if(value)selected.push(pid);
      if(changeSquad(f,side,next=>T.lineup(draft,next,side,selected))){mark();render();}
      return;
    }
    if(key==='squad-out'||key==='squad-in')return;
    if(key==='round-select'){roundId=value;fixtureId=null;render();return;}
    if(key==='absent-player'){
      const side=el.dataset.side,current=f[side+'Attendees'];
      const actual=Array.isArray(current)?current.slice():(f[side+'Lineup']||[]);
      const next=new Set(actual);
      if(value)next.delete(el.dataset.id);else next.add(el.dataset.id);
      f[side+'Attendees']=[...next];
      mark();render();return;
    }
    if(key==='pair-player'){
      const side=el.dataset.side,position=Number(el.dataset.pair),pairs=T.doublesPairs(draft,f,side),pair=pairs[position],match=f.rubbers.find(m=>m.type==='Doubles'&&Number(m.position)===position+1);
      if(value&&pair.length>=2){el.checked=false;message('Untick a real player in D'+(position+1)+' before choosing another partner.',true);return;}
      if(match&&hasScores({rubbers:[match]})&&!confirm('Changing this pair clears the D'+(position+1)+' score. Other match scores stay unchanged. Continue?')){el.checked=!value;return;}
      pairs[position]=value?[...pair,el.dataset.id]:pair.filter(id=>id!==el.dataset.id);f[side+'DoublesPairs']=pairs;
      if(match){match[side]=Array.from({length:2},(_,i)=>pairs[position][i]||M.NO_PLAYER);if(match[side+'RegisteredTeams'])match[side+'RegisteredTeams']=match[side].map(id=>draft.players.find(p=>p.id===id)?.teamId||'');match[side+'Emergencies']=match[side].map(id=>{const p=draft.players.find(p=>p.id===id);return !!p&&(p.emergency||p.teamId!==f[side+'TeamId'])});match.sets=[{h:'',a:'',mt:false}];const noHome=match.home.includes(M.NO_PLAYER),noAway=match.away.includes(M.NO_PLAYER);match.status=noHome&&noAway?'No Contest':noHome||noAway?'Forfeit':'Scheduled';match.winner=noHome&&noAway?'':noHome?'away':noAway?'home':'';delete match.quickWinner;if(f.status==='Completed')f.status='Scheduled';T.finish(f,draft);}
      else if(!hasScores(f))syncSquads(f);
      else {const home=T.doublesPairs(draft,f,'home')[position],away=T.doublesPairs(draft,f,'away')[position];if(home.length===2&&away.length===2)f.rubbers.push(T.makeMatch(draft,f,'Doubles',position+1,home,away));}
      mark();render();return;
    }
    if(key==='wdtaPreset'){
      if(value&&draft.rounds.some(round=>round.fixtures.some(T.hasPlayed))){
        message('Choose a preset before entering results.',true);render();return;
      }
      if(value){
        Object.assign(draft,M.wdtaPreset(value));
        for(const round of draft.rounds)for(const fixture of round.fixtures){
          fixture.rubbers=[];
          delete fixture.homeDoublesPairs;delete fixture.awayDoublesPairs;
        }
      }else delete draft.wdtaPreset;
      mark();render();return;
    }
    if(key==='ratingModel'&&value==='V3B'&&!confirm('RM3b is experimental for this section. Enable it?')){render();return;}
    if(key==='auto-status'){f.autoStatus=value;refreshScores();mark();return;}
    if(['name','season','competition','semifinalPlaces','doublesSurnames','ratingModel','format','setTarget','doublesTarget','singlesBestOf','doublesBestOf','singlesSlots','doublesSlots'].includes(key)){draft[key]=['semifinalPlaces','setTarget','doublesTarget','singlesBestOf','doublesBestOf','singlesSlots','doublesSlots'].includes(key)?Number(value):value;if(['format','setTarget','doublesTarget','singlesBestOf','doublesBestOf','singlesSlots','doublesSlots'].includes(key))delete draft.wdtaPreset;if(key==='format'){draft.singlesBestOf=value==='rubbers'?3:1;draft.doublesBestOf=1;draft.doublesTarget=value==='rubbers'?8:6;}}
    else if(key==='team-name')draft.teams.find(t=>t.id===el.dataset.id).name=value;
    else if(key==='player-name'){p.name=value;delete p.sourceName;}else if(key==='player-team'){for(const round of draft.rounds)for(const f of round.fixtures)for(const m of f.rubbers)for(const side of ['home','away'])if(m[side]?.includes(p.id))m[side+'RegisteredTeams']=m[side].map((id,i)=>m[side+'RegisteredTeams']?.[i]??draft.players.find(x=>x.id===id)?.teamId??'');p.teamId=value;}else if(key==='player-order')p.order=Number(value);else if(key==='player-emergency')p.emergency=value;else if(key==='player-nocode')p.noCode=value;
    else if(key==='round-number')r.number=Number(value);else if(key==='round-date')r.date=value;else if(key==='round-label')r.label=value;else if(key==='round-stage'){
      r.stage=value;
      if(value==='grand_final'&&!r.fixtures.length){
        try{
          if(T.seedGrandFinal(draft,r)){
            fixtureId=r.fixtures[0].id;
            fillDefaultSquads(r.fixtures[0]);
            message('Grand final seeded from the semifinal winners.');
          }
        }catch(error){message(error.message,true);}
      }
      mark();render();return;
    }
    else if(key==='fixture-home'||key==='fixture-away'){const side=key==='fixture-home'?'home':'away';if(f[side+'TeamId']===value)return;if(f.rubbers.some(match=>(match.sets||[]).some(set=>[set.h,set.a].some(score=>score!=null&&score!=='')))&&!confirm('Changing a team clears this fixture’s lineups and scorecard. Continue?')){render();return}f[side+'TeamId']=value;f.homeLineup=[];f.awayLineup=[];delete f.homeDoublesPairs;delete f.awayDoublesPairs;f.rubbers=[];f.status=f.awayTeamId?'Scheduled':'Bye';delete f.homeAttendees;delete f.awayAttendees;fillDefaultSquads(f)}
    else if(key==='fixture-status'){if(value==='Wash Out')T.washOut(f,draft);else {const empty=T.noPlayWashout(f);f.status=value;f.autoStatus=false;if(empty&&value==='Scheduled')fillDefaultSquads(f)}}else if(key==='fixture-home-points')f.homePointsOverride=value;else if(key==='fixture-away-points')f.awayPointsOverride=value;
    else if(key==='match-player'){
      const side=el.dataset.side,old=m[side][i];
      if(old!==value){
        if(value&&value!==M.NO_PLAYER&&m[side].some((v,n)=>n!==i&&v===value)){message('The same player cannot appear twice on one side.',true);render();return;}
        if(hasScores({rubbers:[m]})&&!confirm('Replace this player? Only this match score will be cleared; other matches remain unchanged.')){render();return;}
        m[side][i]=value;
        const player=draft.players.find(p=>p.id===value);
        if(m[side+'RegisteredTeams'])m[side+'RegisteredTeams'][i]=player?.teamId||'';
        m[side+'Emergencies'][i]=!!player&&(player.emergency||player.teamId!==f[side+'TeamId']);
        if(value&&value!==M.NO_PLAYER&&!f[side+'Lineup'].includes(value))f[side+'Lineup'].push(value);
        if(m.type==='Doubles'){const pairs=T.doublesPairs(draft,f,side);pairs[Number(m.position)-1]=m[side].filter(Boolean);f[side+'DoublesPairs']=pairs;}
        const missingH=m.home.includes(M.NO_PLAYER),missingA=m.away.includes(M.NO_PLAYER);
        m.sets=[{h:'',a:'',mt:false}];
        m.status=missingH&&missingA?'No Contest':missingH||missingA?'Forfeit':'Scheduled';m.winner=missingH&&missingA?'':missingH?'away':missingA?'home':'';
        delete m.quickWinner;
        if(f.status==='Completed')f.status='Scheduled';
        mark();T.finish(f,draft);render();
        const details=document.querySelectorAll('#caBody .ca-rubber .ca-match-details')[Number(el.dataset.index)];
        if(details)details.open=true;
        message('Only this match was updated. Other results were preserved.');
        return;
      }
    }
    else if(key==='match-emergency')m[el.dataset.side+'Emergencies'][i]=value;else if(key==='match-position')m.position=Number(value);else if(key==='match-status')m.status=value;else if(key==='match-winner')m.winner=value;
    else if(key.startsWith('score-')){delete m.quickWinner;while(m.sets.length<=set)m.sets.push({h:'',a:'',mt:m.sets.length===2&&M.wdtaFormat(draft)?.matchTiebreak!==false});delete m.sets[set].tbWinner;m.sets[set][key==='score-h'?'h':key==='score-a'?'a':'mt']=value}
    if(key.startsWith('score-')||['match-player','match-status','match-winner'].includes(key))refreshScores();mark();if(redraw&&['format','setTarget','doublesTarget','singlesBestOf','doublesBestOf','fixture-home','fixture-away','fixture-status','match-player','match-status','player-team','player-order'].includes(key))render();
  }
  function makeMatch(type,position,home=[],away=[]){const n=type==='Singles'?1:2,flags=(players,side)=>Array.from({length:n},(_,i)=>{const p=draft.players.find(p=>p.id===players[i]);return !!p&&(p.emergency||p.teamId!==fixture()?.[side+'TeamId'])});return {id:id(),type,position,home:Array.from({length:n},(_,i)=>home[i]||''),away:Array.from({length:n},(_,i)=>away[i]||''),homeEmergencies:flags(home,'home'),awayEmergencies:flags(away,'away'),status:'Scheduled',sets:[{h:'',a:'',mt:false}],winner:''}}
  function referenced(pid){return draft.rounds.some(r=>r.fixtures.some(f=>f.rubbers.some(m=>m.home.includes(pid)||m.away.includes(pid))||f.homeLineup?.includes(pid)||f.awayLineup?.includes(pid)))}
  function download(value,name){const url=URL.createObjectURL(new Blob([JSON.stringify({format:'vtd-custom-sections',version:1,sections:value},null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  async function importFile(file){if(!file||!unlocked||!enabled())return;try{if(file.size>10*1024*1024)throw Error('Backups must be smaller than 10 MB.');const data=await root.VTDActivity.run('Reading custom section backup',async task=>{const parsed=JSON.parse(await file.text());task.stage(80,'Reading saved competitions…');return parsed;});if(!['vtd-custom-sections','brta-custom-sections'].includes(data.format)||data.version!==1||!Array.isArray(data.sections))throw Error('Choose a Section Creator JSON backup.');data.sections.forEach(M.validate);const ids=new Set();for(const s of data.sections){if(ids.has(s.id))throw Error('Duplicate section IDs in backup.');ids.add(s.id)}if(!confirm('Import '+data.sections.length+' section(s)? Matching section IDs will be replaced.'))return;let current=[];try{current=read()}catch(e){}persist(current.filter(s=>!ids.has(s.id)).concat(M.clone(data.sections)));dirty=false;draft=null;render();message('Backup imported.')}catch(e){message(e.message,true)}}
  async function click(e){captureRosterForm();const btn=e.target.closest('[data-ca-action]');if(!btn)return;const a=btn.dataset.caAction;if(a==='close'){close();return}if(!unlocked||!enabled())return;message('');const f=fixture(),r=round(),index=Number(btn.dataset.index),side=btn.dataset.side;
    try{
      if(a==='edit-roster-text'||a==='load-roster-text'){rosterText=T.rosterText(draft);rosterReplace=true;rosterPreview=null;render();$('#caRosterBulk').open=true;$('#caBulkPlayers').focus({preventScroll:true});return;}
      if(a==='preview-roster'){captureRosterForm();rosterPreview=T.replaceRoster(draft,rosterText,{replace:rosterReplace,renumber:rosterRenumber});render();$('#caRosterBulk').open=true;$('#caRosterBulk .ca-roster-preview').scrollIntoView({block:'nearest'});return;}
      if(a==='apply-roster'){if(!rosterPreview)throw Error('Preview the roster changes first.');captureRosterForm();const next=T.replaceRoster(draft,rosterText,{replace:rosterReplace,renumber:rosterRenumber});draft=next.section;rosterPreview=null;rosterText=T.rosterText(draft);rosterReplace=true;mark();render();message('Roster updated in your draft. Existing matches remain linked. Save changes to keep it.');return;}
      if(a==='open-round-import'){importNumber=r?.number||Math.max(0,...draft.rounds.map(x=>Number(x.number)))+1;importDate=r?.date||draft.rounds.find(x=>x.number===importNumber)?.date||today();importText='';importPreview=null;renderImport();return}
      if(a==='back-from-import'){importPreview=null;render();return}
      if(a==='round-import-file'){$('#caRoundFile').click();return}
      if(a==='round-import-example'||a==='round-import-match-example'){captureImport();importText=importExample(a==='round-import-match-example');importPreview=null;renderImport();return}
      if(a==='preview-round-import'){captureImport();importPreview=T.parse(importText,draft,{number:importNumber,date:importDate});renderImport();return}
      if(a==='apply-round-import'){if(!importPreview)throw Error('Preview the import first.');const numbers=[...document.querySelectorAll('[data-import-round]:checked')].map(x=>Number(x.dataset.importRound)),replace=!!$('#caReplaceRounds')?.checked,old=draft.rounds.filter(r=>numbers.includes(Number(r.number)));if(replace&&old.length&&!confirm('Replace '+old.length+' existing round(s), including their scorecards?'))return;const next=T.merge(draft,importPreview,{numbers,replace});draft=next;roundId=draft.rounds.find(r=>Number(r.number)===numbers[0])?.id;fixtureId=round()?.fixtures[0]?.id||null;importPreview=null;mark();render();message('Fixtures added to your draft. Save changes to keep them on this device.');return}
      if(a==='new'){if(dirty&&!confirm('Discard unsaved changes?'))return;draft=newSection();rosterText='';rosterPreview=null;tab='setup';roundId=fixtureId=null;dirty=true;render();return}
      if(a==='save'){save();return}if(a==='view'){if(dirty)save();close();return}

      if(a==='import'){$('#caImport').click();return}if(a==='export-all'){download(read(),'my-vtd-sections.json');return}if(a==='export'){M.validate(draft);download([draft],(draft.name.replace(/[^a-z0-9]+/gi,'-')||'section')+'.json');return}
      if(a==='delete'){if(!confirm('Delete '+draft.name+' from this browser? Export a backup first if you want to keep it.'))return;persist(read().filter(s=>s.id!==draft.id));draft=null;dirty=false;render();return}
      if(a==='tab'){tab=btn.dataset.value;render();return}if(a==='round'){roundId=btn.dataset.id;fixtureId=null;render();return}if(a==='fixture'){fixtureId=btn.dataset.id;render();return}
      if(a==='add-team'){const name=$('#caTeamName').value.trim();if(!name)throw Error('Enter a team name.');draft.teams.push({id:id(),name})}
      if(a==='remove-team'){if(draft.players.some(p=>p.teamId===btn.dataset.id)||draft.rounds.some(r=>r.fixtures.some(f=>f.homeTeamId===btn.dataset.id||f.awayTeamId===btn.dataset.id)))throw Error('Remove or reassign this team’s players and fixtures first.');draft.teams=draft.teams.filter(t=>t.id!==btn.dataset.id)}
      if(a==='add-player')draft.players.push({id:id(),name:'',teamId:draft.teams[0]?.id||'',order:Math.max(0,...draft.players.filter(p=>p.teamId===draft.teams[0]?.id&&!p.archived).map(p=>p.order))+1,emergency:false});
      if(a==='remove-player'){if(referenced(btn.dataset.id))throw Error('This player is in a lineup or scorecard. Remove those references before deleting them.');draft.players=draft.players.filter(p=>p.id!==btn.dataset.id)}
      if(a==='add-round'){const last=draft.rounds.slice().sort((a,b)=>b.number-a.number)[0],date=new Date((last?.date||today())+'T12:00:00Z');if(last)date.setUTCDate(date.getUTCDate()+7);const x={id:id(),number:last?Number(last.number)+1:1,date:date.toISOString().slice(0,10),label:'',fixtures:[]};draft.rounds.push(x);roundId=x.id;fixtureId=null}
      if(a==='remove-round'){if(!confirm('Delete this round and all its scorecards?'))return;draft.rounds=draft.rounds.filter(x=>x.id!==r.id);roundId=fixtureId=null}
      if(a==='add-fixture'){const stage=M.roundStage(r);if(stage==='grand_final'&&r.fixtures.length)throw Error('This grand final already has a fixture.');if(draft.teams.length<1)throw Error('Add teams first.');const used=new Set(r.fixtures.flatMap(f=>[f.homeTeamId,f.awayTeamId])),available=draft.teams.filter(t=>!used.has(t.id));if(!available.length)throw Error('Every team already has a fixture in this round.');if(stage!=='regular'&&available.length<2)throw Error('A finals tie needs two available teams.');const x=T.scheduledFixture(available[0].id,available[1]?.id||'');r.fixtures.push(x);fixtureId=x.id;fillDefaultSquads(x)}
      if(a==='remove-fixture'){if(!confirm('Delete this fixture and its scorecard?'))return;r.fixtures=r.fixtures.filter(x=>x.id!==f.id);fixtureId=null}
      if(a==='lineup-add'){const pid=$('#caLineup-'+side).value;if(!pid)throw Error('Choose a player.');const list=f[side+'Lineup']??=[];if(list.includes(pid))throw Error('This player is already in the lineup.');list.push(pid)}
      if(a==='lineup-remove')f[side+'Lineup'].splice(index,1);
      if(a==='lineup-up'||a==='lineup-down'){
        const list=f[side+'Lineup'].slice(),other=index+(a==='lineup-up'?-1:1);
        if(other<0||other>=list.length)return;
        [list[index],list[other]]=[list[other],list[index]];
        if(!changeSquad(f,side,next=>{next[side+'OrderEdited']=true;next[side+'Lineup']=list;}))return;
      }
      if(a==='squad-replace'){
        const picker=btn.closest('details'),out=picker.querySelector('[data-ca="squad-out"]').value,
          incoming=picker.querySelector('[data-ca="squad-in"]').value;
        if(!out||!incoming)throw Error('Choose the player to replace and their replacement.');
        const ids=f[side+'Lineup'].map(pid=>pid===out?incoming:pid);
        if(!changeSquad(f,side,next=>{
          // Keep a manually ordered squad in its existing order. Otherwise use registered order.
          if(next[side+'OrderEdited'])next[side+'Lineup']=ids;
          T.lineup(draft,next,side,ids);
        }))return;
      }
      if(a==='washout-no-play')T.washOut(f,draft,true);
      if(a==='generate-card'){if(hasScores(f)&&!confirm('Replace this scorecard and its entered scores with the selected squads?'))return;f.rubbers=T.generate(draft,f);f.autoStatus=true;T.finish(f,draft);}
      if(a==='jump-scores'){$('.ca-score-toolbar')?.scrollIntoView({behavior:'smooth',block:'start'});return}if(a==='edit-this-match'){const details=document.querySelectorAll('#caBody .ca-rubber .ca-match-details')[index];if(details){details.open=true;details.scrollIntoView({behavior:'smooth',block:'nearest'});details.querySelector('select[data-ca="match-player"]')?.focus();}return}
      if(a==='quick-winner'){f.rubbers[index].quickWinner=side;btn.closest('.ca-winner-choice').querySelectorAll('button').forEach(b=>{b.classList.toggle('primary',b.dataset.side===side);b.classList.toggle('secondary',b.dataset.side!==side)});return}
      if(a==='quick-score'){const m=f.rubbers[index];if(m.home.concat(m.away).includes(M.NO_PLAYER)){message('Missing-player matches use Forfeit or No Contest. Choose real players before entering a played score.',true);return}const away=quickWinner(m)==='away';m.sets=[{h:Number(away?btn.dataset.away:btn.dataset.home),a:Number(away?btn.dataset.home:btn.dataset.away),mt:false}];m.status='Completed';const card=btn.closest('.ca-rubber');card.querySelector('[data-ca="score-h"]').value=m.sets[0].h;card.querySelector('[data-ca="score-a"]').value=m.sets[0].a;refreshScores();mark();return;}
      if(a==='squad-first'||a==='squad-clear'){
        const needed=Math.max(Number(draft.singlesSlots),2*Number(draft.doublesSlots));
        const ids=a==='squad-clear'?[]:draft.players.filter(p=>p.teamId===f[side+'TeamId']&&!p.emergency&&!p.archived)
          .sort((a,b)=>a.order-b.order).slice(0,needed).map(p=>p.id);
        if(!changeSquad(f,side,next=>{
          if(a==='squad-clear')delete next[side+'DoublesPairs'];
          next[side+'OrderEdited']=false;
          T.lineup(draft,next,side,ids);
        }))return;
      }
      if(a==='squad-previous'){
        const team=f[side+'TeamId'],previous=draft.rounds.filter(x=>x.number<r.number).sort((a,b)=>b.number-a.number)
          .flatMap(x=>x.fixtures).find(x=>(x.homeTeamId===team||x.awayTeamId===team)&&
            ((x[x.homeTeamId===team?'homeLineup':'awayLineup']||[]).length||x.rubbers?.length));
        if(!previous)throw Error('No earlier squad found for this team.');
        const oldSide=previous.homeTeamId===team?'home':'away',ids=previous[oldSide+'Lineup']?.length
          ?previous[oldSide+'Lineup']:[...new Set(previous.rubbers.flatMap(m=>m[oldSide]))];
        if(!changeSquad(f,side,next=>{
          next[side+'Lineup']=ids.filter(id=>draft.players.some(p=>p.id===id));
          next[side+'DoublesPairs']=T.doublesPairs(draft,previous,oldSide);
          next[side+'OrderEdited']=true;
          T.lineup(draft,next,side,next[side+'Lineup']);
        }))return;
      }

      if(a==='add-single'||a==='add-double'){const type=a==='add-single'?'Singles':'Doubles',position=Math.max(0,...f.rubbers.filter(m=>m.type===type).map(m=>Number(m.position)))+1;f.rubbers.push(makeMatch(type,position))}
      if(a==='remove-match')f.rubbers.splice(index,1);
      if(a==='match-up'||a==='match-down'){const other=index+(a==='match-up'?-1:1);if(other>=0&&other<f.rubbers.length)[f.rubbers[index],f.rubbers[other]]=[f.rubbers[other],f.rubbers[index]]}
      mark();render();
    }catch(error){message(error.message,true)}
  }
  root.addEventListener('vtd-module-toggle',()=>{bindSettings();bindHeader();if(!enabled()){unlocked=false;dirty=false;draft=null;$('#customAdminOverlay')?.classList.add('hidden');root.dispatchEvent(new Event('vtd-custom-sections-change'))}else root.dispatchEvent(new Event('vtd-custom-sections-change'))});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#customAdminOverlay')?.classList.contains('overlay')&&!$('#customAdminOverlay').classList.contains('hidden')){e.stopImmediatePropagation();close()}},true);
  function openBackup(backup){
    if(!['vtd-custom-sections','brta-custom-sections'].includes(backup?.format)||backup.version!==1||!Array.isArray(backup.sections)||backup.sections.length!==1)throw Error('Choose a single editable Custom Competitions JSON backup.');
    const section=backup.sections[0];M.validate(section);
    const previous=read().find(s=>s.id===section.id);
    if(previous&&!confirm('Replace the existing local competition with this exported version?'))return false;
    // show the editor before the change event, preventing the app from reloading
    // an existing local section and closing the newly opened editor.
    draft=editable(section);tab='setup';roundId=fixtureId=null;dirty=false;
    ensureOverlay();$('#customAdminOverlay').classList.remove('hidden');
    persist(read().filter(s=>s.id!==section.id).concat(M.clone(section)));
    open();return true;
  }
  function openCopy(backup){
    const section=M.clone(backup.sections[0]);
    section.id='local-'+id();
    section.name+=' (copy)';
    section.updatedAt=new Date().toISOString();
    T.completeCopiedDraw(section);
    const opened=openBackup({...backup,sections:[section]});
    if(opened&&section.players.some(player=>player.noCode)){
      message('Copied with unidentified players. Their results count for the teams. To identify a player, edit their name and clear Unidentified under Teams & players.');
    }
    return opened;
  }
  root.CustomSections={catalog,payload,canLeave:()=>!dirty||confirm('Leave the editor with unsaved changes?'),openCopy,bindSettings,bindHeader,open,openSection,openFixture,openBackup,metadata,validate:M.validate};
})(window);
