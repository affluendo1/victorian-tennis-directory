(function (root) {
  'use strict';
  const key = 'vtd-module-enabled-v1';
  function enabled() {
    try { return localStorage.getItem(key) === '1'; }
    catch { return false; }
  }
  let previous = enabled();
  function sync() {
    const current = enabled();
    if (previous === current) return;
    previous = current;
    root.dispatchEvent(new Event('vtd-module-toggle'));
  }
  root.addEventListener('vtd-module-toggle', () => { previous = enabled(); });
  root.addEventListener('storage', event => {
    if (event.key === key || event.key === null) sync();
  });
  root.addEventListener('pageshow', sync);
  root.VTDExtras = { enabled };
})(window);
