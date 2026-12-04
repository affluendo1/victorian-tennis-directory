const assert=require('node:assert/strict'),R=require('../web/models/refinement.js'),M=require('../Definitely nothing here/web/optional/parameters.js'),O=require('../Definitely nothing here/web/optional/orthography.js');
assert.equal(R.blend(2200,1800),2000);assert.equal(R.blend(2201,1800),2001);assert.equal(R.blend(2200,null),null);
const data={sections:[{sectionCode:'UA001',seasonKey:'UA:1',isCurrent:true},{sectionCode:'UA001',seasonKey:'UA:0',isCurrent:false}],entries:[[0,'Alice / Bob','A',1600,2,1,15,10,3,80,true,20,1580],[1,'Alice / Chris','A',1700,3,0,18,2,3,70,true,0,1700]]},rows=R.decodeIndex(data);
assert.equal(rows[0].matches,3);assert.equal(rows[0].pairEffect,20);assert.equal(R.scoped(rows,{scope:'all',sectionCodes:['UA001']}).length,1);assert.equal(R.scoped(rows,{scope:'all',sectionCodes:['UA001'],seasonKey:'UA:0'})[0].player,'Alice / Chris');assert.equal(R.scoped(rows,{scope:'history'}).length,2);assert.equal(R.search(rows,'Bob Alice').length,1);
for(const scope of ['all','history','section'])assert.equal(O.pairScope(scope),scope);
assert.equal(R.needsSection(rows[0],'UA001','UA:0'),true); // Same code, archived -> current.
assert.equal(R.needsSection(rows[1],'UA001',null),true); // Same code, current -> archived.
assert.equal(R.needsSection(rows[0],'UA001',null),false);
assert.equal(R.needsSection(rows[1],'UA001','UA:0'),false);
assert.equal(R.needsSection(rows[0],'UA002',null),true);
for(const [name,layout]of Object.entries(R.layouts)){assert(layout.w>0&&layout.h>0);assert(layout.footer>layout.header);assert(layout.columns>0)}assert.equal(R.layouts.landscape.columns,2);assert.equal(R.layouts.story.h/R.layouts.story.w,16/9);
const encoded=M.translate('Settings are available');assert.equal(M.toEnglish(encoded),'Settings are available');const name='Jayden Bone',coded=M.register(name,true);assert.equal(M.toEnglish(coded,true),name);assert.notEqual(M.toEnglish(coded,false),name);assert.equal(M.toEnglish(M.translate('123')), '123');assert.equal(M.toEnglish('Unknown unencoded text'),'Unknown unencoded text');
console.log('8.2.2: blended scores, complete pair scope, roster-name search, ratio layouts and reversible loaded translations passed');
