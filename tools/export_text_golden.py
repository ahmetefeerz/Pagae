#!/usr/bin/env python3
"""Writes the text-layout golden file for TextLayoutTest (android/app/src/test/resources/text_golden.json) and a second test PDF
(two columns, Turkish, a rotated page, an empty page) next to sample.pdf. Characters and words come from PyMuPDF, an independent
extractor: the Kotlin layer must find the same words, search hits and selections from the same characters."""
import json, os, pymupdf
root = os.path.join(os.path.dirname(__file__), '..')
assets = os.path.join(root, 'android/app/src/androidTest/assets')
font = os.path.join(root, 'web/vendor/fonts/LiberationSerif-Regular.ttf')

def make_twocol(path):
    d = pymupdf.open()
    p = d.new_page(width=595, height=842)
    left = ('Işık hem dalga hem parçacık gibi davranır. Fotoelektrik olay, ışığın enerji paketlerinden oluştuğunu gösterir. '
            'Çift yarık deneyi girişim desenini ortaya koyar.')
    right = ('İstanbul Boğazı iki kıtayı ayırır. ÇAĞDAŞ FİZİK, kuantum mekaniğiyle başlar. Şehir ve ölçüm üzerine '
             'düşünceler bu sütunda yer alır.')
    p.insert_textbox(pymupdf.Rect(50, 80, 280, 400), left, fontsize=12, fontname='LS', fontfile=font)
    p.insert_textbox(pymupdf.Rect(315, 80, 545, 400), right, fontsize=12, fontname='LS', fontfile=font)
    p.insert_text((50, 60), 'Başlık: Işığın Doğası', fontsize=20, fontname='LS', fontfile=font)
    d.new_page(width=595, height=842)                                   # an empty page (a scanned one would look the same)
    q = d.new_page(width=842, height=595)                               # landscape
    q.insert_text((60, 100), 'Yatay sayfa: dalga fonksiyonu ve olasılık.', fontsize=16, fontname='LS', fontfile=font)
    d.save(path)

def glyphs(page):
    W, H = page.rect.width, page.rect.height; out = []
    raw = page.get_text('rawdict')
    for b in raw['blocks']:
        for ln in b.get('lines', []):
            for sp in ln['spans']:
                for ch in sp['chars']:
                    x0, y0, x1, y1 = ch['bbox']; out.append([ch['c'], round(x0 / W, 5), round(y0 / H, 5), round(x1 / W, 5), round(y1 / H, 5)])
    return out

make_twocol(os.path.join(assets, 'twocol.pdf'))
cases = []
for name in ['sample.pdf', 'twocol.pdf']:
    d = pymupdf.open(os.path.join(assets, name))
    for i, page in enumerate(d):
        W, H = page.rect.width, page.rect.height
        words = [[w[4], round(w[0] / W, 5), round(w[1] / H, 5), round(w[2] / W, 5), round(w[3] / H, 5)] for w in page.get_text('words')]
        cases.append({'file': name, 'page': i, 'glyphs': glyphs(page), 'words': words})
json.dump({'cases': cases}, open(os.path.join(root, 'android/app/src/test/resources/text_golden.json'), 'w'), ensure_ascii=False)
print('pages', len(cases), 'glyphs', sum(len(c['glyphs']) for c in cases))
