import asyncio,io,base64,json
from PIL import Image,ImageOps
from playwright.async_api import async_playwright as P
S=Image.open('/tmp/soul.png').convert('L').resize((900,762))
ImageOps.invert(S).save('/tmp/inv.png')
t=Image.new('RGBA',S.size,(0,0,0,0));t.putalpha(ImageOps.invert(S));t.save('/tmp/tr.png')
w=Image.new('RGBA',S.size,(255,255,255,0));w.putalpha(ImageOps.invert(S));w.save('/tmp/trw.png')
import random
n=S.resize((640,542)).point(lambda v:60+v*0.6);n=Image.merge('RGB',(n,n.point(lambda v:v*.97),n.point(lambda v:v*.88)));q=n.load()
for y in range(n.height):
  for x in range(n.width):
    k=random.randint(-9,9)+x//22-14;q[x,y]=tuple(max(0,min(255,v+k)) for v in q[x,y])
n.save('/tmp/abfoto.jpg',quality=70)
async def main():
  async with P() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    c=await b.new_context(viewport={'width':390,'height':760},device_scale_factor=2,has_touch=True,is_mobile=True,ignore_https_errors=True)
    g=await c.new_page();g.set_default_timeout(20000);g.on('pageerror',lambda e:print('PAGEERR',e))
    url='http://localhost:8123/index.html';await g.goto(url)
    async def idle(): await g.wait_for_timeout(300);await g.wait_for_function('busy===0')
    ims=[]
    async def shot(): ims.append(Image.open(io.BytesIO(await g.screenshot())).convert('RGB').resize((390,760)))
    for f in('inv.png','tr.png','trw.png','abfoto.jpg'):
        await g.evaluate('A.new()');await idle();await g.set_input_files('#empty [data-file=img]','/tmp/'+f);await g.wait_for_function('doc.objs.length>0');await idle()
        print(f,await g.evaluate("[doc.objs.length,Object.values(doc.groups)[0].found,[...new Set(doc.objs.map(o=>PN[o.thread]))]]"))
        await g.evaluate('A.none()')
        if f in('inv.png','abfoto.jpg'):await shot()
    await g.evaluate('A.new()');await g.click('#e2');await idle();await g.select_option('[data-s="g.font"]','Pacifico');await g.wait_for_timeout(300);await g.fill('[data-t=text]','Schön hier');await g.wait_for_timeout(700);await idle();await g.evaluate("$('look').click();A.none()");await shot();await g.evaluate("$('look').click()");await g.wait_for_timeout(200);await shot();print('Pacifico',await g.evaluate('doc.objs.length'))
    # Umzug alter Projekte
    c2=await b.new_context(ignore_https_errors=True);await c2.add_init_script("if(!localStorage.x){localStorage.x=1;localStorage.setItem('sticken-aktuell',JSON.stringify({name:'Alt',hoop:'100x100',els:[{kind:'txt',x:0,y:10,size:60,rot:0,txt:{text:'Hallo',font:1}},{kind:'img',x:0,y:-20,size:40,data:'data:image/png;base64,%s'}]}));localStorage.setItem('sticken-projekte',JSON.stringify({Test:{t:1,s:{name:'Test',hoop:'100x100',els:[{kind:'txt',size:50,txt:{text:'A',font:0}}]}}}))}"%base64.b64encode(open('/tmp/tr.png','rb').read()).decode())
    g=await c2.new_page();g.on('pageerror',lambda e:print('PAGEERR',e));await g.goto(url);await g.wait_for_timeout(4000);print('alt',await g.evaluate('[doc.name,doc.objs.length,projects.map(p=>p.name),result&&result.count,boxSel(doc.objs).map(Math.round)]'))
    # Laufzeit mit gebremster CPU (Handy)
    c3=await c.new_cdp_session(ims and (g:=await c.new_page()));await g.goto(url);await g.evaluate('A.new()');await c3.send('Emulation.setCPUThrottlingRate',{'rate':4});import time;t0=time.time();await g.set_input_files('#empty [data-file=img]','test/Delfin_Referenz.jpg');await g.wait_for_function('doc.objs.length>0',timeout=60000);t1=time.time();await g.wait_for_function('busy===0',timeout=60000);print('4x gebremst: Formen',round(t1-t0,1),'s, Stiche',round(time.time()-t1,1),'s')
    m=Image.new('RGB',(390*len(ims),760));[m.paste(i,(390*k,0)) for k,i in enumerate(ims)];m.save('test/m2.png');await b.close()
asyncio.run(main())
