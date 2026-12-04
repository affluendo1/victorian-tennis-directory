(() => {
  'use strict';
  window.VTDExtrasActivity = (action, target) => {
    if (window.VTDExtras.enabled()) window.dispatchEvent(new CustomEvent('vtd-club-activity', {detail: {action, target}}));
  };
  window.VTDExtraPlayerHeading = () => {
    if (!window.VTDExtras.enabled()) return;
    const heading = document.querySelector('#profileContent .profile-head h2');
    if (!heading) return;
    window.VTDExtrasActivity('player', heading.textContent);
    if (Math.random() >= .01) return;
    heading.classList.add('player-lab-rainbow');
    window.dispatchEvent(new Event('vtd-player-lab-rainbow'));
  };
  window.addEventListener('vtd-module-toggle', () => {
    if (!window.VTDExtras.enabled()) {
      document.querySelectorAll('.player-lab-rainbow').forEach(heading => heading.classList.remove('player-lab-rainbow'));
    }
  });
})();
