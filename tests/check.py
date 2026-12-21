import sys, pyembroidery as pe
from PIL import Image, ImageDraw
base=sys.argv[1]
for ext in ('pes','dst'):
    p=pe.read(base+'.'+ext)
    b=p.bounds()
    cmds={}
    for s in p.stitches: c=s[2]&pe.COMMAND_MASK; cmds[c]=cmds.get(c,0)+1
    print(ext, 'bounds mm', [round(v/10,1) for v in b], 'stitches',cmds.get(pe.STITCH),'jumps',cmds.get(pe.JUMP),'trims',cmds.get(pe.TRIM),'colchg',cmds.get(pe.COLOR_CHANGE), 'threads',[t.hex_color() for t in p.threadlist][:10])
p=pe.read(base+'.pes')
S=int(sys.argv[2]) if len(sys.argv)>2 else 6; b=p.bounds()
im=Image.new('RGB',(int((b[2]-b[0])/10*S)+20,int((b[3]-b[1])/10*S)+20),'white'); d=ImageDraw.Draw(im)
for blk,th in p.get_as_colorblocks():
    col=th.hex_color(); last=None
    for x,y,c in blk:
        c&=pe.COMMAND_MASK
        P=((x-b[0])/10*S+10,(y-b[1])/10*S+10)
        if c==pe.STITCH:
            if last: d.line([last,P],fill=col,width=max(2,int(S*0.35)))
            last=P
        else: last=None
im.save(base+'_check.png')
