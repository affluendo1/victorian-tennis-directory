(() => {
  'use strict';
  const request = window.fetch.bind(window);
  const registryURL = new URL('data/associations.json',document.baseURI);
  const bundles = new Map();
  let registry, definition, active, selection = 0;
  const ready = () => registry ||= request(registryURL).then(async response => {
    if (!response.ok) throw Error('The association directory is unavailable.');
    const value = await response.json();
    if (value.schema_version !== 1 || !Array.isArray(value.associations)) throw Error('Invalid association directory.');
    definition = value;
    return value;
  }).catch(error => { registry = null; throw error; });
  const profile = async id => (await ready()).associations.find(row => row.id === (id || active));
  const currentProfile = (id = active) => definition?.associations.find(row => row.id === id);
  const compareAssociations = (a,b) => (a.abbreviation || a.id.toUpperCase())
    .localeCompare(b.abbreviation || b.id.toUpperCase(),'en-AU');
  const published = async () => (await ready()).associations.filter(row => row.status === 'published')
    .sort(compareAssociations);
  const currentId = () => active || null;
  const empty = Object.freeze({catalog: [], globalSync: {}});
  const data = () => bundles.get(active)?.value || empty;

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

  async function select(id, isCurrent = () => true) {
    const token = ++selection;
    const source = await profile(id);
    if (!source || source.status !== 'published') return false;
    await bundle(source);
    if (token !== selection || !isCurrent()) return false;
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

  function readPackedAsset(input, options, source = currentProfile('wdta')) {
    if (source?.grade_encoding !== 'gzip' && !source?.packed_json?.length) return null;
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url, document.baseURI);
    const snapshot = new URL('./', new URL(source.catalog, document.baseURI));
    if (url.origin !== snapshot.origin || !url.pathname.startsWith(snapshot.pathname) || !url.pathname.endsWith('.json')) return null;
    const relative = url.pathname.slice(snapshot.pathname.length);
    const packedGrade = source.grade_encoding === 'gzip' && relative.startsWith('sections/');
    if (!packedGrade && !source.packed_json?.includes(relative)) return null;
    url.pathname += '.gz';
    return request(input instanceof Request ? new Request(url, input) : url, options).then(async response => {
      if (!response.ok) return response;
      const bytes = new Uint8Array(await response.arrayBuffer());
      const body = bytes[0] === 0x1f && bytes[1] === 0x8b
        ? new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'))
        : bytes;
      return new Response(body, {
        status: response.status,
        headers: { 'content-type': 'application/json' },
      });
    });
  }

  async function scopedFetch(input, options, id) {
    const match = typeof input === 'string' && /^data\/(archive|current)\/(.+)$/.exec(input);
    // Explicit association paths and requests outside the data namespace pass through.
    // Reject traversals before URL resolution can leave the association directory.
    if (match && /(?:^|\/)(?:\.|%2e){1,2}(?:\/|$)/i.test(match[2].split(/[?#]/)[0]))
      throw Error('Invalid association data path.');
    if (!match) {
      const explicit = typeof input === 'string' && /^data\/site\/sections\/([\w.-]+)(.*)$/.exec(input);
      if (explicit) {
        const source = await profile(id);
        if (source?.section_base) input = new URL(explicit[1]+explicit[2],new URL(source.section_base,document.baseURI));
      }
      return readPackedAsset(input, options, currentProfile('brta')) ||
        readPackedAsset(input, options, currentProfile('wdta')) || request(input, options);
    }
    let source;
    try { source = await profile(id); }
    catch (error) { if (id) throw error; }
    if (id && source?.status !== 'published') throw Error('Association statistics unavailable.');
    const filename = match[2].split(/[?#]/,1)[0];
    if (source?.career_index_base && match[1] === 'archive' && ['player-search.json','player-links.json'].includes(filename)) {
      const base = new URL(source.career_index_base,document.baseURI);
      return readPackedAsset(new URL(filename,base),options,{catalog:new URL('catalog.json',base).href,packed_json:[filename]});
    }
    const base = source?.[match[1]+'_base'];
    const directory = base || (source && !source.bundled ? 'data/published/'+source.id+'/'+match[1]+'/' : null);
    const path = directory ? new URL(match[2],new URL(directory,document.baseURI)) : input;
    return readPackedAsset(path, options, source) || request(path, options);
  }

  window.VTDData = Object.freeze({ready, profile, published, compareAssociations, currentId, currentProfile, data, bundle, select, json, fetch:scopedFetch});
  window.fetch = scopedFetch;
})();
