/* Shared map expansion and optional embed providers. */
(function(root){
 'use strict';
 function mapURL({latitude,longitude,span=.02}){
  if(![latitude,longitude,span].every(Number.isFinite)||Math.abs(latitude)>85||Math.abs(longitude)>180||span<=0||span>30)throw new RangeError('Invalid map coordinates or span');
  const url=new URL('https://www.openstreetmap.org/export/embed.html');
  url.searchParams.set('bbox',[Math.max(-180,longitude-span),Math.max(-85,latitude-span),Math.min(180,longitude+span),Math.min(85,latitude+span)].join(','));
  url.searchParams.set('layer','mapnik');url.searchParams.set('marker',latitude+','+longitude);return url.href;
 }
 function expandControl(container, title, {button,signal}={}) {
  const control=button||document.createElement('button');
  control.type='button';
  control.className='button secondary';
  control.textContent='Expand map';
  control.setAttribute('aria-haspopup','dialog');
  if(!button)container.before(control);
  control.onclick=()=>{
   const anchor=document.createComment('Inline map');
   container.before(anchor);
   const closeOnAbort=()=>{if(dialog.isConnected)dialog.querySelector('[data-sheet-close].close-btn').click();};
   const dialog=BRTAOverlays.openSheet(title,'<div class="vtd-expanded-map"></div>',{
    className:'vtd-map-dialog',
    onDismiss(){signal?.removeEventListener('abort',closeOnAbort);anchor.replaceWith(container);}
   });
   dialog.querySelector('.vtd-expanded-map').append(container);
   signal?.addEventListener('abort',closeOnAbort,{once:true});
  };
  return control;
 }
 function mount(container,options){
  const url=mapURL(options),frame=document.createElement('iframe');frame.title=options.title||'Location map';frame.src=url;frame.loading='lazy';frame.referrerPolicy='strict-origin-when-cross-origin';frame.allowFullscreen=true;frame.style.cssText='display:block;width:100%;height:360px;border:0';container.append(frame);const button=expandControl(frame,frame.title);return()=>{button.remove();frame.remove();};
 }
 const api=Object.freeze({mapURL,mount,expandControl});root.BRTAMaps=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
/* BRTA Power Ratings 9.9g */
