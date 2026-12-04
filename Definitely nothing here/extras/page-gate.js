(function () {
  'use strict';
  const source = new URL(document.currentScript.src);
  const directory = new URL('../../', source);
  function sync() {
    if (!window.VTDExtras.enabled()) {
      document.documentElement.hidden = true;
      location.replace(directory);
      return;
    }
    document.documentElement.hidden = false;
  }
  sync();
  window.addEventListener('vtd-module-toggle', sync);
  window.addEventListener('pageshow', sync);
})();
