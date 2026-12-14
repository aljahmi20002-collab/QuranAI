"""تحويل مخرجات 9x16 الخام (PNG 768x1376) إلى نهائية 1080x1920 JPEG q88."""
from PIL import Image, ImageFilter
import os, glob
src="9x16"
for p in sorted(glob.glob(f"{src}/*_9x16.png")):
    jpg=p[:-4]+".jpg"
    im=Image.open(p).convert("RGB").resize((1080,1920),Image.LANCZOS)
    im=im.filter(ImageFilter.UnsharpMask(radius=1.4,percent=55,threshold=2))
    im.save(jpg,quality=88,optimize=True,subsampling=1)
    os.remove(p)
print("done:",len(glob.glob(f"{src}/*_9x16.jpg")))
