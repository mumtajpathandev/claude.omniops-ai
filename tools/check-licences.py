"""Playwright checks for pages14 (Licences, Renew or replace). Usage: python3 tools/check-licences.py"""
import sys, re
from playwright.sync_api import sync_playwright
URL = 'file:///home/claude/claude.omniops-ai/apps/prototype/index.html'
errs = []; fails = []
def ck(c, m):
    if not c: fails.append(m)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for w, theme in ((1280, 'light'), (390, 'dark')):
        pg = b.new_page(viewport={'width': w, 'height': 900}); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(URL); pg.wait_for_timeout(300)
        pg.evaluate(f"applyTheme('{theme}')")
        # all screens load
        ids = pg.evaluate("Object.keys(pages)")
        ck(len(ids) >= 38 and 'licences' in ids and 'renewreplace' in ids, 'screens ' + str(len(ids)))
        for i in ids:
            pg.evaluate(f"go('{i}')"); pg.wait_for_timeout(30)
            ck(pg.inner_text('#h1').strip() != '', 'no h1 ' + i)
            if w == 390 and i in ('licences', 'renewreplace', 'commit'):
                ck(pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), 'h-scroll ' + i)
        if w != 1280: continue
        pg.evaluate("go('licences')")
        h = pg.inner_text('#h1'); print(h); ck(re.search(r'\d+ licences? expires?|No licences', h), 'headline')
        ck(pg.locator('tr[data-act=lic14-open]').count() >= 10, 'rows')
        # drawer + actions
        pg.locator('tr[data-act=lic14-open]').first.press('Enter'); pg.wait_for_selector('.drawer')
        ck(pg.locator('.drawer a[rel="noopener noreferrer"][target=_blank]').count() == 1, 'renewal link')
        ck(pg.locator('.drawer a[href^="https://"]').count() == 1, 'https link')
        pg.get_by_role('button', name='Mark renewed').click(); pg.wait_for_selector('.dlg')
        pg.fill('#lf-c', '150000'); pg.get_by_role('button', name='Mark renewed').last.click(); pg.wait_for_timeout(100)
        ck('Renewed' in pg.inner_text('body') or 'renewed' in pg.inner_text('.drawer'), 'renewed history')
        pg.get_by_role('button', name='Mark as not renewing').click(); pg.fill('#lf-w', 'Replaced'); pg.get_by_role('button', name='Mark as not renewing').last.click(); pg.wait_for_timeout(100)
        ck('not renewing' in pg.inner_text('.drawer').lower(), 'not renewing')
        pg.get_by_role('button', name='Add to cost program').click(); pg.wait_for_timeout(100)
        n0 = pg.evaluate("D.initiatives.length")
        if pg.locator('.dlg').count():
            pg.fill('#lf-a', '1000'); pg.get_by_role('button', name='Add to cost program').last.click(); pg.wait_for_timeout(100)
        ck(pg.evaluate("D.initiatives.length") == n0 + 1 and pg.evaluate("D.initiatives.at(-1).kind") == 'other', 'initiative')
        pg.keyboard.press('Escape')
        # owner assign on unowned licence
        pg.evaluate("A['lic14-open']({dataset:{id:'LIC-008'}})"); pg.get_by_role('button', name='Assign owner').click(); pg.get_by_role('button', name='Assign owner').last.click(); pg.wait_for_timeout(100)
        ck(pg.evaluate("lic14Lic('LIC-008').ownerId")!=None, 'owner')
        pg.keyboard.press('Escape')
        # insecure link disabled, omni opens request
        pg.evaluate("A['lic14-open']({dataset:{id:'LIC-011'}})")
        ck(pg.locator('.drawer a[target=_blank]').count() == 0 and pg.locator('.drawer [aria-disabled=true]').count() >= 1, 'http link blocked')
        pg.keyboard.press('Escape')
        pg.evaluate("A['lic14-open']({dataset:{id:'LIC-014'}})"); pg.get_by_role('button', name='Open renewal request').click(); pg.wait_for_selector('.dlg')
        pg.fill('#lf-d', 'Renew with 120 users'); pg.get_by_role('button', name='Submit request').click(); pg.wait_for_timeout(100)
        ck(pg.evaluate("D.serviceRequests.at(-1).kind") == 'renewal', 'renewal request')
        pg.keyboard.press('Escape')
        # queue integration
        pg.evaluate("go('commit')"); ck('CRC-L' in pg.inner_text('body'), 'recs in commit queue')
        pg.locator('tr[data-id^=CRC-L]').first.press('Enter'); pg.wait_for_selector('.drawer'); ck('Estimate' in pg.inner_text('.drawer'), 'rec drawer'); pg.keyboard.press('Escape')
        # renew or replace
        for t in ('Renew a licence', 'Switch cloud provider', 'Buy vs build AI', 'Replace a tool'):
            pg.evaluate("go('renewreplace')"); pg.get_by_role('button', name=t).click(); pg.wait_for_timeout(50)
            ck(pg.locator('table[aria-label="Options side by side"]').count() == 1, 'compare ' + t)
            ck('OmniOps offers' in pg.inner_text('body'), 'disclosure ' + t)
            ck(pg.locator('table[aria-label="Options side by side"] th').filter(has_text='Build with OmniOps').count() >= 1 or 'with OmniOps' in pg.inner_text('table[aria-label="Options side by side"]'), 'omni column ' + t)
        pg.get_by_role('button', name='Buy vs build AI').click()
        pg.fill('#lic14-f-cur', '90000'); ck(pg.input_value('#lic14-f-cur') == '90000', 'edit keeps focus')
        pg.get_by_role('button', name='Request a proof of concept').click(); pg.wait_for_selector('.dlg')
        pg.get_by_role('button', name='Submit request').click(); ck(pg.locator('#le-m').inner_text() != '', 'validation')
        pg.fill('#lf-m', 'Summaries'); pg.check('#lf-ack'); pg.get_by_role('button', name='Submit request').click(); pg.wait_for_timeout(100)
        r = pg.evaluate("D.serviceRequests.at(-1)"); ck(r['kind'] == 'poc' and r['decisionType'] == 'ai' and r['status'] == 'new' and r['indicative']['low'] > 0, 'poc request')
        pg.get_by_role('button', name='Ask OmniOps to build it').click(); pg.wait_for_selector('.dlg')
        pg.fill('#lf-m', 'Summaries'); pg.check('#lf-ack'); pg.get_by_role('button', name='Submit request').click(); pg.wait_for_timeout(100)
        r = pg.evaluate("D.serviceRequests.at(-1)"); ck(r['kind'] == 'build' and len(r['phases']) == 3 and r['decisionType'] == 'ai', 'build request')
        pg.get_by_role('button', name='Save this decision').click(); pg.get_by_role('button', name='Save decision').click(); pg.wait_for_timeout(100)
        ck(pg.evaluate("D.decisions.length") == 1, 'decision saved')
        ck('SRQ-' in pg.inner_text('body'), 'requester sees status')
        with pg.expect_download() as d: pg.get_by_role('button', name='Export CSV').first.click()
        pg.close()
    b.close()
print('page errors:', errs); print('FAILS:', fails)
sys.exit(1 if errs or fails else 0)
