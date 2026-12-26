# يصنع مجلات تجريبية (رسوم مولدة) لفحص القارئ:  python3 make.py مجلد [ميغابايت]
import sys, os, zipfile, io, random
from PIL import Image, ImageDraw
out = sys.argv[1]; big = int(sys.argv[2]) if len(sys.argv) > 2 else 0; os.makedirs(out, exist_ok=True); random.seed(7)
def page(n, w=700, h=1000, c=(40, 60, 90), margin=70, q=80):
    im = Image.new('RGB', (w, h), 'white'); d = ImageDraw.Draw(im); m = margin
    for i, (x0, y0, x1, y1) in enumerate([(0, 0, 1, .36), (0, .39, .48, .7), (.52, .39, 1, .7), (0, .73, 1, 1)]):
        b = [m + x0 * (w - 2 * m), m + y0 * (h - 2 * m), m + x1 * (w - 2 * m), m + y1 * (h - 2 * m)]
        d.rectangle(b, fill=tuple(min(255, v + 45 * i) for v in c), outline='black', width=6); cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2; d.ellipse([cx - 60, cy - 50, cx + 60, cy + 50], fill='white', outline='black', width=4); d.text((cx - 8, cy - 14), str(n), fill='black', font_size=34)
    b = io.BytesIO(); im.save(b, 'JPEG', quality=q); return b.getvalue()
def cbz(name, files):
    with zipfile.ZipFile(f'{out}/{name}', 'w', zipfile.ZIP_STORED) as z:
        for n, b in files: z.writestr(n, b)
cbz('Naruto - Chapter 2.cbz', [(f'{i}.jpg', page(i, c=(150, 60, 30)) if i != 5 else page(5, w=1400, c=(30, 90, 70))) for i in range(1, 13)])
cbz('Naruto - Chapter 10.cbz', [(f'p{i}.jpg', page(i, c=(40, 60, 120))) for i in range(1, 5)])
cbz('Long Strip v1.cbz', [(f'ep/{i:03}.jpg', page(i, w=600, h=2400, c=(90, 40, 110), margin=0)) for i in range(1, 9)])
cbz('Collection.zip', [('One/ch 1.cbz', open(f'{out}/Naruto - Chapter 10.cbz', 'rb').read()), ('One/ch 2.cbz', open(f'{out}/Naruto - Chapter 2.cbz', 'rb').read()), ('notes.txt', 'مرحبا من داخل الأرشيف'.encode()), ('__MACOSX/._x.jpg', b'x')])
if big:  # مجلة بحجم حقيقي
    noise = os.urandom(1 << 20); n = 200; pad = big * (1 << 20) // n
    with zipfile.ZipFile(f'{out}/Big Magazine 1.cbz', 'w', zipfile.ZIP_STORED) as z:
        for i in range(1, n + 1): b = page(i, 1400, 2000, q=88); z.writestr(f'{i:04}.jpg', b + (noise * (pad // len(noise) + 1))[:max(0, pad - len(b))])
    ims = [Image.effect_noise((1100, 1500), 90).convert('RGB') for _ in range(4)]; L = [] 
    for i in range(max(8, int(big * 1.02))): im = ims[i % 4].copy(); ImageDraw.Draw(im).text((400, 600), str(i + 1), fill='red', font_size=200); L.append(im.resize((1100, 1500)))
    L[0].save(f'{out}/Big Book.pdf', save_all=True, append_images=L[1:], quality=80)
for f in sorted(os.listdir(out)): print(os.path.getsize(f'{out}/{f}') // 1024, 'KB', f)
