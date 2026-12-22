import asyncio,sys,json
from playwright.async_api import async_playwright as P
F='/mnt/project-files/'
IMG='/tmp/soul.png'
from PIL import Image
Image.open(F+'uploads/hearth/6f346736-038b-47fe-bf77-b19d2a002428').convert('RGB').save(IMG)
bad=[]
def ok(n,c,x=''):
    print('OK ' if c else 'FEHLER',n,x)
    if not c: bad.append(n)
async def main():
  async with P() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    c=await b.new_context(viewport={'width':390,'height':760},device_scale_factor=2,has_touch=True,is_mobile=True,accept_downloads=True,ignore_https_errors=True)
    g=await c.new_page(); g.set_default_timeout(6000); g.on('pageerror',lambda e:(print('PAGEERR',e),bad.append('err')));g.on('console',lambda m:print('CON',m.text) if m.type=='error' else None)
    await g.goto('http://localhost:8123/index.html'); E=g.evaluate
    async def idle():
        await g.wait_for_timeout(250); await g.wait_for_function('busy===0',timeout=60000); await g.wait_for_timeout(120)
    pos=lambda i:E(f"(()=>{{const p=S2(lab(doc.objs[{i}])),r=cv.getBoundingClientRect();return [p[0]+r.left,p[1]+r.top]}})()")
    async def tapo(i): q=await pos(i); await g.touchscreen.tap(*q)
    shot=lambda n:g.screenshot(path=f'test/a_{n}.png')
    await shot('leer')
    await g.set_input_files('#empty [data-file=img]',IMG); await g.wait_for_function('doc.objs.length>0',timeout=60000); await idle()
    ok('BW 13 Formen, 1 Farbe',await E('doc.objs.length===13 && new Set(doc.objs.map(o=>o.thread)).size===1')); await shot('motiv')
    # einzelne Form
    await g.click('[data-tab=stich]'); await tapo(3); await g.wait_for_timeout(200)
    ok('Tippen waehlt eine Form',await E('sel.size===1 && sel.has(doc.objs[3].id)'))
    await g.click('[data-type=fill]'); await idle(); ok('Stichart nur dort',await E("doc.objs[3].st.type==='fill' && !doc.objs[2].st.type")); 
    await E("(()=>{const r=document.querySelector('[data-r=ang]');r.value=90;r.dispatchEvent(new Event('input',{bubbles:true}));r.dispatchEvent(new Event('change',{bubbles:true}))})()");await idle();ok('Winkel',await E('doc.objs[3].st.ang===90'));await shot('stich')
    # Reihenfolge ziehen
    await g.click('[data-tab=folge]');await E('A.none()');await idle();await E("$('sheet').scrollTop=60");await shot('folge')
    before=await E('doc.objs.map(o=>o.id)')
    hs=await g.query_selector_all('#list li:not(.blk) .h'); A0=await hs[0].bounding_box();A3=await hs[2].bounding_box()
    cdp=await c.new_cdp_session(g)
    async def tdrag(x0,y0,x1,y1,n=8):
        await cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x0,'y':y0}]})
        for i in range(1,n+1):
            await cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x0+(x1-x0)*i/n,'y':y0+(y1-y0)*i/n}]});await g.wait_for_timeout(16)
        await cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});await g.wait_for_timeout(150)
    await tdrag(A0['x']+20,A0['y']+20,A3['x']+20,A3['y']+40)
    af=await E('doc.objs.map(o=>o.id)'); ok('Liste ziehen',af[:3]==[before[1],before[2],before[0]],str(af[:4])); await idle()
    # Stiche folgen der Reihenfolge
    ok('Stiche in dieser Folge',await E('result.spans.map(s=>s[0]).join()===doc.objs.map((o,i)=>i).join() && result.own.every((v,i,a)=>!i||v>=a[i-1])'))
    # antippen
    await g.click('[data-a=order]');await g.wait_for_timeout(300);want=[]
    for i in (9,4,0,7): want.append(await E(f'doc.objs[{i}].id'));await tapo(i);await g.wait_for_timeout(60)
    await shot('antippen');await g.click('[data-a=ordok]');await idle()
    ok('Der Reihe nach antippen',(await E('doc.objs.map(o=>o.id)'))[:4]==want)
    await g.click('#undo');await idle();ok('Rueckgaengig',await E('doc.objs.map(o=>o.id)')==af);await g.click('#redo');await idle();ok('Wiederholen',(await E('doc.objs.map(o=>o.id)'))[:4]==want)
    for k in ('lesen','kurz','lr','innen','farbe'):
        await g.click(f'[data-sort={k}]');await idle();ok('Sort '+k,await E('doc.objs.length===13'))
        if k=='lesen': await shot('lesen')
    # verschieben einer Form
    await tapo(5);b0=await E('K.boxOf(selObjs()[0])');q=await pos(5);await tdrag(q[0],q[1],q[0]+30,q[1]+10);await idle();b1=await E('K.boxOf(selObjs()[0])');ok('Form verschieben',b1[0]-b0[0]>3 and await E('sel.size===1'),str([round(b1[i]-b0[i],1) for i in(0,1)]))
    # pinch
    s0=await E('view.s');await cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':150,'y':150,'id':0},{'x':220,'y':150,'id':1}]})
    for i in range(6): await cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':150-i*8,'y':150,'id':0},{'x':220+i*8,'y':150,'id':1}]})
    await cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});ok('Zoomen',await E('view.s')>s0*1.5);await g.click('#fit')
    # Messer durch groesste Form
    await E("A.none()");await g.click('[data-tab=werk]');await shot('werk');n=await E('doc.objs.length');await g.click('[data-tool=messer]');await g.wait_for_timeout(300)
    bb=await E("(()=>{const o=[...doc.objs].sort((a,b)=>K.areaOf(b.rings)-K.areaOf(a.rings))[0],b=K.boxOf(o),r=cv.getBoundingClientRect(),m=(b[0]+b[2])/2,p=S2([m,b[1]-3]),q=S2([m,b[3]+3]);return [p[0]+r.left,p[1]+r.top,q[0]+r.left,q[1]+r.top]})()")
    await tdrag(*bb);await idle();n2=await E('doc.objs.length');ok('Messer',n2>n,f'{n}->{n2}');await shot('messer');await g.click('[data-a=cancel]')
    await g.wait_for_timeout(200);await g.click('[data-a=union]');await idle();ok('Verbinden',await E('doc.objs.length')<n2)
    await E('A.none()');await g.click('[data-edge=rand]');await idle();ok('Rand',await E("selObjs().every(o=>o.k==='line'&&o.closed)&&sel.size>0"));await g.click('#undo');await idle()
    await E('A.none()');await g.click('[data-edge=patch]');await idle();await shot('patch');await g.click('#undo');await idle()
    await E('sel=new Set([doc.objs[0].id]);selected()');await g.click('[data-edge=appli]');await idle();ok('Applikation 3 Teile, 2 Stopps',await E("result.colorChanges===2 && doc.objs.filter(o=>o.stop).length===2"));await g.click('#undo');await idle()
    # Linie zeichnen
    await g.click('[data-tool=linie]');await g.wait_for_timeout(300);await E('A.none()');await g.touchscreen.tap(100,200);await g.touchscreen.tap(200,260);await g.touchscreen.tap(280,190);await g.click('[data-a=drawok]');await idle();ok('Linie',await E("selObjs()[0].k==='line'&&selObjs()[0].pts.length===3"));await E('A.del()');await idle()
    # Startpunkt
    await tapo(1);await g.click('[data-a=start]');await g.wait_for_timeout(250);q=await E("(()=>{const o=selObjs()[0],b=K.boxOf(o),p=S2([b[2],b[3]]),r=cv.getBoundingClientRect();return [p[0]+r.left,p[1]+r.top]})()");await g.touchscreen.tap(*q);await idle()
    ok('Startpunkt',await E("(()=>{const o=selObjs()[0],s=K.segsOf(o)[0][0];const z=K.stitchObj(Object.assign({},o,{start:undefined}),null)[0][0];return !!o.start&&K.dist(s,o.start)<=K.dist(z,o.start)})()"))
    # alle Sticharten rechnen
    for t in ('satin','contour','cross','run','bean','osatin','fill','auto'):
        await E("A.all()");await g.click(f'[data-type={t}]');await idle();r=await E("({n:result.count,b:result.box,x:Math.max(...result.stitches.map((q,i,a)=>i&&q[2]==='s'&&a[i-1][2]==='s'?Math.hypot(q[0]-a[i-1][0],q[1]-a[i-1][1]):0))/10,nan:result.stitches.some(q=>isNaN(q[0]))})");ok('Stichart '+t,r['n']>200 and r['x']<=12.1 and not r['nan'],f"{r['n']} St, max {r['x']:.1f} mm");await g.screenshot(path=f'test/t_{t}.png',clip={'x':0,'y':56,'width':390,'height':330})
    # Text
    await E('A.new()');await idle();await g.click('#e2');await idle();await g.fill('[data-t=text]','Paula\nläuft');await g.wait_for_timeout(500);await idle()
    ok('Text je Buchstabe',await E('doc.objs.length')>=10,str(await E('doc.objs.length')))
    await E('document.activeElement.blur()')
    for f in ('Pacifico','Graduate'):
        await g.select_option('[data-s="g.font"]',f);await g.wait_for_timeout(300);await idle();print(f,await E('doc.objs.length'))
    await E("(()=>{const r=document.querySelector('[data-r=\"g.arc\"]');r.value=120;r.dispatchEvent(new Event('change',{bubbles:true}))})()");await g.wait_for_timeout(300);await idle();await shot('text')
    # Projekt wieder da nach Neuladen
    await g.wait_for_timeout(900);n=await E('doc.objs.length');await g.reload();await g.wait_for_timeout(800);await idle();ok('Neuladen behaelt alles',await E('doc.objs.length')==n)
    # Foto
    await g.click('[data-tab=motiv]');await E('A.new()');await idle();await g.set_input_files('#empty [data-file=img]','/home/user/stick/test/Delfin_Referenz.jpg');await g.wait_for_function('doc.objs.length>0',timeout=60000);await idle();await shot('delfin');ok('Farbbild',await E('new Set(doc.objs.map(o=>o.thread)).size>4'),str(await E('doc.objs.length')))
    await g.click('[data-tab=folge]');await E('A.none()');await idle();await shot('folge2')
    bl=await g.query_selector_all('#list li.blk');h0=await (await bl[-1].query_selector('.h')).bounding_box();t0=await E('doc.objs[doc.objs.length-1].thread');
    if h0['y']<700:
        z=await bl[1].bounding_box();await tdrag(h0['x']+20,h0['y']+20,h0['x']+20,z['y']+4);await idle();ok('Farbblock ziehen',await E('doc.objs[doc.objs.length-1].thread')!=t0)
    await g.click('[data-tab=motiv]');await E('A.all()');await g.click('[data-mode=photo]');await g.wait_for_function("doc.objs[0].k==='photo'");await idle();await shot('foto');ok('Foto',await E('result.count')>2000,str(await E('result.count')))
    # PES/DST auf, umsortieren, speichern
    for f in ('/mnt/project-files/magical_soul/v3_schreibschrift','/mnt/project-files/delfin'):
      import glob
      for x in sorted(glob.glob(f+'/*.pes'))[:1]+sorted(glob.glob(f+'/*.dst'))[:1]:
        await E('A.new()');await idle();await g.set_input_files('#empty [data-file=emb]',x);await g.wait_for_function('doc.objs.length>0');await idle();print(x.split('/')[-1],await E('[doc.objs.length,result.count,result.trims,result.colorChanges,result.widthMM]'))
    await shot('import');await g.click('[data-tab=play]');await g.click('[data-a=play]');await g.wait_for_timeout(500);await shot('play');ok('Abspielen',await E('sim.n>0 && sim.n<result.stitches.length'))
    await g.click('#exp')
    for k in ('pes','dst'):
        async with g.expect_download() as d: await g.click(f'[data-dl={k}]')
        await (await d.value).save_as(f'test/dl.{k}')
    await shot('datei')
    await g.set_viewport_size({'width':1280,'height':800});await g.wait_for_timeout(400);await E('fit()');await g.wait_for_timeout(300);await shot('desktop')
    await b.close();print('FEHLER:',bad)
asyncio.run(main())
