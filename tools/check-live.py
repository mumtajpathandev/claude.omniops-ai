#!/usr/bin/env python3
"""End-to-end check of the signed-in web app (apps/web) against the real API.

Starts apps/api on a temporary SQLite database, seeds the test accounts, signs in through the real login form with Playwright
(the chromium that is already installed), visits every wired screen at 1280 and 390 px in light and dark, performs a write and checks it
survives a reload, checks that a viewer is refused by the SERVER, checks tenant and platform realm separation, sign-out, the unreachable
banner and the file:// notice. Passwords are read at run time from the test-accounts document the API writes for the temporary database (same format as docs/test-accounts.md) and are never printed.

Usage: python3 tools/check-live.py            (build first: node apps/web/build.mjs; this script builds it if dist is missing)
"""
import os, re, subprocess, sys, tempfile, time, socket, secrets, urllib.request, json, pathlib, shutil
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
RESULTS = []
SECRETS = []  # never printed; used to scrub any output


def scrub(s):
    for x in SECRETS:
        s = s.replace(x, '***')
    return s


def check(name, ok, detail=''):
    RESULTS.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + ((' :: ' + scrub(str(detail))) if (detail and not ok) else ''), flush=True)


def free_port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p


def read_accounts(path):
    """The test-accounts document (same format as docs/test-accounts.md): table rows `email` | `password` | ..."""
    out = {}
    for line in pathlib.Path(path).read_text().splitlines():
        if '|' not in line or '@' not in line:
            continue
        cells = [c.strip() for c in line.strip().strip('|').split('|')]
        if len(cells) < 2 or not re.fullmatch(r'`[\w.+-]+@[\w.-]+`', cells[0]):
            continue
        email, pw = cells[0].strip('`'), cells[1].strip('`')
        out[email] = pw; SECRETS.append(pw)
    return out


def start_api(port, dbfile, accounts_file):
    env = dict(os.environ, PORT=str(port), OMNIOPS_DB=dbfile, OMNIOPS_TEST_ACCOUNTS_FILE=accounts_file, OMNIOPS_SESSION_SECRET=secrets.token_hex(24))
    env.pop('OMNIOPS_DEV_LOGIN', None)
    env.setdefault('OMNIOPS_SEED_TEST_ACCOUNTS', 'true')
    p = subprocess.Popen(['node', '--disable-warning=ExperimentalWarning', 'apps/api/src/main.ts'], cwd=ROOT, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    for _ in range(120):
        try:
            urllib.request.urlopen(f'http://127.0.0.1:{port}/v1/health', timeout=1); return p
        except Exception:
            if p.poll() is not None:
                raise SystemExit('API exited early:\n' + scrub(p.stdout.read()))
            time.sleep(0.25)
    p.kill(); raise SystemExit('API did not start')


def login(page, base, email, pw, staff=False):
    page.goto(base + '/#/', wait_until='domcontentloaded')
    page.wait_for_selector('#lg-email')
    if staff:
        page.click('text=OmniOps staff'); page.wait_for_selector('#lg-email')
    page.fill('#lg-email', email); page.fill('#lg-pw', pw)
    page.click('#lg-go')


def no_hscroll(page):
    return page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1')


def main():
    if not (ROOT / 'apps/web/dist/index.html').exists() or '--build' in sys.argv:
        subprocess.check_call(['node', 'apps/web/build.mjs'], cwd=ROOT)
    tmp = tempfile.mkdtemp(prefix='omniops-live-')
    port = free_port(); base = f'http://127.0.0.1:{port}'
    accounts_file = os.path.join(tmp, 'test-accounts.md')  # the API writes its seeded credentials here; docs/test-accounts.md is left alone
    api = start_api(port, os.path.join(tmp, 'live.sqlite'), accounts_file)
    try:
        for _ in range(100):  # seeding runs at startup, just after the health route answers
            if os.path.exists(accounts_file): break
            time.sleep(0.2)
        acct = read_accounts(accounts_file)
        check('test accounts file read (no passwords printed)', len(acct) >= 4, f'{len(acct)} accounts')
        A = lambda local, dom='acme.example': acct.get(f'{local}@{dom}', '')
        P = lambda role: acct.get(f'{role}@omniops.example', '')
        with sync_playwright() as pw:
            br = pw.chromium.launch()
            def new(width=1280, height=900, scheme='light'):
                ctx = br.new_context(viewport={'width': width, 'height': height}, color_scheme=scheme)
                pg = ctx.new_page(); errs = []
                pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
                pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
                pg.errs = errs
                return ctx, pg

            # ---- sign-in screen
            ctx, pg = new()
            pg.goto(base + '/', wait_until='domcontentloaded'); pg.wait_for_selector('#lg-email')
            check('sign-in is shown when signed out', pg.inner_text('h1') == 'Sign in to your organisation')
            check('sign-in fields are labelled', pg.get_by_label('Email address').count() == 1 and pg.get_by_label('Password').count() == 1)
            check('staff realm is a quiet link, not the default', pg.locator('text=OmniOps staff').count() == 1)
            pg.fill('#lg-email', 'aisha@acme.example'); pg.fill('#lg-pw', 'not-the-password'); pg.click('#lg-go')
            pg.wait_for_selector('#login-err:not(:empty)')
            check('wrong password: plain error in an alert region', 'not right' in pg.inner_text('#login-err') and pg.get_attribute('#login-err', 'role') == 'alert', pg.inner_text('#login-err'))
            check('no secrets in web storage', pg.evaluate('localStorage.length === 0 && sessionStorage.length === 0'))
            for _ in range(7):
                pg.fill('#lg-email', 'omar@acme.example'); pg.fill('#lg-pw', 'x' * 12); pg.click('#lg-go')
                pg.wait_for_selector('#lg-go:not([aria-disabled])'); pg.wait_for_selector('#login-err:not(:empty)')
            check('throttle message comes from the server', re.search(r'(?i)too many|try again in', pg.inner_text('#login-err')) is not None, pg.inner_text('#login-err'))
            check('sign-in page has no script errors or CSP violations', not pg.errs, pg.errs)
            ctx.close()

            # ---- file://
            ctx, pg = new()
            pg.goto((ROOT / 'apps/web/dist/index.html').as_uri(), wait_until='domcontentloaded'); pg.wait_for_timeout(500)
            check('file:// shows the "open from the server" notice, no fake data', '/prototype/' in pg.inner_text('body') and 'opened as a file' in pg.inner_text('body') and pg.locator('.stat').count() == 0)
            ctx.close()

            # ---- lead (L4/L5): every wired screen, two widths, two themes
            screens = ['scorecard', 'trends', 'programs', 'tiers', 'ownership', 'commit', 'costrecs', 'people', 'teams', 'account']
            for width in (1280, 390):
                for scheme in ('light', 'dark'):
                    ctx, pg = new(width, 900, scheme)
                    login(pg, base, 'lena@acme.example', A('lena'))
                    pg.wait_for_selector('#nav .nlink', state='attached')
                    if width == 1280 and scheme == 'light':
                        chip = pg.inner_text('#top')
                        check('top bar names the tenant and says SAMPLE DATA or LIVE', ('SAMPLE DATA' in chip or 'LIVE' in chip) and 'Acme' in chip, chip)
                        check('no demo user switcher in live mode', pg.locator('text=Switch demo user').count() == 0)
                    bad = []
                    for s in screens:
                        pg.goto(f'{base}/#/{s}'); pg.wait_for_selector('#h1'); pg.wait_for_selector('.loading', state='detached', timeout=8000)
                        h = pg.inner_text('#h1')
                        if 'could not be loaded' in h or not no_hscroll(pg): bad.append((s, h[:50], no_hscroll(pg)))
                    check(f'all wired screens load, no horizontal scroll ({width}px, {scheme})', not bad and not pg.errs, (bad, pg.errs))
                    if width == 1280 and scheme == 'light':
                        for s in ('inventory', 'approvals', 'licences'):
                            pg.goto(f'{base}/#/{s}'); pg.wait_for_selector('#h1')
                            check(f'unwired screen "{s}" says coming soon and shows no figures', 'Coming soon (not connected yet)' in pg.inner_text('#main-in') and pg.locator('.stat').count() == 0)
                        check('tenant session has no Operator console navigation', pg.locator('#nav >> text=Tenants').count() == 0)
                    ctx.close()

            # ---- write persists after reload (delegate an initiative), then viewer refusal
            ctx, pg = new()
            login(pg, base, 'hugo@acme.example', A('hugo'))
            pg.goto(base + '/#/programs'); pg.wait_for_selector('text=Cost program', timeout=8000); pg.wait_for_selector('.loading', state='detached')
            title = 'Live check ' + secrets.token_hex(3)
            pg.click('text=New initiative'); pg.wait_for_selector('#fd-title')
            pg.fill('#fd-title', title); pg.fill('#fd-target', '1200')
            pg.click('.dlg >> text=Create initiative'); pg.wait_for_selector(f'tr:has-text("{title}")', timeout=8000)
            check('new initiative appears after the write (refreshed from the API)', True)
            pg.click(f'tr:has-text("{title}") >> text=Hand out'); pg.wait_for_selector('#fd-owner')
            opts = pg.eval_on_selector_all('#fd-owner option', 'o => o.map(x => x.value).filter(Boolean)')
            pg.select_option('#fd-owner', opts[0]); pg.fill('#fd-due', '2027-06-30'); pg.click('.dlg footer >> text=Hand out')
            pg.wait_for_selector(f'tr:has-text("{title}") >> text=Handed out', timeout=8000)
            pg.reload(); pg.wait_for_selector(f'tr:has-text("{title}") >> text=Handed out', timeout=8000)
            check('delegated initiative persists after a full reload', True)
            check('writes produced no script errors', not pg.errs, pg.errs)
            ctx.close()

            ctx, pg = new()
            login(pg, base, 'aisha@acme.example', A('aisha'))
            pg.goto(base + '/#/programs'); pg.wait_for_selector('text=Cost program'); pg.wait_for_selector('.loading', state='detached')
            b = pg.locator('button:has-text("New initiative")').first
            check('viewer: New initiative is disabled and says why', b.get_attribute('aria-disabled') == 'true' and 'level L4' in (pg.inner_text('.why') if pg.locator('.why').count() else ''))
            pg.evaluate("document.querySelector('[data-act=init-new]').removeAttribute('aria-disabled')")  # bypass the client guard on purpose
            b.click(); pg.wait_for_selector('#fd-title'); pg.fill('#fd-title', 'Should be refused'); pg.fill('#fd-target', '10'); pg.click('.dlg >> text=Create initiative')
            pg.wait_for_selector('#fd-err:not(:empty)', timeout=8000)
            msg = pg.inner_text('#fd-err')
            check('viewer: the SERVER refusal is shown in words', len(msg) > 10 and 'not understood' not in msg, msg)
            ctx.close()

            # ---- realm separation
            ctx, pg = new()
            login(pg, base, 'platform-admin@omniops.example', P('platform-admin'))
            pg.wait_for_selector('#login-err:not(:empty)', timeout=8000)
            check('platform credentials do not work on the organisation form', pg.inner_text('#login-err') != '')
            pg.click('text=OmniOps staff'); pg.fill('#lg-email', 'platform-admin@omniops.example'); pg.fill('#lg-pw', P('platform-admin')); pg.click('#lg-go')
            pg.wait_for_selector('#nav >> text=Tenants', timeout=8000); pg.wait_for_selector('.loading', state='detached')
            check('platform session lands on the Operator console tenants list', 'organisation' in pg.inner_text('#h1').lower())
            check('platform session sees no tenant navigation', pg.locator('#nav >> text=Executive scorecard').count() == 0 and pg.locator('#nav >> text=Cost program').count() == 0)
            pg.goto(base + '/#/scorecard'); pg.wait_for_selector('#h1')
            check('a tenant screen is not reachable from a platform session', 'organisation' in pg.inner_text('#h1').lower() or 'Tenants' in pg.inner_text('#h1'))
            code = pg.evaluate("fetch('/v1/scorecard',{credentials:'same-origin'}).then(r=>r.status)")
            check('server refuses tenant routes to a platform session (403)', code == 403, code)
            check('console pages have no script errors', not pg.errs, pg.errs)
            # sign out
            pg.click('.who'); pg.click('text=Sign out'); pg.wait_for_selector('#lg-email')
            check('sign out returns to sign-in', pg.inner_text('h1') == 'Sign in to your organisation')
            code = pg.evaluate("fetch('/v1/me',{credentials:'same-origin'}).then(r=>r.status)")
            check('session is dead on the server after sign out (401)', code == 401, code)
            pg.go_back(); pg.wait_for_timeout(400)
            check('back button after sign-out does not show app data', pg.locator('#lg-email').count() == 1)
            ctx.close()
            ctx, pg = new()
            login(pg, base, 'lena@acme.example', A('lena'), staff=True)
            pg.wait_for_selector('#login-err:not(:empty)', timeout=8000); check('organisation credentials do not work on the staff form', pg.inner_text('#login-err') != '')
            ctx.close()

            # ---- unreachable banner
            ctx, pg = new()
            login(pg, base, 'lena@acme.example', A('lena')); pg.wait_for_selector('#nav .nlink', state='attached')
            pg.goto(base + '/#/teams'); pg.wait_for_selector('#h1'); pg.wait_for_selector('.loading', state='detached')
            pg.route('**/v1/**', lambda r: r.abort())
            pg.goto(base + '/#/people'); pg.wait_for_selector('.banner', timeout=8000)
            check('network failure shows a "cannot be reached" banner with Try again', 'cannot be reached' in pg.inner_text('.banner') and pg.locator('.banner >> text=Try again').count() == 1)
            pg.unroute('**/v1/**'); pg.click('.banner >> text=Try again'); pg.wait_for_selector('text=People directory', timeout=8000)
            pg.wait_for_selector('.banner', state='detached', timeout=8000)
            check('banner clears and data loads after Try again', True)
            ctx.close()
            br.close()
    finally:
        api.terminate()
        try: api.wait(timeout=5)
        except Exception: api.kill()
        shutil.rmtree(tmp, ignore_errors=True)
    failed = [n for n, ok in RESULTS if not ok]
    print(f'\n{len(RESULTS) - len(failed)} of {len(RESULTS)} checks passed')
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
