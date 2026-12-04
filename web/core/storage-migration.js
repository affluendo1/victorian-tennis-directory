// Old installations used a shared prefix and wrapped WDTA section choices a second time.
(function (root) {
  'use strict';
  function migrate(storage) {
    const marker = 'vtd-storage-schema-v1';
    if (storage.getItem(marker) === '1') return;
    const scoped = new Set(['section', 'default-competition', 'default-section', 'history-selection', 'sync-toast-seen', 'association-following-v1']);
    const keys = Array.from({length: storage.length}, (_, i) => storage.key(i));
    for (const key of keys) {
      const nested = /^vtd:([a-z][a-z0-9]*):brta-(.+)$/.exec(key);
      const flat = /^brta-(.+)$/.exec(key);
      if (!nested && !flat) continue;
      const name = nested ? nested[2] : flat[1];
      const next = nested || scoped.has(name) ? 'vtd:' + (nested?.[1] || 'brta') + ':' + name : 'vtd-' + name;
      if (storage.getItem(next) === null) storage.setItem(next, storage.getItem(key));
      storage.removeItem(key);
    }
    const presetsKey = 'vtd-skill-presets-v1';
    const saved = storage.getItem(presetsKey);
    if (saved) try {
      const presets = JSON.parse(saved);
      for (const preset of Object.values(presets)) {
        if (typeof preset?.competition === 'string' && /^[A-Z]{2}$/.test(preset.competition)) {
          preset.competition = 'vtd:brta:' + preset.competition;
        }
      }
      storage.setItem(presetsKey, JSON.stringify(presets));
    } catch {}
    storage.setItem(marker, '1');
  }
  if (typeof module !== 'undefined') module.exports = migrate;
  try {
    if (root.localStorage) migrate(root.localStorage);
    if (root.sessionStorage) migrate(root.sessionStorage);
  } catch {
    // A blocked browser store must not prevent the site shell from opening.
  }
})(globalThis);
