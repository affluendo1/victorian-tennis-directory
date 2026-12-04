(function (root) {
  'use strict';

  root.VTDExtrasReturn = function (complete, { title, message, duration, statuses, quotes }) {
    if (!root.VTDExtras.enabled()) return;
    const scene = document.getElementById('modeSwitchOverlay').cloneNode(true);
    scene.id = 'moreSettingsReturnScene';
    scene.classList.remove('hidden');
    scene.classList.add('ms-void-transition');
    const box = scene.querySelector('.mode-switch-box');
    const ring = scene.querySelector('.progress-ring');
    const percent = box.querySelector('b');
    const status = box.querySelector('[role="status"]');
    const heading = box.querySelector('h2');
    percent.removeAttribute('id');
    ring.removeAttribute('id');
    status.removeAttribute('id');
    heading.id = 'moreSettingsReturnTitle';
    ring.setAttribute('aria-labelledby', heading.id);
    scene.setAttribute('aria-labelledby', heading.id);
    ring.style.setProperty('--progress', '0deg');
    ring.setAttribute('aria-valuenow', '0');
    percent.textContent = '0%';
    heading.textContent = title;
    status.textContent = message;
    const tip = document.createElement('p');
    tip.className = 'mode-switch-tip';
    tip.textContent = quotes[0];
    box.prepend(tip);
    document.body.append(scene);
    scene.focus({ preventScroll: true });

    const start = performance.now();
    const milestones = root.AmbientParameters.progressPlan(duration);
    for (let i = 1; i < milestones.length; i++) {
      milestones[i].value = Math.max(milestones[i - 1].value, milestones[i].value);
    }
    const stopGame = root.VTDWaitingGame?.mount(scene);
    let shown = 0;
    let lastQuote = 0;
    let lastStatus = 0;
    let finish;
    function stop() {
      clearInterval(timer);
      clearTimeout(finish);
      stopGame?.();
      scene.remove();
    }
    const timer = setInterval(() => {
      if (!root.VTDExtras.enabled()) { stop(); return; }
      const elapsed = performance.now() - start;
      const progress = root.AmbientParameters.progressAt(milestones, elapsed);
      shown = Math.min(100, shown + Number(Math.floor(progress) > shown));
      ring.style.setProperty('--progress', Math.min(progress, shown + .999) * 3.6 + 'deg');
      ring.setAttribute('aria-valuenow', String(shown));
      percent.textContent = shown + '%';
      const quote = Math.floor(elapsed / 5000);
      if (quote !== lastQuote) {
        lastQuote = quote;
        tip.textContent = quotes[quote % quotes.length];
        tip.style.animation = 'none';
        void tip.offsetWidth;
        tip.style.animation = '';
      }
      const step = Math.floor(elapsed / 3500);
      if (step !== lastStatus) {
        lastStatus = step;
        status.textContent = statuses[step % statuses.length];
      }
      if (elapsed >= duration && shown === 100) {
        clearInterval(timer);
        finish = setTimeout(() => {
          stop();
          if (root.VTDExtras.enabled()) complete();
        }, 150);
      }
    }, 16);
    return stop;
  };
})(window);
