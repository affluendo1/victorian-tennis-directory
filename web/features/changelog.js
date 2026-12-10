(function (root) {
  'use strict';

  const releases = root.VTD_RELEASES;
  const latest = releases[0];
  const followup=release=>/^(\d+(?:\.\d+)*[a-z]*)&[1-9]\d*$/i.exec(release.version)?.[1].replace(/^10$/,'10.0');
  const isAnchor=release=>/^\d+$/.test(release.version)||
    (!/^\d+[a-z]+$/i.test(release.version)&&!followup(release)&&['major','large'].includes(release.size));
  const parentRelease=releases.find(isAnchor)||latest,patches=releases.slice(0,releases.indexOf(parentRelease));
  let overlay;
  const pastSoftware = root.VTDPastSoftware;
  const canViewPast = () => pastSoftware && auxiliaryEnabled();
  let returnFocus;
  const escape = value => String(value).replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));

  function dateLabel(release) {
    const minutes = ({major:60,large:60,medium:30,small:30,tiny:10})[release.size] ?? 30;
    const interval = minutes * 60000;
    const parsed = Date.parse(release.committedAt);
    const rounded = new Date(Math.round((Number.isFinite(parsed)?parsed:Date.now()) / interval) * interval);
    return new Intl.DateTimeFormat('en-AU', {
      timeZone:'Australia/Melbourne', weekday:'long', day:'numeric', month:'long', year:'numeric',
      hour:'numeric', minute:minutes === 60 ? undefined : '2-digit', hour12:true
    }).format(rounded);
  }

  function time(release) {
    return '<time datetime="'+escape(release.committedAt)+'">'+escape(dateLabel(release))+'</time>';
  }

  function points(release) {
    const list = changes => '<ul class="release-points">'+changes.map(change => '<li>'+escape(change)+'</li>').join('')+'</ul>';
    const parent = followup(release);
    return (parent ? '<p class="release-followup">Follow-up to '+escape(parent)+'</p>' : '')+list(release.changes)+(release.otherChanges?.length?
      '<h4>Other changes</h4>'+list(release.otherChanges):'');
  }

  function patch(release) {
    return '<section class="release-patch" data-release-version="'+escape(release.version)+'">' +
      '<h4>'+escape([release.version, release.title].filter(Boolean).join(' · '))+'</h4>' +
      time(release)+points(release)+'</section>';
  }

  function settingsHTML() {
    return '<div class="settings-group settings-wide version-settings"><div><h3>Version</h3><strong class="site-version">'+escape(latest.version)+'</strong><p>See what’s new in Victorian Tennis Directory.</p></div><button class="button primary" type="button" data-changelog-open aria-haspopup="dialog" aria-controls="changelogOverlay">Changelog</button></div>';
  }

  function setTab(name, focus = false) {
    overlay.querySelectorAll('[data-changelog-tab]').forEach(tab => {
      const selected = tab.dataset.changelogTab === name;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected && focus) tab.focus();
    });
    overlay.querySelectorAll('[role="tabpanel"]').forEach(panel => {
      panel.hidden = panel.id !== 'changelog-'+name;
    });
    overlay.querySelector('.changelog-panels').scrollTop = 0;
  }

  function pastButton(release) {
    const alias = pastSoftware?.byVersion[release.historicalVersion || release.version];
    if (!alias || !/^\d+(?:\.\d+)?$/.test(release.version)) return '';
    return '<button class="release-past-button" type="button" hidden data-past-release="'+escape(alias)+
      '" aria-label="View historical release '+escape(release.version)+'">View past</button>';
  }

  function syncPastButtons() {
    const visible = canViewPast();
    overlay?.querySelectorAll('[data-past-release]').forEach(button => { button.hidden = !visible; });
  }

  function ensureOverlay() {
    if (overlay) return;
    overlay = document.createElement('div');
    overlay.id = 'changelogOverlay';
    overlay.className = 'overlay changelog-overlay hidden';
    overlay.innerHTML = '<div class="overlay-backdrop" data-changelog-close></div>'+
      '<section class="changelog-sheet" role="dialog" aria-modal="true" aria-labelledby="changelogTitle" aria-describedby="changelogTimezone">'+
      '<header class="changelog-header"><div><div class="kicker">VICTORIAN TENNIS DIRECTORY</div><h2 id="changelogTitle">Changelog</h2><p id="changelogTimezone">Update times shown in Melbourne time.</p></div><button class="changelog-close" type="button" data-changelog-close aria-label="Close changelog">×</button></header>'+
      '<div class="changelog-tabs" role="tablist" aria-label="Changelog views">'+
      '<button id="changelog-latest-tab" type="button" role="tab" aria-selected="true" aria-controls="changelog-latest" data-changelog-tab="latest">Latest update</button>'+
      '<button id="changelog-history-tab" type="button" role="tab" aria-selected="false" aria-controls="changelog-history" tabindex="-1" data-changelog-tab="history">Full history</button></div>'+
      '<div class="changelog-panels"><div id="changelog-latest" role="tabpanel" aria-labelledby="changelog-latest-tab" tabindex="0">'+
      '<article class="release-latest"><div class="release-latest-label">LATEST '+escape(parentRelease.size.toUpperCase())+' UPDATE</div><div class="release-heading"><h3>'+escape(parentRelease.version)+'</h3>'+(parentRelease.title?'<span>'+escape(parentRelease.title)+'</span>':'')+pastButton(parentRelease)+'</div>'+time(parentRelease)+points(parentRelease)+patches.slice().reverse().map(patch).join('')+'</article></div>'+
      '<div id="changelog-history" role="tabpanel" aria-labelledby="changelog-history-tab" tabindex="0" hidden><p class="changelog-history-hint">Choose an update to see what changed.</p><div class="release-history">'+releases.map(release =>
        '<div class="release-history-row' + (isAnchor(release) ? ' release-anchor' : '') +
        '" id="release-' + escape(release.version) + '"><details class="release-entry'+' release-'+release.size+'"><summary><span class="release-version">'+escape(release.version)+'</span><span class="release-name">'+escape(release.title||'')+(isAnchor(release) ? '<small>'+escape(release.size)+'</small>' : '')+'</span><span class="release-chevron" aria-hidden="true">⌄</span>'+time(release)+'</summary><div class="release-details">'+points(release)+'</div></details>'+pastButton(release)+'</div>'
      ).join('')+'</div></div></div></section>';
    document.body.appendChild(overlay);
    overlay.addEventListener('click', event => {
      if (event.target.closest('[data-changelog-close]')) close();
      const tab = event.target.closest('[data-changelog-tab]');
      if (tab) setTab(tab.dataset.changelogTab);
      const past = event.target.closest('[data-past-release]');
      if (past && canViewPast()) {
        const target = new URL('Definitely nothing here/extras/past-software/', document.baseURI);
        target.searchParams.set('release', past.dataset.pastRelease);
        location.assign(target);
      }
    });
  }

  function open() {
    ensureOverlay();
    syncPastButtons();
    if (!overlay.classList.contains('hidden')) return;
    returnFocus = document.activeElement;
    overlay.classList.remove('hidden');
    root.VTDOverlays.lock(overlay);
    document.body.classList.add('modal-open');
    setTab('latest', true);
  }

  function close() {
    if (!overlay || overlay.classList.contains('hidden')) return;
    overlay.classList.add('hidden');
    root.VTDOverlays.unlock(overlay);
    if (!document.querySelector('.overlay:not(.hidden)')) document.body.classList.remove('modal-open');
    if (returnFocus?.isConnected) returnFocus.focus({preventScroll:true});
  }

  document.addEventListener('click', event => {
    if (event.target.closest('[data-changelog-open]')) open();
  });

  // escape should close this bit while settings stays open
  document.addEventListener('keydown', event => {
    if (!overlay || overlay.classList.contains('hidden')) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
      return;
    }
    const tab = event.target.closest('[data-changelog-tab]');
    if (tab && ['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) {
      event.preventDefault();
      setTab(event.key === 'Home' ? 'latest' : event.key === 'End' ? 'history' : tab.dataset.changelogTab === 'latest' ? 'history' : 'latest', true);
    }
    if (event.key === 'Tab') {
      const focusable = [...overlay.querySelectorAll('button, summary, [tabindex="0"]')].filter(element => !element.closest('[hidden]') && element.tabIndex >= 0 && element.getClientRects().length);
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !overlay.contains(document.activeElement))) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !overlay.contains(document.activeElement))) {
        event.preventDefault(); first.focus();
      }
    }
  }, true);

  // nothing to compare on the first visit, so leave the changelog shut
  const seenKey = 'vtd-last-seen-release';
  let previousVersion;
  try { previousVersion = localStorage.getItem(seenKey); } catch {}
  let offered = false;
  function rememberVersion() {
    try { localStorage.setItem(seenKey, latest.version); } catch {}
  }
  function offerUpdate() {
    if (offered) return;
    if (!previousVersion || previousVersion === latest.version) {
      offered = true;
      rememberVersion();
      return;
    }
    const previousIndex = releases.findIndex(release => release.version === previousVersion);
    // an old cached page must not announce a downgrade.
    if (previousIndex < 1) { offered = true; return; }
    if (document.visibilityState === 'hidden' || document.querySelector('.overlay:not(.hidden)')) {
      setTimeout(offerUpdate, 1000);
      return;
    }
    offered = true;
    open();
    rememberVersion();
    const target = [...overlay.querySelectorAll('[data-release-version]')].find(element => element.dataset.releaseVersion === latest.version) || overlay.querySelector('.release-latest');
    let reduced = root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    try { reduced ||= localStorage.getItem('vtd-animations') === 'off'; } catch {}
    setTimeout(() => {
      if (overlay.classList.contains('hidden')) return;
      target.scrollIntoView({behavior: reduced ? 'instant' : 'smooth', block:'center'});
      target.classList.add('release-arrival');
    }, reduced ? 0 : 350);
  }
  root.addEventListener('vtd-module-toggle', syncPastButtons);
  root.addEventListener('vtd-section-ready', offerUpdate, {once:true});
  root.addEventListener('load', () => setTimeout(offerUpdate, 700), {once:true});

  root.VTDChangelog = Object.freeze({version:latest.version, settingsHTML, open, close});
})(window);
