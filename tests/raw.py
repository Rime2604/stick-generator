import sys
from PIL import Image
m=Image.open(sys.argv[1]).convert('RGBA');k=min(1,1000/max(m.size)) if max(m.size)>=500 else 2
m=m.resize((round(m.width*k),round(m.height*k)),Image.LANCZOS);open(sys.argv[2],'wb').write(m.tobytes());print(*m.size)
