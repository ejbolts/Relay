"""shrink.py <outdir> <file.png>... : PNG screenshots to at most 880 px wide, sharp JPEG for pull requests; GIFs copied."""
import sys, os, shutil
from PIL import Image
out=sys.argv[1]; os.makedirs(out,exist_ok=True)
for f in sys.argv[2:]:
    n=os.path.splitext(os.path.basename(f))[0]
    if f.endswith('.gif'): shutil.copy(f,out); print(os.path.join(out,os.path.basename(f))); continue
    i=Image.open(f).convert('RGB')
    if i.width>880: i=i.resize((880,round(i.height*880/i.width)),Image.LANCZOS)
    p=os.path.join(out,n+'.jpg'); i.save(p,quality=90,subsampling=0,optimize=True); print(p)
