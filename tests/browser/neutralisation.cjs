'use strict';

const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const base = process.env.VTD_TEST_BASE || 'http://127.0.0.1:8822/';
const reference = 'Definitely%20nothing%20here/extras/9013/index.html';
const key = 'vtd-module-enabled-v1';
const browserPath = process.env.VTD_TEST_BROWSER_PATH;

(async () => {
  const browser = await chromium.launch(browserPath ? {executablePath: browserPath, args: ['--no-sandbox']} : {});
  try {
    for (const viewport of [{width:1280,height:768},{width:390,height:844}]) {
      const context = await browser.newContext({viewport, reducedMotion:'reduce'});
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(base);
      await page.locator('.vtd-association-card[data-vtd-association]').last().waitFor();
      assert.deepEqual(await page.locator('.vtd-association-card[data-vtd-association] strong').allTextContents(),
        ['BRTA','ERTA','WDTA']);

      await page.locator('[data-vtd-association=erta]').click();
      await page.waitForURL(/#erta\/about/);
      assert.match(await page.locator('#vtdAssociationAbout').innerText(), /will appear here/);
      await page.goto(base + '#brta/current/sunday-am/sets-6/results/');
      await page.waitForFunction(() => D?.meta?.section_code === 'UA009' && D.meta.association === 'brta');
      const brta = await page.evaluate(() => ({rounds:D.results.length, players:D.singles.length}));

      const grade = await page.evaluate(async () => {
        const source = await VTDData.profile('wdta');
        const published = await VTDData.json(source.catalog);
        const row = published.catalog.find(item => item.competition_code === 'UA');
        return '#wdta/' + VTDSiteRoutes.path(row, 'results');
      });
      await page.goto(base + grade);
      await page.waitForFunction(() => D?.meta?.association === 'wdta');
      const wdta = await page.evaluate(() => ({rounds:D.results.length,players:D.singles.length}));
      await page.goto(base + '#custom');
      await page.waitForFunction(() => document.body.dataset.vtdRoute === 'custom');
      await page.goto(base + reference);
      await page.waitForURL(base);

      // A restored unlock can open More Settings only while the site preference is on.
      await page.evaluate(() => localStorage.setItem('vtd-ambient-access','1'));
      await page.locator('#settingsBtn').evaluate(button => button.click());
      await page.locator('[data-more-settings]').waitFor({state:'hidden'});
      await page.evaluate(key => {
        localStorage.setItem(key, '1');
        window.dispatchEvent(new Event('vtd-module-toggle'));
      },key);
      await page.locator('[data-more-settings]').click();
      await page.locator('#moreSettingsOverlay #randomLayoutToggle').waitFor();
      await page.locator('[data-ms=return]').click();
      await page.locator('#moreSettingsReturnScene').waitFor();
      await page.locator('#moreSettingsReturnScene .wg-launch').waitFor();
      const other = await context.newPage();
      await other.goto(base);
      await other.evaluate(key => localStorage.removeItem(key), key);
      await page.locator('#moreSettingsReturnScene').waitFor({state:'detached'});
      await page.locator('#moreSettingsOverlay').waitFor({state:'hidden'});

      await other.evaluate(() => {
        localStorage.setItem('vtd-random-layout','on');
        localStorage.setItem('vtd-module-enabled-v1','1');
      });
      await page.waitForFunction(() => document.querySelectorAll('.random-layout-item').length > 0);
      await other.evaluate(key => localStorage.removeItem(key), key);
      await page.waitForFunction(() => !document.querySelector('.random-layout-item'));
      assert.equal(await page.evaluate(() => localStorage.getItem('vtd-random-layout')), 'on');

      await other.evaluate(key => localStorage.setItem(key,'1'), key);
      await page.goto(base + reference);
      await page.getByRole('heading',{name:'Reference Collection'}).waitFor();
      await other.evaluate(key => localStorage.removeItem(key), key);
      await page.waitForURL(base);
      await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
      await context.setOffline(true);
      await page.reload();
      await page.locator('.vtd-association-card[data-vtd-association]').last().waitFor();
      assert.equal(await page.evaluate(() => VTDExtras.enabled()), false);
      assert.deepEqual(errors, []);
      console.log(viewport.width + 'px', {brta, wdta}, 'passed Extras, cross-tab reset and offline navigation');
      await context.close();
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
