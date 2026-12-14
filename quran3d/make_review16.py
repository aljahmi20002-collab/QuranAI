"""يعيد بناء شبكات مراجعة النسخة الأفقية من الملفات الأصلية (اختياري، قابلة للتوليد في أي وقت)."""
from PIL import Image, ImageDraw, ImageFont
import glob, os, sys
BATCH=int(sys.argv[1]) if len(sys.argv)>1 else 1
names={}
import json
try: names=json.load(open("names.json"))
except Exception: pass
tags=sorted(os.path.basename(p).split("_16x9")[0] for p in glob.glob("16x9/*_16x9.jpg"))[(BATCH-1)*10:BATCH*10]
if not tags: raise SystemExit("لا توجد صور لهذه الدفعة")
tw,gap,cols=760,10,2; th=int(tw*9/16); rows=(len(tags)+cols-1)//cols
sheet=Image.new("RGB",(cols*(tw+gap)+gap,rows*(th+gap+34)+gap),(8,8,10))
d=ImageDraw.Draw(sheet); f=ImageFont.truetype("/home/user/fonts/Amiri-Bold.ttf",26)
for i,t in enumerate(tags):
    x=gap+(i%cols)*(tw+gap); y=gap+(i//cols)*(th+gap+34)
    sheet.paste(Image.open(f"16x9/{t}_16x9.jpg").resize((tw,th),Image.LANCZOS),(x,y))
    lbl=names.get(t,"")
    if lbl: d.text((x+tw-6,y+th+2),lbl,font=f,fill=(226,205,160),anchor="ra",direction="rtl",language="ar")
sheet.save(f"review_batch{BATCH}.jpg",quality=86,optimize=True,subsampling=2)
print("saved review_batch%d.jpg (%d)"%(BATCH,len(tags)))
