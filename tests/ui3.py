import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width':390,'height':844}, accept_downloads=True)
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.goto('file:///home/user/stick/index.html')
        async def wait():
            await pg.wait_for_function("/^(Fertig|Fehler|Es bleiben)/.test(document.getElementById('msg').textContent)", timeout=90000)
            print(' ', await pg.text_content('#msg'), '|', await pg.text_content('#stats'), '|', await pg.text_content('#warn'))
        await pg.select_option('#hoop','130x180')
        await pg.set_input_files('#file', sys.argv[1]); await wait()
        await pg.fill('#eSize','90'); await pg.press('#eSize','Tab'); await wait()
        await pg.fill('#eY','-25'); await pg.press('#eY','Tab'); await pg.wait_for_timeout(300)
        await pg.click('#addTxt'); await wait()
        await pg.fill('#tText','Paula'); await pg.press('#tText','Tab'); await wait()
        await pg.select_option('#tFont','7'); await wait()
        await pg.fill('#tArc','-60'); await pg.dispatch_event('#tArc','change'); await wait()
        await pg.fill('#eY','50'); await pg.press('#eY','Tab'); await pg.wait_for_timeout(300)
        # Farbe von Text -> Satin + Winkel
        sels = pg.locator('#colorList select')
        print('  colorsel count', await sels.count())
        # Bild wählen, Rand
        await pg.click('#els .chip >> nth=0'); await pg.wait_for_timeout(200)
        await pg.click('text=Rand, Patch, Applikation')
        await pg.select_option('#fBorder','3'); await wait()
        await pg.select_option('#fPatch','29'); await wait()
        # zweite Farbe auf Kontur
        await pg.locator('#colorList li >> nth=1').locator('select >> nth=1').select_option('bean'); await wait()
        # drag test
        box = await pg.locator('#cv').bounding_box()
        await pg.mouse.move(box['x']+box['width']/2, box['y']+box['height']*0.35); await pg.mouse.down(); await pg.mouse.move(box['x']+box['width']/2+30, box['y']+box['height']*0.35, steps=5); await pg.mouse.up()
        await pg.wait_for_timeout(500)
        print('  after drag x', await pg.evaluate("window.__S().els.map(e=>[e.x,e.y])"))
        await pg.locator('.stage').screenshot(path='test/e_stage.png')
        await pg.screenshot(path='test/e_full.png', full_page=True)
        async with pg.expect_download() as dl:
            await pg.click('#dl')
        d = await dl.value; await d.save_as('test/e_'+d.suggested_filename); print('  download', d.suggested_filename)
        await pg.click('text=Projekte'); await pg.click('#pSave'); print(' ', await pg.text_content('#pMsg'))
        await pg.reload(); await wait(); print('  reload els', await pg.evaluate("window.__S().els.length"))
        print('errors', errs)
        await b.close()
asyncio.run(main())
