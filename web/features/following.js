(function(){'use strict';const M=BRTAFixtureRecords,KEY='brta-following-v1';let state;try{state=JSON.parse(localStorage.getItem(KEY)||'{}')}catch{}state={pins:[],pending:[],notify:true,...state};if(!Array.isArray(state.pins))state.pins=[];if(!Array.isArray(state.pending))state.pending=[];const validPin=p=>p&&p.kind==='player'&&typeof p.name==='string'&&typeof p.scope==='string'&&typeof p.sectionCode==='string';state.pins=state.pins.filter(validPin);state.pending=state.pending.filter(p=>validPin(p)&&Array.isArray(p.matches)&&p.matches.every(m=>m&&typeof m.label==='string'));for(const pin of state.pins)if(!Array.isArray(pin.observations)||pin.observations.some(o=>!o||typeof o.id!=='string'||typeof o.signature!=='string'))pin.observations=null;let checking=false,checked=false,opened=false,navigationRequest=0;
const pinSource = pin => pin.scope.split('|')[3] || 'brta';
const visiblePin = pin => D?.meta?.is_custom ? pin.isCustom : !pin.isCustom && pinSource(pin) === (window.VTDData?.currentId() || 'brta');
const persist=()=>localStorage.setItem(KEY,JSON.stringify(state)),pinKey=(kind,name)=>M.key({scope:M.scope(D),kind,name});
function snapshot(data,pin){if(pin.kind==='team'){const row=(data.standings||[]).find(r=>r.team===pin.name);return row?{record:(row.wins??0)+'–'+(row.draws??0)+'–'+(row.losses??0),points:row.points}:null}const row=(data.singles||[]).find(r=>r.player===pin.name)||(data.doublesIndividuals||[]).find(r=>r.player===pin.name);return row?{rating:row.rating,record:(row.wins??0)+'–'+(row.losses??0)}:null}
function makePin(kind,name){const meta=viewCatalog.find(s=>s.section_code===D.meta.section_code),pin={kind,name,modelChoice:D.meta.modelChoice||D.meta.predictionModel||(D.meta.ratingModel==='V3B'?'RM3b':'RM3'),ratingCentre:D.meta.ratingCentre??1500,ratingModel:D.meta.ratingModel||'V3',scope:M.scope(D),sectionCode:D.meta.section_code,seasonId:D.meta.season_id,seasonKey:activeHistorySeasonId||'',sectionLabel:D.meta.section_label,competitionLabel:D.meta.competition_label,dataPath:meta?.data_path||'data/site/sections/'+D.meta.section_code+'.json',isCustom:!!D.meta.is_custom,isArchive:!!activeHistorySeasonId||!!D.meta.is_archive};pin.observations=M.observations(D,pin);pin.summary=snapshot(D,pin);return pin}
function button(kind,name){const on=state.pins.some(p=>M.key(p)===pinKey(kind,name));return '<button class="follow82-star player-follow-star" type="button" data-follow82-kind="'+kind+'" data-follow82-name="'+esc(name)+'" aria-label="'+(on?'Unfollow ':'Follow ')+esc(name)+'" title="'+(on?'Unfollow':'Follow')+'" aria-pressed="'+on+'">'+(window.BRTAPlayerFollowing?.icon||'★')+'</button>'}
function updateBadge(){const b=$('#following82Open');if(b){b.textContent='★';b.setAttribute('aria-label','Following'+(state.pending.some(visiblePin)?' · '+state.pending.filter(visiblePin).length+' updates':''));b.classList.toggle('has-updates',state.pending.some(visiblePin))}}
function addLab(){if(!D?.meta?.is_custom)return;const ctx=lab8Context||{name:activeProfilePlayer,pair:false};if(!ctx.name||ctx.pair||$('#profileOverlay').classList.contains('hidden'))return;const head=$('#profileContent .profile-head');if(head&&!$('#profileContent [data-follow82-kind]'))head.querySelector('h2').insertAdjacentHTML('beforeend',button('player',ctx.name))}

new MutationObserver(addLab).observe($('#profileContent'),{childList:true});
let onlyFollowing=false;const originalRatings=renderRatings;renderRatings=function(){originalRatings();if(!onlyFollowing)return;let found=0;const rows=[...document.querySelectorAll('#ratingBody tr')];for(const row of rows){const buttons=[...row.querySelectorAll('[data-player],[data-history-player],[data-global-player]')];if(!buttons.length)continue;const keep=buttons.some(b=>state.pins.some(p=>visiblePin(p)&&p.kind==='player'&&p.name===(b.dataset.player||b.dataset.historyPlayer||b.dataset.globalPlayer)&&(b.dataset.sectionCode?p.sectionCode===b.dataset.sectionCode&&(p.seasonKey||'current')===(b.dataset.seasonKey&&!b.dataset.seasonKey.endsWith(':current')?b.dataset.seasonKey:'current'):p.scope===M.scope(D))));row.hidden=!keep;if(keep)found++}let header=null,visible=false;for(const row of rows){if(!row.querySelector('[data-player],[data-history-player],[data-global-player]')){if(header)header.hidden=!visible;header=row;visible=false}else if(!row.hidden)visible=true}if(header)header.hidden=!visible;if(!found)$('#ratingBody').insertAdjacentHTML('beforeend','<tr><td colspan="12" class="small-note">No followed players in these results.</td></tr>')};$('#search').oninput=renderRatings;
const openButton=document.createElement('button');openButton.id='following82Open';openButton.className='search-options-button';openButton.textContent='★';openButton.setAttribute('aria-label','Following');openButton.title='Manage Following';openButton.onclick=()=>open();$('#ratingFilters').append(openButton);

function updatesHTML(){return state.pending.filter(visiblePin).map(n=>'<article class="follow82-note"><b>'+esc(n.name)+'</b><p>'+esc(n.sectionLabel)+' · '+esc(n.competitionLabel)+'</p><span>'+n.matches.length+' new or corrected result'+(n.matches.length===1?'':'s')+' · '+esc([...new Set(n.matches.map(m=>m.label))].join(', '))+'</span><div><button class="export-link" data-follow82-open="'+esc(n.key)+'">View '+(n.kind==='team'?'team':'player')+' →</button></div></article>').join('')}
const pinStatuses = new WeakMap();

function open(notifications=false){
 const rows=state.pins.filter(visiblePin).map(p=>'<article class="following84-row"><div><h3>'+esc(p.name)+'</h3><p>'+esc(p.sectionLabel)+' · '+esc(p.competitionLabel)+'</p><div class="following84-record">'+(p.summary?'<b>'+esc(p.summary.record)+'</b><span>'+(p.summary.rating!=null?esc(p.summary.rating)+' Power':'')+'</span>':'')+'</div>'+(pinStatuses.has(p)?'<p>'+esc(pinStatuses.get(p))+'</p>':'')+'</div><div class="following84-actions"><button class="button secondary" data-follow82-open="'+esc(M.key(p))+'">'+(pinStatuses.get(p)==='Saved season has ended'?'Find in History':'Player Lab')+'</button><button class="export-link" data-follow82-remove="'+esc(M.key(p))+'">Unfollow</button></div></article>').join('');
 const html='<div class="following84">'+(state.pending.some(visiblePin)?'<section class="following84-updates"><h3>Since your last visit</h3>'+updatesHTML()+'<button class="button secondary" data-follow82-read>Mark as read</button></section>':'')+(notifications?'':'<label class="following84-toggle"><input id="follow821Only" type="checkbox" '+(onlyFollowing?'checked':'')+'><span>Only followed players in Ratings</span></label><div class="following84-list">'+(rows||'<div class="following84-empty"><b>No players followed yet</b><p>Open a Player Lab and select the star to add someone here.</p></div>')+'</div><footer class="following84-footer"><label class="following84-toggle"><input id="follow82Notify" type="checkbox" '+(state.notify?'checked':'')+'><span>Show new results when I return</span></label><button class="button secondary" data-follow82-check>Check for updates</button><p id="follow82Status" role="status">Saved on this device, for each season and section.</p></footer>')+'</div>';
 const overlay=BRTAOverlays.openSheet(notifications?'Following updates':'Following players',html);overlay?.classList.add('following84-overlay');if($('#follow821Only'))$('#follow821Only').onchange=e=>{onlyFollowing=e.target.checked;renderRatings()};if($('#follow82Notify'))$('#follow82Notify').onchange=e=>{state.notify=e.target.checked;persist()}
}
async function dataFor(pin) {
  if (pin.isCustom) {
    const section = CustomSections.catalog().find(row => row.section_code === pin.sectionCode);
    return section ? CustomSections.payload(section.section_code) : null;
  }
  const competition = pin.scope.split('|')[0];
  const id = pinSource(pin);
  const source = await window.VTDData?.profile(id);
  const catalog = source ? (await VTDData.bundle(source)).catalog : associationData().catalog;
  if (pin.seasonId && catalog.some(row => row.competition_code === competition) &&
      !catalog.some(row => row.competition_code === competition && row.season_id === pin.seasonId)) return null;
  const response = await (window.VTDData?.fetch || fetch)(pin.dataPath, { cache: 'no-store' }, id);
  if (!response.ok) throw Error('Section unavailable');
  const data = await response.json();
  return M.scope(data) === pin.scope ? data : null;
}
function check(auto=false){
 if(auto)return checkPins(true);
 return BRTAActivity.run('Checking followed players',task=>checkPins(false,task));
}
async function checkPins(auto, task) {
  if (checking) return;
  checking = true;
  const groups = new Map();
  const scopePins = state.pins.filter(visiblePin);
  for (const pin of scopePins) {
    if (pin.isArchive) {
      pinStatuses.set(pin, 'Archived season');
      continue;
    }
    if (!groups.has(pin.scope)) groups.set(pin.scope, []);
    groups.get(pin.scope).push(pin);
  }
  const jobs = [...groups.values()];
  const checkedPins = new Set();

  async function updatePin(data, pin) {
    if (!state.pins.includes(pin)) return;
    try {
      const summaryData = await layoutApplyModel(data, pin.modelChoice || (pin.ratingModel === 'V3B' ? 'RM3b' : 'RM3'));
      if (!state.pins.includes(pin)) return;
      const current = M.observations(data, pin);
      const delta = M.changes(pin.observations, current);
      if (delta.length) {
        const key = M.key(pin);
        const pending = state.pending.find(item => item.key === key);
        if (pending) {
          const matches = new Map(pending.matches.map(match => [match.id, match]));
          delta.forEach(match => matches.set(match.id, match));
          pending.matches = [...matches.values()];
        } else state.pending.push({ ...pin, key, matches: delta });
      }
      const summary = snapshot(summaryData, pin);
      const model = summaryData.meta?.ratingModel || 'V3';
      const centre = summaryData.meta?.ratingCentre ?? 1500;
      pin.ratingChange = pin.ratingModel === model && (pin.ratingCentre ?? 1500) === centre &&
        summary?.rating != null && pin.summary?.rating != null ? summary.rating - pin.summary.rating : null;
      Object.assign(pin, { ratingModel: model, ratingCentre: centre, summary, observations: current });
      pinStatuses.delete(pin);
      checkedPins.add(pin);
    } catch {
      pinStatuses.set(pin, 'Could not check ratings');
    }
  }

  async function worker() {
    while (jobs.length) {
      const pins = jobs.shift();
      const first = pins[0];
      try {
        const data = await dataFor(first);
        if (data) {
          for (const pin of pins) await updatePin(data, pin);
        } else {
          const status = first.isCustom ? 'Custom section unavailable' : 'Saved season has ended';
          pins.forEach(pin => pinStatuses.set(pin, status));
        }
      } catch {
        pins.forEach(pin => pinStatuses.set(pin, 'Could not check this section'));
      }
    }
  }

  try {
    task?.stage(15, 'Checking saved sections for results…');
    await Promise.all([worker(), worker(), worker()]);
    task?.stage(90, 'Updating your followed results…');
    persist();
    updateBadge();
    if (auto && state.notify && state.pending.some(visiblePin) && !opened) {
      function offer() {
        if (!state.pending.some(visiblePin)) return;
        if (document.querySelector('.overlay:not(.hidden)')) {
          setTimeout(offer, 2000);
          return;
        }
        opened = true;
        open(true);
      }
      setTimeout(offer, 1400);
    } else if (!auto) {
      const total = scopePins.length;
      const count = scopePins.filter(pin => checkedPins.has(pin)).length;
      open();
      $('#follow82Status').textContent = total ? 'Checked ' + count + ' of ' + total + ' followed players.' : 'No followed players to check.';
    }
  } finally {
    checking = false;
  }
}
async function navigate(key){
 const request=++navigationRequest,sectionRequest=loadingToken;
 const pin=state.pins.find(p=>visiblePin(p)&&M.key(p)===key);
 if(!pin)return;
 return BRTAActivity.run('Opening '+pin.name,async task=>{
   try{
     const archived = pin.isArchive || pinStatuses.get(pin) === 'Saved season has ended';
     const history=archived?await ensureHistoryCatalog():null;
     const season = history?.seasons.find(s => !s.is_current && (
       pin.seasonKey ? s.id === pin.seasonKey :
       s.season_id === pin.seasonId && s.competition_code === pin.scope.split('|')[0]
     ));
     if(request!==navigationRequest||sectionRequest!==loadingToken)return false;
     if(archived&&!season)throw Error('This archived season is not available.');
     const catalog=season?historySeasonSections(season):currentCatalog();
     const section = catalog.find(row => row.section_code === pin.sectionCode) ||
       (archived && catalog.find(row => row.source_section_code === pin.sectionCode));
     if(!section)throw Error('This saved section is unavailable in the selected season.');
     activeHistorySeasonId=season?.id||null;
     viewCatalog=catalog;
     if(!await loadSection(section.section_code,null,task)||request!==navigationRequest)return false;
     BRTAOverlays.dismissSheet();
     if(pin.kind==='team'){switchPage('teams');BRTATeamLabUI.open(pin.name);await window.BRTAClubs?.ready()}
     else{switchPage('ratings');openProfile(pin.name)}
     return true;
   }catch(error){
     if(request===navigationRequest)BRTAOverlays.openSheet('Following','<p>'+esc(error.message)+'</p>');
     return false;
   }
 },{priority:1,message:'Finding the saved section…'});
}
document.addEventListener('click',e=>{const toggle=e.target.closest('[data-follow82-kind]');if(toggle){const kind=toggle.dataset.follow82Kind;if(kind!=='player')return;const name=toggle.dataset.follow82Name,key=pinKey(kind,name),at=state.pins.findIndex(p=>M.key(p)===key);if(at>=0){state.pins.splice(at,1);state.pending=state.pending.filter(n=>n.key!==key)}else state.pins.push(makePin(kind,name));persist();document.querySelectorAll('[data-follow82-kind]').forEach(b=>{if(b.dataset.follow82Kind===kind&&b.dataset.follow82Name===name)b.outerHTML=button(kind,name)});updateBadge();return}const remove=e.target.closest('[data-follow82-remove]');if(remove){const key=remove.dataset.follow82Remove;state.pins=state.pins.filter(p=>M.key(p)!==key);state.pending=state.pending.filter(p=>p.key!==key);persist();updateBadge();open();return}const nav=e.target.closest('[data-follow82-open]');if(nav){navigate(nav.dataset.follow82Open);return}if(e.target.closest('[data-follow82-read]')){state.pending=state.pending.filter(p=>!visiblePin(p));persist();updateBadge();open();return}if(e.target.closest('[data-follow82-check]'))check()});
window.addEventListener('brta-section-ready',()=>{updateBadge();if(!checked&&D?.meta?.is_custom){checked=true;check(true)}});updateBadge();document.addEventListener('click',e=>{if(e.target.closest('#searchOptionsBtn')){const host=$('#searchOptionsOverlay .search-options-sheet');if(!host.querySelector('[data-follow821-manage]')){const b=document.createElement('button');b.className='export-link';b.dataset.follow821Manage='';b.textContent='Manage Following';b.onclick=()=>open();host.append(b)}}});window.BRTAFollowing={check,open};
})();


/* BRTA Power Ratings 9.9g */
