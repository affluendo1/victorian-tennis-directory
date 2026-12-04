(function (root) {
  'use strict';
  let context, buffer, loading, active, source;
  const enabled = () => root.VTDExtras.enabled();

  function prime() {
    if (!enabled()) return;
    if (loading) return loading;
    const Audio = root.AudioContext || root.webkitAudioContext;
    if (!Audio) return;
    context = new Audio();
    context.resume().catch(() => {});
    loading = fetch('Definitely nothing here/assets/sequence-impact.mp3')
      .then(response => response.ok ? response.arrayBuffer() : Promise.reject())
      .then(bytes => context.decodeAudioData(bytes)).then(decoded => { buffer = decoded; }).catch(() => {});
    return loading;
  }

  function impact() {
    if (!context || !buffer) return;
    source = context.createBufferSource();
    const wet = context.createConvolver();
    const gain = context.createGain();
    const impulse = context.createBuffer(2, context.sampleRate * 3, context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
    }
    wet.buffer = impulse;
    source.buffer = buffer;
    gain.gain.value = .55;
    source.connect(gain);
    gain.connect(context.destination);
    gain.connect(wet);
    wet.connect(context.destination);
    source.start();
  }

  function stop() {
    active?.abort();
    active = null;
    source?.disconnect();
    source = null;
    document.body.classList.remove('ms-impact');
    document.querySelector('.ambient-sequence')?.remove();
    document.querySelector('.ms-crown-shards')?.remove();
  }

  async function start(overlay) {
    if (!enabled() || active) return;
    active = new AbortController();
    const {signal} = active;
    const wait = ms => new Promise(resolve => {
      const cancel = () => { clearTimeout(timer); resolve(false); };
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', cancel);
        resolve(enabled() && !signal.aborted);
      }, ms);
      signal.addEventListener('abort', cancel, {once: true});
    });
    async function type(element, text, delay) {
      element.textContent = '';
      for (const letter of text) {
        element.textContent += letter;
        if (!await wait(delay)) return false;
      }
      return true;
    }
    await prime();
    if (signal.aborted || !enabled()) return;
    const crown = overlay.querySelector('.ms-void-crown');
    if (crown) {
      const animation = crown.animate([{scale:'1'},{scale:'3'}],{duration:450,fill:'forwards',easing:'ease-in'});
      signal.addEventListener('abort', () => animation.cancel(), {once: true});
      await animation.finished.catch(() => {});
      if (signal.aborted || !enabled()) return;
      const box = crown.getBoundingClientRect();
      const shards = document.createElement('div');
      shards.className = 'ms-crown-shards';
      document.body.append(shards);
      for (let i = 0; i < 32; i++) {
        const shard = document.createElement('i');
        shard.style.left = box.x + box.width / 2 + 'px';
        shard.style.top = box.y + box.height / 2 + 'px';
        shards.append(shard);
        const angle = Math.random() * Math.PI * 2;
        const distance = 100 + Math.random() * 320;
        shard.animate([{transform:'translate(0,0) rotate(0)',opacity:1},
          {transform:'translate('+Math.cos(angle)*distance+'px,'+(Math.sin(angle)*distance+100)+'px) rotate('+
            (Math.random()*720)+'deg)',opacity:0}],{duration:900+Math.random()*300,fill:'forwards',easing:'cubic-bezier(.1,.6,.3,1)'});
      }
      void wait(1300).then(() => shards.remove());
      crown.style.opacity = '0';
    }
    impact();
    document.body.classList.add('ms-impact');
    if (!await wait(700)) return;
    const scene = document.createElement('div');
    scene.className = 'ambient-sequence';
    scene.innerHTML = '<p aria-live="polite"></p>';
    document.body.append(scene);
    const frame = requestAnimationFrame(() => scene.classList.add('ambient-flash'));
    signal.addEventListener('abort', () => cancelAnimationFrame(frame), {once: true});
    if (!await wait(1900)) return;
    document.body.classList.remove('ms-impact');
    scene.classList.add('ambient-dark');
    if (!await wait(3800)) return;
    const text = scene.querySelector('p');
    if (!await type(text, 'The Royal Archive Awaits.', 170) || !await wait(2000)) return;
    text.classList.add('ambient-text-out');
    if (!await wait(900)) return;
    text.textContent = '';
    if (!await wait(1000)) return;
    text.classList.remove('ambient-text-out');
    if (!await type(text, 'Spring 2024 Section 12 Kings Park Player 2', 7) || !await wait(120)) return;
    text.textContent = '';
    if (await wait(200)) location.reload();
  }

  root.addEventListener('vtd-module-toggle', () => { if (!enabled()) stop(); });
  root.VTDSequence = {prime, start, stop};
})(window);
