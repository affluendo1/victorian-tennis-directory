(() => {
  'use strict';
  const request = window.fetch.bind(window);
  const registryURL = new URL('data/associations.json',document.baseURI);
  const bundles = new Map();
  let registry, definition, active;
  const ready = () => registry ||= request(registryURL).then(async response => {
    if (!response.ok) throw Error('The association directory is unavailable.');
    const value = await response.json();
    if (value.schema_version !== 1 || !Array.isArray(value.associations)) throw Error('Invalid association directory.');
    definition = value;
    active ||= value.default_association;
    return value;
  }).catch(error => { registry = null; throw error; });
  const profile = async id => (await ready()).associations.find(row => row.id === (id || active));
  const currentProfile = () => definition?.associations.find(row => row.id === active);
  const published = async () => (await ready()).associations.filter(row => row.status === 'published');
  const currentId = () => active || null;
  const data = () => bundles.get(active)?.value || DATA;

  async function bundle(source) {
    if (source.status !== 'published') throw Error('This association has no published statistics.');
    if (!bundles.has(source.id)) {
      const entry = {};
      entry.promise = (source.bundled ? Promise.resolve(DATA) : json(source.catalog)).then(value => {
        if (!Array.isArray(value.catalog) || (!source.bundled &&
            (value.association !== source.id || !value.catalog.every(row => row.section_code && row.competition_code && row.data_path)))) {
          throw Error('Invalid statistics catalogue for '+source.name+'.');
        }
        entry.value = { ...value, globalSync:value.globalSync || {} };
        return entry.value;
      }).catch(error => { bundles.delete(source.id); throw error; });
      bundles.set(source.id,entry);
    }
    return bundles.get(source.id).promise;
  }

  async function select(id) {
    const source = await profile(id);
    if (!source || source.status !== 'published') return false;
    await bundle(source);
    if (active !== source.id) {
      active = source.id;
      window.dispatchEvent(new Event('vtd-association-change'));
    }
    return source;
  }

  function json(path) {
    return request(new URL(path,document.baseURI)).then(response => {
      if (!response.ok) throw Error('Association file unavailable.');
      return response.json();
    });
  }

  async function scopedFetch(input, options, id) {
    const match = typeof input === 'string' && /^data\/(archive|current)\/(.+)$/.exec(input);
    if (!match) return request(input,options);
    let source;
    try { source = await profile(id); } catch { /* Keep bundled files usable offline. */ }
    const base = source?.[match[1]+'_base'];
    const directory = base || (source && !source.bundled ? 'data/published/'+source.id+'/'+match[1]+'/' : null);
    const path = directory ? new URL(match[2],new URL(directory,document.baseURI)) : input;
    return request(path,options);
  }

  window.VTDData = Object.freeze({ready, profile, published, currentId, currentProfile, data, bundle, select, json, fetch:scopedFetch});
  window.fetch = scopedFetch;
})();
