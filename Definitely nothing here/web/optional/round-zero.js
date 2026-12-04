(function () {
  'use strict';
  const storage = 'vtd-r0-state';
  const messages = ['This result has not been entered.', 'This result is still not available.',
    'You have already checked this result.', 'There is nothing else to see here.'];
  const state = () => { try { return JSON.parse(localStorage.getItem(storage)) || {}; } catch { return {}; } };
  const save = value => localStorage.setItem(storage, JSON.stringify(value));
  const section = () => String(D?.meta?.section_code || '');
  const eligible = () => window.VTDExtras.enabled() && D?.meta?.is_archive && !D.meta.is_custom && activePage === 'results';
  let rolledSection, visible;
  const fixture = {
    fixtureId: 'round-zero-secret', round: 0, date: 'Date unavailable',
    home: 'Home', away: 'Away', status: 'Completed', simulated: true,
    homeRubbers: 6, awayRubbers: 6, homeGames: 6, awayGames: 6, homePoints: 6, awayPoints: 6,
    rubbers: Array.from({length: 6}, (_, i) => ({
      type: i < 2 ? 'Doubles' : 'Singles', position: i < 2 ? i + 1 : i - 1,
      home: '—', away: '—', score: '6–6'
    }))
  };
  function show() {
    document.querySelector('[data-round-zero]')?.remove();
    if (!eligible()) return;
    const s = state();
    if (s.hidden === section()) return;
    if (s.hidden && s.hidden !== section()) { s.hidden = ''; s.visits = 0; save(s); }
    if (D !== rolledSection) {
      rolledSection = D;
      visible = Math.random() < 1 / 25;
    }
    if (!visible) return;
    const holder = document.querySelector('#resultsList');
    if (!holder || !D.results?.length) return;
    holder.insertAdjacentHTML('beforeend', '<section class="result-round" data-round-zero><header class="result-round-head"><h2>Round 0</h2><span>Date unavailable</span></header><div class="result-round-matches">' + matchCard(fixture).replace('data-match-id="round-zero-secret"', 'data-round-zero-open') + '</div></section>');
  }
  window.addEventListener('vtd-section-ready', show);
  window.addEventListener('vtd-module-toggle', () => {
    if (!window.VTDExtras.enabled()) {
      visible = false;
      rolledSection = null;
      for (const overlay of document.querySelectorAll('.overlay[data-round-zero]')) {
        if (overlay.querySelector('[data-round-zero-return], [data-round-zero-player]') ||
            overlay.querySelector('#resultContent .small-note')?.textContent.startsWith('This result')) close('#' + overlay.id);
        delete overlay.dataset.roundZero;
      }
    }
    show();
  });
  show();
  const original = renderResults;
  renderResults = function () { original(); show(); };
  document.addEventListener('click', event => {
    if (!eligible()) return;
    if (event.target.closest('[data-round-zero-open]')) {
      const s = state(); s.visits = (s.visits || 0) + 1; save(s);
      const result = document.querySelector('#resultOverlay');
      const message = messages[Math.min(s.visits - 1, 3)];
      delete result.dataset.simulated;
      result.querySelector('.round84-externalnav')?.remove();
      result.querySelector('.round841-controls')?.remove();
      document.querySelector('#resultContent').innerHTML = resultDetailHTML(fixture) +
        (s.visits < 5 ? '<p class="small-note">' + message + '</p>' +
          (s.visits === 4 ? '<small>Last checked: tomorrow</small>' : '')
          : '<button type="button" class="export-link" data-round-zero-player>View player</button>');
      result.dataset.roundZero = '';
      eightRaise(result); result.classList.remove('hidden'); document.body.classList.add('modal-open');
    }
    if (event.target.closest('[data-round-zero-player]')) {
      close('#resultOverlay');
      const profile = document.querySelector('#profileOverlay');
      document.querySelector('#profileContent').innerHTML = '<div class="profile-head"><div class="kicker">Player Lab</div><h2>—</h2></div><div class="lab-metric"><span>Last seen</span><strong>Just now</strong></div><button type="button" class="button secondary" data-round-zero-return>Return to Round 0</button>';
      const s = state(); s.hidden = section(); save(s); document.querySelector('[data-round-zero]')?.remove();
      profile.dataset.roundZero = '';
      eightRaise(profile); profile.classList.remove('hidden'); document.body.classList.add('modal-open');
    }
    if (event.target.closest('[data-round-zero-return]')) close('#profileOverlay');
  });
})();
