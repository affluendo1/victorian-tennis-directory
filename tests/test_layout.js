const assert=require('node:assert/strict'),L=require('../web/models/layout-model'),M=require('../web/models/custom-section-model'),H=require('../web/models/rating-history');
const d={meta:{section_label:'<My Section>',competition_label:'Sunday',format:'sets'},format:'sets',singles:[{player:'A',rating:1600,matches:4,wins:4,losses:0,gf:24,ga:5},{player:'B',rating:1400,matches:4,wins:0,losses:4,gf:5,ga:24}],doubles:[],doublesIndividuals:[],results:[{round:1,date:'18 Oct 26',fixtures:[{home:'Red',away:'Blue',date:'18 Oct 26',rubbers:[{type:'Singles',home:'A',away:'B',winner:'A',score:'6-4 4-6 [10-8]'}]}]}],ratingHistory:{rounds:[{round:1}],tables:{1:[{player:'A',rating:1600,matches:1},{player:'B',rating:1400,matches:1}]}},standings:[],upcomingFixtures:[]};
let o=L.observations(d)[0];assert.equal(o.hg,10);assert.equal(o.ag,10);assert.equal(o.hs,2);assert.equal(o.as,1);assert.deepEqual(o.matchTiebreaks,[{h:10,a:8,mt:true}]);
const full=structuredClone(d);full.results[0].fixtures[0].rubbers[0].score='10-8';assert.equal(L.observations(full)[0].hg,10);assert.equal(L.observations(full)[0].matchTiebreaks.length,0);
const before=JSON.stringify(d),r=L.recalculate(d,'RM3b',M);assert.equal(JSON.stringify(d),before);assert.equal(r.meta.ratingModel,'V3B');assert.deepEqual(r.results,d.results);assert.equal(r.singles[0].matches,4);assert.notEqual(r.singles[0].rating,d.singles[0].rating);assert.equal(r.ratingHistory.tables[1].length,2);
assert.equal(L.recalculate(d,'RM3',M),d);assert.equal(L.percentage({gamesFor:30,gamesAgainst:20}),150);assert.equal(L.percentage({officialPercentage:201.2,gamesFor:30,gamesAgainst:20}),201.2);
const band=L.bands(Array.from({length:60},(_,i)=>({rating:1000+i*15})));assert.equal(band.bounds.length,8);assert.equal(new Set(Array.from({length:60},(_,i)=>band.classFor(1000+i*15))).size>=5,true);assert(band.cuts.every((x,i,a)=>i===0||x<a[i-1]));assert.equal(L.bands([{rating:1500},{rating:1500}]).classFor(1500),'b4');
const out=L.report(d,H);assert(out.includes('&lt;My Section&gt;'));for(const title of ['Singles','Doubles players','Doubles pairs','Overall','Standings','Full fixture list','All results','Ratings after Round'])assert(out.includes(title),title);assert(!out.includes('undefined'));
const archived=L.report({...d,meta:{...d.meta,is_archive:true}},H);
assert(archived.includes('All results'));
assert(!archived.includes('<th>Position change</th>'));
assert(!archived.includes('<th>Power change</th>'));
assert(!archived.includes('<summary>Ratings after Round'));
console.log('Layout: score parsing, match tiebreak evidence, model rollback, unchanged scores/stats, eight bands, official percentage and complete export passed.');

// undated playoff scorecards must use only the selected snapshot's known dates.
const undated=structuredClone(d);undated.results[0].date='';undated.results[0].fixtures[0].date='';
assert.equal(L.observations(undated)[0].date,null);
assert(L.recalculate(undated,'RM3b',M).singles.every(r=>Number.isFinite(r.rating)));
const invalid=structuredClone(d);invalid.results[0].fixtures[0].date='31 Feb 26';assert.equal(L.observations(invalid)[0].date,null);
const excluded=structuredClone(d);excluded.results[0].fixtures[0].rubbers[0].valid_for_rating=false;assert.equal(L.observations(excluded).length,0);
const dated=structuredClone(d);dated.results[0].fixtures[0].date='2026-10-18';assert.equal(L.observations(dated)[0].date,'2026-10-18');
console.log('Undated playoffs, invalid dates, ISO dates and excluded scorecards passed.');
