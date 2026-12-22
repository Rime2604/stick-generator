import sys,json,pyembroidery as pe
from PIL import Image,ImageDraw
# view.py name px/mm [x0 y0 x1 y1]: Vorlage (Umriss) neben Stichen aus der PES
n=sys.argv[1];S=float(sys.argv[2]);p=pe.read(n+'.pes');J=json.load(open(n+'.json'))
q=pe.read(n+'.dst')
a=[tuple(s[:2]) for s in p.stitches if s[2]&255==0];b=[tuple(s[:2]) for s in q.stitches if s[2]&255==0]
print('PES',len(a),'DST',len(b),'gleich',a==b, 'laengster Stich mm',max([((x[0]-y[0])**2+(x[1]-y[1])**2)**.5/10 for x,y,s in zip(a,a[1:],[0]*len(a))][:1] or [0]))
bx=[float(v) for v in sys.argv[3:7]] or [v/10 for v in p.bounds()];W=int((bx[2]-bx[0]+4)*S);H=int((bx[3]-bx[1]+4)*S)
P=lambda x,y:((x-bx[0]+2)*S,(y-bx[1]+2)*S)
A=Image.new('RGB',(W,H),'#eee');d=ImageDraw.Draw(A)
for r in J['rings']:
  for i,g in enumerate(r): d.polygon([P(*c) for c in g],fill='#222' if i==0 else '#eee')
B=Image.new('RGB',(W,H),'#eee');d=ImageDraw.Draw(B)
for blk,th in p.get_as_colorblocks():
  l=None;c=tuple(int(th.hex_color()[i:i+2],16) for i in(1,3,5));k=0
  for x,y,f in blk:
    if f&255==0:
      Q=P(x/10,y/10)
      if l:
        k+=1;z=tuple(min(255,int(v*.8+(35 if k%2 else 60))) for v in c)
        d.line([l,Q],fill=z,width=max(1,round(S*.3)))
      l=Q
    else:l=None
if W>H: C=Image.new('RGB',(W,2*H));C.paste(A,(0,0));C.paste(B,(0,H))
else: C=Image.new('RGB',(2*W,H));C.paste(A,(0,0));C.paste(B,(W,0))
C.save('v_'+n+'.png');print(C.size)
