const assert=require('node:assert/strict'),M=require('../web/models/fixture-records.js');
const data={meta:{competition_code:'UA',season_id:'UA39',section_code:'UA009'},standings:[{team:'A'},{team:'B'}],upcomingFixtures:[{round:1,date:'18 Oct 26',fixtures:[{fixtureId:'f1',home:'A',away:'B',startTime:'10:00',status:'Scheduled'}]},{round:2,date:'25 Oct 26',fixtures:[{fixtureId:'f2',home:'Bye',away:'A',status:'Bye'}]}],calendarBreaks:[{date:'01 Nov 26',label:'No Play'}]};
assert.equal(M.iso('18 Oct 26'),'2026-10-18');assert.equal(M.iso('31 Feb 26'),'');assert.equal(M.iso('2026-10-18'),'2026-10-18');
const weeks=M.calendar(data,'A');assert.deepEqual(weeks.map(w=>w.kind),['fixture','bye','break']);assert.equal(weeks[0].opponent,'B');assert.equal(weeks[0].isHome,true);
const ics=M.ics(data,'A',weeks,{now:new Date('2026-10-28T00:00:00Z')});assert.equal((ics.match(/BEGIN:VEVENT/g)||[]).length,1);assert(ics.includes('DTSTART:20261017T230000Z'));assert(ics.includes('LOCATION:A'));assert(ics.includes('DURATION:PT120M'));
assert(M.ics(data,'A',weeks,{durationMinutes:90}).includes('DURATION:PT90M'));assert(ics.includes('\r\n'));
const winter={...data,upcomingFixtures:[{round:1,date:'19 Jul 26',fixtures:[{fixtureId:'july',home:'A',away:'B',startTime:'10:00',status:'Scheduled'}]}]};assert(M.ics(winter,'A',M.calendar(winter,'A')).includes('DTSTART:20260719T000000Z'));
const venueEvent={...weeks[0],venue:'Court 4, 10 Park Road'};
assert(M.ics(data,'A',[venueEvent]).includes('LOCATION:Court 4\\, 10 Park Road'));
const unknown=weeks.map(w=>({...w,startTime:''}));assert(M.ics(data,'A',unknown).includes('DTSTART;VALUE=DATE:20261018'));assert(!M.ics(data,'A',unknown).includes('DURATION:'));assert.equal(M.time('1:30','AP'),'133000');assert.equal(M.time('7:00','TN'),'190000');assert.equal(M.time('12:30 am','UA'),'003000');assert.equal(M.time('25:30','UA'),'');
const past=[{id:'one',signature:'a'}],current=[{id:'one',signature:'b'},{id:'two',signature:'a'}];assert.deepEqual(M.changes(past,current).map(r=>r.corrected),[true,false]);assert.deepEqual(M.changes(null,current),[]);assert.notEqual(M.key({scope:'UA39|UA009',kind:'player',name:'Sam'}),M.key({scope:'UA38|UA009',kind:'player',name:'Sam'}));
const f={fixtureId:'one',home:'A',away:'B',status:'Completed',homeGames:10,awayGames:5,rubbers:[{type:'Doubles',home:'Sam / Pat',away:'Bob / Jo',score:'6-3',winner:'Sam / Pat'}]};data.results=[{round:1,fixtures:[f]}];assert.equal(M.observations(data,{kind:'player',name:'Sam'}).length,1);assert.equal(M.observations(data,{kind:'player',name:'Sa'}).length,0);assert.equal(M.overview(data).doubles,1);assert.equal(M.overview(data).games,15);
const P=require('../web/models/prediction.js');for(const targetGames of [6,8,10])for(const matchTiebreak of [true,false]){const d=P.matchDistribution(.6,{bestOf:3,targetGames,matchTiebreak});assert(Math.abs(d.reduce((n,x)=>n+x.probability,0)-1)<1e-10);assert(d.every(x=>Math.max(x.homeSets,x.awaySets)===2))}
console.log('Fixture records: calendar, DST, source gaps, identity, corrections and competition projections passed');

assert.equal(M.iso('2026-02-31'),'');assert.equal(M.iso('2026-02-29'),'');assert.equal(M.iso('2028-02-29'),'2028-02-29');assert.equal(M.iso('2026-13-01'),'');

const found = {fixtureId:'r4', home:'Kings Park', away:'Coatesville', homeRubbers:4, awayRubbers:2,
  homePoints:8, awayPoints:2, homeGames:33, awayGames:27, homeOnly:true, winner:'Kings Park',
  rubbers:[{home:'Home player', away:'Away player', score:'6–3 7–6 [TB W]', winnerSide:'home', winner:'Home player'}]};
const first = M.orient(found,'Coatesville');
assert.deepEqual([first.home,first.away,first.homeRubbers,first.awayRubbers],['Coatesville','Kings Park',2,4]);
assert.deepEqual([first.homePoints,first.awayPoints,first.homeGames,first.awayGames],[2,8,27,33]);
assert.equal(first.winner,'Kings Park');
assert.equal(first.homeOnly,undefined);
assert.equal(first.awayOnly,true);
assert.deepEqual(first.rubbers,[{home:'Away player', away:'Home player', score:'3–6 6–7 [TB L]', winnerSide:'away', winner:'Home player'}]);
assert.equal(M.orient(found,'Kings Park'),found);
assert.equal(M.orient({...found,status:'Forfeited By'},'Coatesville').status,'Forfeited To');
assert.deepEqual(M.orient(first,'Kings Park'),found);
/* BRTA Power Ratings 9.9g */
