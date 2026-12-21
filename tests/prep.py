import sys
from PIL import Image
src, out, width_mm = sys.argv[1], sys.argv[2], float(sys.argv[3])
im=Image.open(src).convert('RGBA')
mpp=0.2
w=round(width_mm/mpp); h=round(im.height*w/im.width)
# Pixelbudget wie im Browser
import math
if w*h>1.5e6:
    f=math.sqrt(1.5e6/(w*h)); w=int(w*f); h=int(h*f); mpp=width_mm/w
im=im.resize((w,h),Image.LANCZOS)
open(out,'wb').write(im.tobytes())
print(w,h,mpp)
