(() => {
const $ = selector => document.querySelector(selector);
function closeLogo(){
 const overlay=$('#logoSecretOverlay');
 if(!overlay||overlay.classList.contains('hidden'))return;
 overlay.classList.add('hidden');
 if(!document.querySelector('.overlay:not(.hidden)'))document.body.classList.remove('modal-open');
 $('#brandLogoSecret')?.focus({preventScroll:true});
}
function openLogo(){
 if (!window.VTDExtras.enabled()) return;
 window.VTDRouteUI?.secret();
 let overlay=$('#logoSecretOverlay');
 if(!overlay){document.body.insertAdjacentHTML('beforeend', `<div id="logoSecretOverlay" class="overlay hidden"><div class="overlay-backdrop" data-logo-secret-close></div><section class="logo-secret-sheet" role="dialog" aria-modal="true" aria-labelledby="logoSecretTitle"><button id="logoSecretClose" type="button" class="close-btn" aria-label="Close">×</button><div class="overlay-title"><div class="kicker">VICTORIAN TENNIS DIRECTORY</div><h2 id="logoSecretTitle">Prepare.</h2></div></section></div>`);overlay=$('#logoSecretOverlay');}
 overlay.classList.remove('hidden');
 document.body.classList.add('modal-open');
 $('#logoSecretClose')?.focus({preventScroll:true});
}

document.addEventListener('click', event => {
  if (event.target.closest('#brandLogoSecret')) openLogo();
  if (event.target.closest('#logoSecretClose,[data-logo-secret-close]')) closeLogo();
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !$('#logoSecretOverlay:not(.hidden)')) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  closeLogo();
}, true);
window.addEventListener('vtd-module-toggle', () => {
  if (!window.VTDExtras.enabled()) closeLogo();
});
})();
