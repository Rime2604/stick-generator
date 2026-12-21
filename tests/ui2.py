import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width':390,'height':1400}, accept_downloads=True)
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.goto('file:///home/user/stick/index.html')
        async def wait():
            await pg.wait_for_function("/^(Fertig|Fehler|Es bleiben)/.test(document.getElementById('msg').textContent)", timeout=90000)
            print(' ', await pg.text_content('#msg'), '|', await pg.text_content('#stats'), '|', await pg.text_content('#warn'))
        # Bild
        await pg.set_input_files('#file', sys.argv[1]); await pg.wait_for_timeout(600)
        await pg.click('#go'); await wait()
        await pg.screenshot(path='test/u_img.png')
        # Rand + Patch + Drehen
        await pg.click('details.more summary')
        await pg.select_option('#border','3'); await pg.wait_for_timeout(1500)
        await pg.select_option('#rotate','90'); await pg.wait_for_timeout(1500)
        print('  Rand+Dreh', await pg.text_content('#stats'))
        async with pg.expect_download() as dl:
            await pg.click('#dl')
        d = await dl.value; await d.save_as('test/dl_'+d.suggested_filename); print('  download', d.suggested_filename)
        # Text
        await pg.select_option('#rotate','0'); await pg.select_option('#border','0')
        await pg.click('#mTxt'); await pg.fill('#txt','Paula\nmein Hund'); await pg.select_option('#font','Pacifico|400'); await pg.fill('#size','100')
        await pg.click('#go'); await wait()
        await pg.evaluate("document.getElementById('vBoth').click()")
        el = await pg.query_selector('.stage'); await el.screenshot(path='test/u_txt.png')
        # Animation
        await pg.click('#play'); await pg.wait_for_timeout(1500); await pg.click('#play')
        print('  prog', await pg.input_value('#prog'))
        print('errors', errs)
        await b.close()
asyncio.run(main())
