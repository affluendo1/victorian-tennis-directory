'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { gzipSync } = require('node:zlib');
const routes = require('../web/models/site-routes');
const standings = require('../web/models/standings');
const fixtureRecords = require('../web/models/fixture-records');
const scores = require('../web/models/score-formats');
const registry = require('../data/associations.json');

async function testDataSources() {
  const urls = [];
  const second = {
    id:'example', name:'Example association', status:'published',
    catalog:'data/published/example/catalog.json', archive_base:'data/published/example/archive/'
  };
  const section = {section_code:'UA009',section_label:'Grade A',competition_code:'TU',data_path:'data/published/example/sections/UA009.json'};
  const packedPath = 'data/published/wdta/snapshot/sections/UA006.json';
  const packedWDTA = {
    id:'wdta', name:'WDTA', status:'published', grade_encoding:'gzip',
    catalog:'data/published/wdta/snapshot/catalog.json',
    archive_base:'data/published/wdta/snapshot/archive/',
    packed_json:['archive/pair-search.json']
  };
  const context = vm.createContext({
    document:{baseURI:'https://vtd.example/'}, URL, Event, Request, Response, DecompressionStream,
    DATA:{catalog:[{section_code:'UA009',section_label:'Sets 9'}]},
    window:{
      dispatchEvent(){},
      async fetch(input) {
        const url = String(input);
        urls.push(url);
        if (url.endsWith('associations.json')) return {ok:true,json:async()=>({
          ...registry, associations:[...registry.associations.filter(row=>row.id!=='wdta'),
            second,packedWDTA,{id:'example-staged',status:'staging'}]
        })};
        if (url === 'https://vtd.example/'+second.catalog) return {ok:true,json:async()=>({
          association:second.id, catalog:[section]
        })};
        if (url === 'https://vtd.example/'+packedPath+'.gz?v=1') {
          return new Response(gzipSync(JSON.stringify({meta:{section_code:'UA006'}})));
        }
        if (url === 'https://vtd.example/'+packedWDTA.archive_base+'pair-search.json.gz?v=2') {
          return new Response(gzipSync(JSON.stringify({pairs:[]})));
        }
        return {ok:true};
      }
    }
  });
  vm.runInContext(fs.readFileSync(require.resolve('../web/features/vtd-archive'),'utf8'),context);
  const data = context.window.VTDData;
  await data.ready();
  assert.equal(data.currentId(),null);
  assert(!(await data.published()).some(row => row.status !== 'published'));
  assert.equal(await data.select('custom'),false);
  const early = data.select('example');
  await data.select(registry.legacy_route_association);
  assert.equal(await early,false,'A slow association request cannot win after a newer choice');
  await data.select('example');
  assert.equal(data.data().catalog[0].section_label,'Grade A');
  await data.fetch('data/archive/player-search.json');
  assert.equal(urls.at(-1),'https://vtd.example/data/published/example/archive/player-search.json');
  await data.fetch('data/archive/player-search.json',{},registry.legacy_route_association);
  assert.equal(urls.at(-1),new URL('player-search.json',new URL(registry.associations[0].archive_base,'https://vtd.example/')).href);
  assert.equal(data.currentId(),'example','Global search must not switch the open association');
  await assert.rejects(data.fetch('data/archive/player-search.json',{},'example-staged'),/unavailable/);
  await assert.rejects(data.fetch('data/archive/../current/catalog.json'),/Invalid/);
  await data.select(registry.legacy_route_association);
  assert.equal(data.data().catalog[0].section_label,'Sets 9');
  const packed = await data.fetch(packedPath+'?v=1');
  assert.equal((await packed.json()).meta.section_code,'UA006');
  const pairs = await data.fetch('data/archive/pair-search.json?v=2',{},'wdta');
  assert.deepEqual(await pairs.json(),{pairs:[]});
  await data.fetch('data/archive/scorelines.json',{},'wdta');
  assert.equal(urls.at(-1),'https://vtd.example/'+packedWDTA.archive_base+'scorelines.json');
  assert.equal(data.currentId(),registry.legacy_route_association,'Cross-association grade reads stay scoped');
}

function testRoundAxisAndRoutes() {
  const meta = {competition_code:'UA',season_id:'UA39',section_code:'UA006',season_label:'Spring 2026',format:'rubbers'};
  assert.equal(fixtureRecords.scope({meta}), fixtureRecords.scope({meta:{...meta,association:'brta'}}));
  assert.notEqual(fixtureRecords.scope({meta}),fixtureRecords.scope({meta:{...meta,association:'wdta'}}));
  assert.equal(fixtureRecords.time('7:00','TN','wdta'),'070000');
  assert.equal(scores.outcomeCode({meta}),true);
  assert.equal(scores.outcomeCode({meta:{...meta,association:'wdta'}}),false);
  const path = routes.path({competition_code:'TU',section_label:'Grade A'},'ratings',{competitionRoutes:{TU:'tu'}});
  assert.equal(routes.parse(path,{TU:'tu'}).competition,'TU');
  assert.equal(standings.stage({meta:{association:'example'}},{round:16}),'regular');
  assert.equal(standings.stage({meta:{association:'example'}},{round:20,stage:'semi_final'}),'semi_final');

  const context = vm.createContext({window:{},esc:String});
  vm.runInContext(fs.readFileSync(require.resolve('../web/features/career-history'),'utf8'),context);
  const points = [{round:14,rating:1500},{round:16,rating:1520}];
  const plot = context.window.VTDCareerTimeline.chart(points,{
    position:point=>point.round, axisSlots:[14,15,16], seriesKey:()=>0, seriesLabel:()=> 'Player',
    tickLabel:round=>({14:'R14',15:'SF',16:'GF'})[round]
  });
  assert.match(plot,/>R14<.*>SF<.*>GF</);
  assert.equal((plot.match(/<circle /g)||[]).length,2,'An empty SF slot must not invent a rating');
}

testDataSources().then(() => {
  testRoundAxisAndRoutes();
  console.log('Association bundles, scoped archive requests, routes and finals labels passed.');
}).catch(error => { console.error(error); process.exitCode = 1; });
