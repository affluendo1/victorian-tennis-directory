// An installed predecessor can still insert this URL into a historical page.
(function () {
  'use strict';
  const scope = new URL('./', document.currentScript.src);
  const [release, ...route] = location.pathname.slice(scope.pathname.length).split('/');
  const home = new URL('../../', scope);
  window.stop();
  try {
    if (localStorage.getItem('vtd-module-enabled-v1') === '1' && /^[a-z]+[0-9]+$/i.test(release)) {
      home.pathname += 'Definitely nothing here/extras/past-software/';
      home.searchParams.set('release', release);
      if (/^(current|history)\/[a-z0-9][a-z0-9_/-]*$/i.test(route.join('/'))) home.searchParams.set('route', route.join('/'));
    }
  } catch {}
  location.replace(home);
})();
