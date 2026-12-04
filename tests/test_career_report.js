const assert = require('node:assert/strict');
const Career = require('../web/features/career-history');
const Report = require('../web/models/career-report');

const entry = {association:'brta', player: 'Player <One>', team: 'Blue', competitionCode: 'UA', competitionLabel: 'Sunday AM',
  seasonKey: 'UA:25', seasonLabel: 'Spring 2025', sectionCode: 'UA20', sectionLabel: 'Sets 20'};
const moved = {...entry, seasonKey: 'UA:26', seasonLabel: 'Spring 2026', sectionCode: 'UA6', sectionLabel: 'Sets 6'};
const green = {...entry, sectionCode: 'UA-GREEN', sectionLabel: 'Sets 1 Green Ball'};
const rubbers = {...entry, sectionCode: 'UA-R1', sectionLabel: 'Rubbers 1'};
const scale = Career.skillScale;
const record = (row, won, date) => ({entry: row, kind: 'singles', won, date, gf: won ? 6 : 3, ga: won ? 3 : 6});
const history = Career.skillHistory([
  ...Array.from({length:5}, () => record(entry,true,'20 Nov 25')),
  ...Array.from({length:5}, (_,i) => record(moved,i<3,'22 Nov 26')),
  record(green,true,'22 Nov 25'),
],scale);
assert.equal(history.length,3);
assert(history.find(point=>point.row.sectionCode==='UA6').rating > history.find(point=>point.row.sectionCode==='UA20').rating, 'A stronger section can outweigh a lower raw win rate');
assert.notEqual(history.find(point=>point.row.sectionCode==='UA-GREEN').comparison,history.find(point=>point.row.sectionCode==='UA20').comparison,'Green Ball has a separate comparison scale');
assert.equal(scale(green).pool, scale(rubbers).pool, 'Even different formats share their competition series');
assert.notEqual(scale({...entry,competitionCode:'AA'}).pool, scale(entry).pool, 'Different competitions stay separate');
assert(scale(rubbers).baseline > scale({...entry,sectionLabel:'Sets 1'}).baseline);
assert.equal(Career.skillHistory([record(entry,true,'20 Nov 25')],scale,'doubles').length,0);
assert.equal(Career.matchTime('05/09/2021'),Date.UTC(2021,8,5));

const ratedRow = (player, rating) => ({player,team:'Blue',rating,se:60,matches:4});
const finalRow = ratedRow(entry.player, 1560);
const data = {meta:{competition_code:'UA'},format:'sets',singles:[finalRow],doubles:[],doublesIndividuals:[],
  standings:[{team:'Blue',points:20,wins:3,losses:1,draws:0}],knockout:{champion:'Blue',qualifiers:[{team:'Blue'}]},
  ratingHistory:{rounds:[{round:1,date:'15 Nov 25'},{round:2,date:'20 Nov 25'}],
    tables:{1:[ratedRow(entry.player,1500),ratedRow('Opp A',1580)],2:[finalRow]}},
  results:[{round:2,date:'20 Nov 25',fixtures:[{
    fixtureId:'tie-1',stage:'semi_final',home:'Red',away:'Blue',status:'Completed',homeRubbers:1,awayRubbers:2,
    rubbers:[
      {type:'Singles',position:'No. 1',home:'Opp A',away:entry.player,winner:entry.player,score:'3-6',status:'Completed'},
      {type:'Singles',position:'No. 2',home:'Opp B',away:entry.player,winner:'Opp B',score:'3-1 ret.',status:'Retired',valid_for_rating:false},
      {type:'Doubles',position:'No. 1',home:'Opp A / Opp B',away:'Partner / '+entry.player,
        winner:'Partner / '+entry.player,score:'2-6',status:'Completed',awayEmergencies:[false,true]},
      {type:'Singles',position:'No. 3',home:entry.player,away:'Different player',winner:entry.player,score:'6-0',status:'Completed'},
      {type:'Doubles',position:'No. 2',home:'Opp A / Opp B',away:entry.player+' / No Player',
        winner:'Opp A / Opp B',score:'6-0 W/O',status:'Forfeit',valid_for_rating:false}
    ]
  }]}]};
const section = Report.extract(data,entry,data,'RM3');
assert.equal(section.matches.length,4,'Identical names on another team do not add matches');
assert.equal(section.ties.length,1);
assert.equal(section.team.position,1);
assert(section.champion);
const win = section.matches.find(match => match.type==='Singles' && match.won);
assert.equal(win.score,'6-3');
assert.equal(win.sourceScore,'3-6');
assert.equal(win.preOwn,1500);
assert.equal(win.preOpponent,1580);
assert.equal(win.beforeRound,1);
assert(section.matches.some(match => match.status==='Retired' && !match.rated));
assert(section.matches.some(match => match.status==='Forfeit' && !match.rated));
assert(section.matches.some(match => match.partner==='Partner' && match.emergency));
assert.equal(section.ratings.find(series => series.label==='Singles').rounds.length,2);

const undated = structuredClone(data);
const finals = undated.results[0];
finals.date = '';
undated.calendarEvents = [{label:'Semi Final',date:'22 Nov 25'}];
finals.fixtures[0].stage = 'semi_final';
const withFinals = Report.extract(undated,entry,data,'RM3');
assert.equal(withFinals.ties[0].date,'22 Nov 25');
assert.equal(withFinals.ties[0].dateSource,'Published schedule');
assert.equal(withFinals.ties[0].winner,'Blue');
assert.equal(withFinals.ties[0].winnerSource,'From team scores');
assert.equal(withFinals.matches[0].dateSource,'Published schedule');
const tiedFinals = structuredClone(undated);
tiedFinals.results[0].fixtures[0].awayRubbers = 1;
assert.equal(Report.extract(tiedFinals,entry,data,'RM3').ties[0].winner,'Draw');
const person = {name: entry.player, names:[entry.player], teams:['Blue'], linked:true};
const report = Report.compile(person,[section,{...section},{entry:moved,unavailable:true}],scale,'RM3');
assert.equal(report.seasons.length,2);
assert.equal(report.records[0][1].recorded,4);
assert.equal(report.records[0][1].rated,2);
assert.equal(report.missing,1);
assert.equal(report.seasons[0].highlights.find(item => item.upset).upset.opponent,'Opp A');
assert.equal(report.history.overall[0].count,1,'The career export rates the regular result while retaining the emergency match in the record');
const html = Report.html({...report,name:'Test </script><script>alert(1)</script>'});
assert(html.includes('Power history') && html.includes('Team fixtures played') && html.includes('Published section record could not be loaded'));
assert(!html.includes('<script>alert(1)</script>'));
assert(!html.split('<script type=')[0].includes('UA/open'),'Internal pool identifiers stay out of the document');
assert(html.includes('Provisional · 1 rated match'));
const json = /<script type="application\/json" id="vtd-career-data">(.*?)<\/script>/.exec(html)[1];
assert.equal(JSON.parse(json).records[0][1].recorded,4);
console.log('Career skill, records, Power history, season highlights and standalone HTML export passed');

assert.equal(Career.seasonSlot('Spring 2025',Date.UTC(2025,7,20)), Career.seasonSlot('Spring 25',Date.UTC(2025,10,15)));
const weakest = {...entry,sectionLabel:'Sets 90 Green Ball'};
assert(Career.skillHistory([record(weakest,false,'20 Nov 25')])[0].rating>0,'Skill is positive even at the bottom of the scale');

const regular = record({...entry,sectionLabel:'Sets 17'},true,'1 Nov 25');
const emergency = {...record({...entry,sectionCode:'UA001',sectionLabel:'Sets 1'},false,'8 Nov 25'),emergency:true,gf:1,ga:6};
const withEmergency = Career.skillHistory([emergency,regular])[0];
assert.equal(withEmergency.rating,Career.skillHistory([regular])[0].rating);
assert.deepEqual(withEmergency.emergencySections,['Sets 1']);
assert.equal(withEmergency.emergencyOnly,false);
assert.equal(withEmergency.row.sectionCode,regular.entry.sectionCode);
const provisional = Career.skillHistory([emergency])[0];
assert.equal(provisional.emergencyOnly,true);
assert.equal(provisional.count,1);

const Music = require('../web/models/music');
assert.equal(Music.scope('AA/open','singles','brta'), Music.scope('AP/men','singles','brta'));
assert.equal(Music.scope('AA/open','doubles','brta'), Music.scope('UA/open','doubles','brta'));
assert.notEqual(Music.scope('UA/green','singles','brta'), Music.scope('UA/open','singles','brta'));
assert.equal(Music.scope('WA/open','doubles','brta'), Music.scope('HA/open','doubles','brta'));
assert.equal(Music.offset('AP/men','singles','wdta'), 0);
const wdtaRow = (sectionLabel, competitionCode = 'UA') => ({...entry, association:'wdta', competitionCode, sectionLabel});
const wdtaBaseline = (label, code) => Career.skillScale(wdtaRow(label, code))?.baseline;
const sundayGrades = ["Sunday President's Cup A", 'S/D Open Rubbers A 1', 'S/D Open Rubbers A 6',
  'S/D Open Rubbers A Reserve 1', 'S/D Open Rubbers B Special 1', 'S/D Open Rubbers B 1',
  'Open Triples C Special 1', 'Open Triples C 1', 'Open Triples D Special 1', 'Open Triples D 1', 'Open Triples Green Ball 1'];
assert(sundayGrades.every((grade, i) => !i || wdtaBaseline(sundayGrades[i-1]) > wdtaBaseline(grade)));
assert(wdtaBaseline('Open Singles/Doubles A 16','AP') > wdtaBaseline('Open Singles/Doubles A Reserve 1','AP'));
assert.equal(wdtaBaseline('Mid Week Ladies Sect 2A','HA'),wdtaBaseline('Mid Week Ladies Sect 2B','HA'));
assert.notEqual(Music.pool(wdtaRow('Girls S/D Rubbers Section 1','AA')),Music.pool(wdtaRow('Girls Triples Section 1','AA')));
assert.equal(Career.skillScale(wdtaRow('Possum Play RingTail')),null);
const wdtaScores = sundayGrades.slice(1,6).map(grade =>
  Career.skillHistory([record(wdtaRow(grade),true,'20 Nov 26')])[0].rating
);
assert(wdtaScores.every((score, i) => !i || wdtaScores[i-1] > score),'Equal match performance preserves the WDTA grade order');
assert.equal(Music.wdtaBaseline(wdtaRow('S/D Open Rubbers A Reserve 1'),'singles'),1945.72);
assert.equal(Music.wdtaBaseline(wdtaRow('S/D Open Rubbers A Reserve 1'),'doubles'),1984.42);
const rawMatches = Array.from({length:4}, () => ({...record(entry,true,'20 Nov 25'),team:entry.team}));
const source = {singles:[{...finalRow,rating:1050}]};
const withStrength = Career.careerMatches(rawMatches,source,entry,'singles');
const withFallback = Career.careerMatches(rawMatches,{singles:[{...source.singles[0],matches:5}]},entry,'singles');
const rawRating = Career.skillHistory(rawMatches)[0].rating;
assert(Career.skillHistory(withStrength)[0].rating < rawRating, 'The published fit can outweigh strong raw game share');
assert.equal(Career.skillHistory(withFallback)[0].rating,rawRating,'A fit with a different match count falls back to game share');
const wdtaEntry = wdtaRow('S/D Open Rubbers A Reserve 1');
const wdtaWithStrength = Career.careerMatches(rawMatches,source,wdtaEntry,'singles');
assert.deepEqual(wdtaWithStrength[0].sectionStrength,{rating:1050,matches:4});
assert.equal(Career.skillHistory(wdtaWithStrength,undefined,'singles')[0].rating,1496);
assert.equal(Music.sectionStrength(source,{...entry,team:'Red'},'singles'),null);
const Careers = require('../web/models/player-careers');
const index = {
  sections:[{seasonLabel:'Autumn 2025',sectionCode:'UA36-UA006'},{seasonLabel:'Spring 2026',sectionCode:'UA001'},
    {seasonLabel:'Spring 2027',sectionCode:'UA001'}],
  players:['Egor Barabanov'],
  entries:[[0,0,'Wattle'],[0,1,'Caulfield Rec','ad13377c3c'],[0,2,'Unrelated club']],
};
const updated = Careers.applyTransferLinks(index,{ids:{ad13377c3c:'earlier'},singletons:{earlier:[['Egor Barabanov','Wattle','Autumn 2025','UA36-UA006']]}});
assert.equal(updated.entries[0][3],updated.entries[1][3]);
assert.equal(updated.entries[2].length,3,'An unreviewed namesake stays separate');
assert.equal(updated.remapped.get('linked:ad13377c3c'),'linked:earlier');
