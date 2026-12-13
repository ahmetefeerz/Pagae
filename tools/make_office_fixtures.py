#!/usr/bin/env python3
"""Writes the Office test files (Turkish content) used to compare the native Office readers with the web ones:
tests/fixtures/office/{metin.docx, tablo.xlsx, sunum.pptx}; copies them to the Android test assets too."""
import io, os, shutil, datetime
from docx import Document
from docx.shared import Pt, Inches
from docx.enum.text import WD_BREAK
import openpyxl
from pptx import Presentation
from pptx.util import Inches as PI, Pt as PPt
from PIL import Image

root = os.path.join(os.path.dirname(__file__), '..'); out = os.path.join(root, 'tests/fixtures/office'); os.makedirs(out, exist_ok=True)
def png(color, size=(120, 80)):
    b = io.BytesIO(); Image.new('RGB', size, color).save(b, 'PNG'); b.seek(0); return b

# ---- Word ---------------------------------------------------------------------------------------------------------
d = Document()
d.add_heading('Kuantum Fiziğine Giriş', 0)                      # Title
d.add_paragraph('Temel kavramlar ve örnekler', style='Subtitle')
d.add_heading('1. Dalga ve Parçacık', 1)
p = d.add_paragraph('Işık hem '); r = p.add_run('dalga'); r.bold = True; p.add_run(' hem de '); r = p.add_run('parçacık'); r.italic = True; p.add_run(' gibi davranır. '); r = p.add_run('Önemli'); r.underline = True; p.add_run(' bir sonuçtur.')
d.add_paragraph('Fotoelektrik olay, ışığın fotonlardan oluştuğunu gösterir.')
d.add_heading('Özet', 2)
for t in ['Işık ikili doğaya sahiptir', 'Ölçüm sistemi etkiler', 'Belirsizlik ilkesi geçerlidir']: d.add_paragraph(t, style='List Bullet')
for t in ['Deneyi kur', 'Ölçümü yap', 'Sonucu yaz']: d.add_paragraph(t, style='List Number')
t = d.add_table(rows=3, cols=3); t.style = 'Table Grid'
for i, row in enumerate([['Kavram', 'Sembol', 'Birim'], ['Enerji', 'E', 'J'], ['Frekans', 'ν', 'Hz']]):
    for j, v in enumerate(row): t.cell(i, j).text = v
d.add_picture(png((90, 120, 230)), width=Inches(1.5))
d.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
d.add_heading('2. Belirsizlik İlkesi', 1)
d.add_paragraph('Heisenberg belirsizlik ilkesi, konum ve momentumun aynı anda kesin olarak bilinemeyeceğini söyler.')
d.add_heading('Ayrıntı', 3)
d.add_paragraph('Ölçüm yapıldığında dalga fonksiyonu çöker.')
d.save(os.path.join(out, 'metin.docx'))

# ---- Excel --------------------------------------------------------------------------------------------------------
wb = openpyxl.Workbook(); ws = wb.active; ws.title = 'Notlar'
ws.append(['Öğrenci', 'Vize', 'Final', 'Tarih', 'Geçti'])
ws.append(['Ayşe Çelik', 78, 85.5, datetime.date(2026, 6, 12), True])
ws.append(['Mehmet Öz', 45, 52, datetime.date(2026, 6, 13), False])
ws.append(['Şule Ağaoğlu', 92, 0.1 + 0.2, datetime.datetime(2026, 6, 14, 9, 30), True])
ws['G2'] = 'yan not'
ws2 = wb.create_sheet('Özet'); ws2['A1'] = 'Ortalama'; ws2['B1'] = 72.25; ws2['A3'] = 'Toplam öğrenci'; ws2['B3'] = 3; ws2['C5'] = 'İstanbul'
wb.save(os.path.join(out, 'tablo.xlsx'))

# ---- PowerPoint ---------------------------------------------------------------------------------------------------
pr = Presentation()
s = pr.slides.add_slide(pr.slide_layouts[0]); s.shapes.title.text = 'Işığın Doğası'; s.placeholders[1].text = 'Bir sunum denemesi'
s = pr.slides.add_slide(pr.slide_layouts[1]); s.shapes.title.text = 'Ana Fikirler'
tf = s.placeholders[1].text_frame; tf.text = 'Dalga-parçacık ikiliği'
p = tf.add_paragraph(); p.text = 'Fotoelektrik olay'; p.level = 1
p = tf.add_paragraph(); p.text = 'Girişim deseni'
s = pr.slides.add_slide(pr.slide_layouts[5]); s.shapes.title.text = 'Bir Resim'
s.shapes.add_picture(png((230, 120, 60), (200, 120)), PI(1), PI(2), width=PI(3))
tb = s.shapes.add_textbox(PI(5), PI(2), PI(4), PI(1)); r = tb.text_frame.paragraphs[0].add_run(); r.text = 'Kalın ve büyük'; r.font.bold = True; r.font.size = PPt(28)
pr.save(os.path.join(out, 'sunum.pptx'))

assets = os.path.join(root, 'android/app/src/androidTest/assets')
for f in ['metin.docx', 'tablo.xlsx', 'sunum.pptx']: shutil.copy(os.path.join(out, f), os.path.join(assets, f))
print('wrote', out)
