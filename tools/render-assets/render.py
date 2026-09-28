import fitz, pathlib
from PIL import Image

SRC = pathlib.Path('assets')
OUT = SRC / 'rendered'
GROUPS = [
    ('Карты подсказок', 'hints'),
    ('Карты', 'cards'),
    ('Планшет', 'mats'),
    ('Жетоны', 'tokens'),
    ('Монеты', 'coins'),
    ('Правила', 'rules'),
]

def group(name):
    return next(g for k, g in GROUPS if k in name)

for pdf in SRC.glob('*.pdf'):
    g = OUT / group(pdf.stem)
    g.mkdir(parents=True, exist_ok=True)
    slug = pdf.stem.replace(' ', '_')
    for i, page in enumerate(fitz.open(pdf)):
        page.get_pixmap(dpi=200).save(g / f'{slug}-p{i+1}.png')

b = OUT / 'board'
b.mkdir(parents=True, exist_ok=True)
for jpg, name in [
    ('Игровое поле светлая сторона целиком.jpg', 'light'),
    ('Игровое поле тёмная сторона целиком.jpg', 'dark'),
]:
    im = Image.open(SRC / jpg)
    im.resize((2244, 2244)).save(b / f'{name}.png')
    if name == 'light':
        s = im.width // 3
        for r in range(3):
            for c in range(3):
                im.crop((c*s, r*s, (c+1)*s, (r+1)*s)).save(b / f'light-r{r}c{c}.png')
