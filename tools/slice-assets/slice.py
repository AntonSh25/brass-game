"""Нарезка арта жетонов, связей и карт из отрендеренных страниц PDF.

Запуск из корня репозитория: .venv/bin/python tools/slice-assets/slice.py
Вход: assets/rendered/{tokens,cards}/*.png (см. tools/render-assets).
Выход: packages/client/public/art/** (WebP) + contact-sheet.png для проверки глазами.
Геометрия и метки ячеек — в manifest.json рядом.
"""
import json
import pathlib

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2]
MANIFEST = json.loads((pathlib.Path(__file__).parent / 'manifest.json').read_text())
SRC = ROOT / 'assets' / 'rendered'
OUT = ROOT / 'packages' / 'client' / 'public' / 'art'
TILE_SIZE = (256, 256)
LINK_SIZE = (256, 120)
CARD_SIZE = (300, 420)


def save(img: Image.Image, path: pathlib.Path, size) -> pathlib.Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    img.convert('RGB').resize(size, Image.LANCZOS).save(path, 'WEBP', quality=85)
    return path


def token_cell(page: Image.Image, t: dict, row_y: int, row_h: int, col: int) -> Image.Image:
    x = t['x0'] + col * t['cellW']
    i = t['inset']
    return page.crop((round(x) + i, row_y + i, round(x + t['cellW']) - i, row_y + row_h - i))


def slice_tokens() -> list[pathlib.Path]:
    t = MANIFEST['tokens']
    written = []
    for color, (front_page, back_page) in t['pageColors'].items():
        front = Image.open(SRC / 'tokens' / f'Жетоны-p{front_page}.png')
        back = Image.open(SRC / 'tokens' / f'Жетоны-p{back_page}.png')
        seen = set()
        for r, row in enumerate(t['frontLayout']):
            for c, label in enumerate(row):
                if label is None or label in seen:
                    continue
                seen.add(label)
                y = t['rowsY'][r]
                # Обороты напечатаны зеркально (двусторонняя печать): колонка c ↔ cols-1-c.
                written.append(save(token_cell(front, t, y, t['rowH'], c), OUT / 'tiles' / color / f'{label}-front.webp', TILE_SIZE))
                written.append(save(token_cell(back, t, y, t['rowH'], t['cols'] - 1 - c), OUT / 'tiles' / color / f'{label}-back.webp', TILE_SIZE))
        y = t['linkRowY']
        written.append(save(token_cell(front, t, y, t['linkRowH'], 0), OUT / 'links' / f"{color}-{t['frontLink']}.webp", LINK_SIZE))
        written.append(save(token_cell(back, t, y, t['linkRowH'], 0), OUT / 'links' / f"{color}-{t['backLink']}.webp", LINK_SIZE))
    return written


def slice_cards() -> list[pathlib.Path]:
    c = MANIFEST['cards']
    w = (c['x1'] - c['x0']) / 3
    h = (c['y1'] - c['y0']) / 3
    i = c['inset']
    written = []
    pages: dict[int, Image.Image] = {}
    for key, (page, row, col) in c['cells'].items():
        if page not in pages:
            pages[page] = Image.open(SRC / 'cards' / f'Карты-p{page}.png')
        x = c['x0'] + col * w
        y = c['y0'] + row * h
        cell = pages[page].crop((round(x) + i, round(y) + i, round(x + w) - i, round(y + h) - i))
        written.append(save(cell, OUT / 'cards' / f'{key}.webp', CARD_SIZE))
    return written


def slice_merchants() -> list[pathlib.Path]:
    """Плитки торговцев (что принимают) и бочка пива торговца — с тех же страниц жетонов."""
    m = MANIFEST['merchants']
    written = []
    for key, (page, col) in m['tiles'].items():
        img = Image.open(SRC / 'tokens' / f'Жетоны-p{page}.png')
        x = m['x0'] + col * m['step']
        cell = img.crop((x, m['y0'], x + m['size'], m['y0'] + m['size']))
        written.append(save(cell, OUT / 'merchants' / f'{key}.webp', TILE_SIZE))
    b = m['barrel']
    img = Image.open(SRC / 'tokens' / f"Жетоны-p{b['page']}.png")
    written.append(save(img.crop(tuple(b['box'])), OUT / 'merchants' / 'beer.webp', (128, 150)))
    return written


def slice_portraits() -> list[pathlib.Path]:
    """Портреты игроков (жетоны порядка хода) — по одному на цвет, со страницы планшетов."""
    m = MANIFEST['portraits']
    img = Image.open(SRC / 'mats' / m['page'])
    written = []
    for k, color in enumerate(m['order']):
        x = m['x0'] + k * m['step'] + m['inset']
        y = m['y0'] + m['inset']
        size = m['size'] - 2 * m['inset']
        written.append(save(img.crop((x, y, x + size, y + size)), OUT / 'portraits' / f'{color}.webp', TILE_SIZE))
    return written


def contact_sheet(paths: list[pathlib.Path]) -> None:
    thumbs = [Image.open(p).convert('RGB') for p in paths]
    cell = 96
    cols = 16
    rows = (len(thumbs) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * cell, rows * cell), 'white')
    for n, im in enumerate(thumbs):
        im.thumbnail((cell - 4, cell - 4))
        sheet.paste(im, ((n % cols) * cell + 2, (n // cols) * cell + 2))
    sheet.save(pathlib.Path(__file__).parent / 'contact-sheet.png')


if __name__ == '__main__':
    tokens = slice_tokens()
    cards = slice_cards()
    merchants = slice_merchants()
    portraits = slice_portraits()
    print(f'жетоны и связи: {len(tokens)}, карты: {len(cards)}, торговцы: {len(merchants)}, портреты: {len(portraits)} файлов → {OUT.relative_to(ROOT)}')
    contact_sheet(portraits + merchants + tokens + cards)
