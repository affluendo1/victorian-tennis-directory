/* present friendly labels without changing the internal TROLS player identity. */
(function(root){
'use strict';
const marker=/\[(?:Unnamed|Unlisted)\s+(?:player|emergency)(?:\s+[^\]]*)?\]/gi;
function isUnknown(value){return /^(?:\[(?:Unnamed|Unlisted)\s+(?:player|emergency)\b[^\]]*\]|(?:TROLS\s*)?No[\s-]?Code|Unidentified player)$/i.test(String(value??'').trim())}
function display(value){return String(value??'').replace(marker,'Unidentified player').replace(/\bTROLS\s+No[\s-]?Code\b/gi,'Unidentified player')}
function cleanImportedName(value){
 return String(value??'').replace(/&(?:nbsp|#160|#32|#x(?:20|a0));/gi,' ').trim()
  .replace(/^(\*\*|__)(.+?)\1$/,'$2').trim();
}
function copiedNames(section){
 if(!section.sourceSectionCode)return {};
 const teams=new Map(section.teams.map(team=>[team.id,team.name.replace(/\//g,' ').replace(/\s+/g,' ').trim()]));
 const sourceName=player=>typeof player.sourceName==='string'?player.sourceName:'';
 const baseName=player=>{
  if(sourceName(player))return sourceName(player);
  const name=cleanImportedName(player.name),team=teams.get(player.teamId);
  const suffix=team?name.lastIndexOf(' ('+team): -1;
  return suffix>0&&/^ ?\d*\)$/.test(name.slice(suffix+2+team.length))?name.slice(0,suffix):name;
 };
 const names=section.players.map(baseName),counts=new Map();
 for(const name of names)counts.set(name.toLowerCase(),(counts.get(name.toLowerCase())||0)+1);
 return Object.fromEntries(section.players.flatMap((player,i)=>{
  if(player.noCode)return [];
  const name=sourceName(player)||((counts.get(names[i].toLowerCase())||0)>1?names[i]:cleanImportedName(player.name));
  return name!==player.name?[[player.name,name]]:[];
 }));
}
function scrub(node){
 if(!node)return;
 function update(t){if(!t?.nodeValue)return;const x=display(t.nodeValue);if(x!==t.nodeValue)t.nodeValue=x}
 if(node.nodeType===3){if(!node.parentElement?.closest('script,style,textarea,pre,code'))update(node);return}
 if(node.nodeType!==1||node.closest('script,style,textarea,pre,code'))return;
 // screen readers and hover tooltips must not leak technical player identifiers either.
 const fixAttrs=el=>{for(const attr of ['title','aria-label','alt']){if(!el.hasAttribute(attr))continue;const raw=el.getAttribute(attr),safe=display(raw);if(raw!==safe)el.setAttribute(attr,safe)}};
 fixAttrs(node);node.querySelectorAll('[title],[aria-label],[alt]').forEach(fixAttrs);
 const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);let n;
 while((n=walker.nextNode()))if(!n.parentElement?.closest('script,style,textarea,pre,code'))update(n);
}
function start(){
 if(!document.body)return;
 scrub(document.body);
 new MutationObserver(records=>{for(const record of records){if(record.type==='characterData')scrub(record.target);else if(record.type==='attributes')scrub(record.target);else for(const n of record.addedNodes)scrub(n)}})
 .observe(document.body,{childList:true,characterData:true,attributes:true,attributeFilter:['title','aria-label','alt'],subtree:true});
}
if(typeof document!=='undefined'){
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
}
const api=Object.freeze({display,isUnknown,scrub,cleanImportedName,copiedNames});
if(typeof module==='object'&&module.exports)module.exports=api;
else root.BRTAPlayerDisplay=api;
})(typeof window==='undefined'?globalThis:window);
/* BRTA Power Ratings 9.9g */
