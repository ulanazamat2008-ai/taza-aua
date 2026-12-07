"""ТазаАуа презентациясы (.pptx), python-pptx арқылы."""
import json
import os

from lxml import etree
from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE, XL_LABEL_POSITION
from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Inches, Pt

HERE = os.path.dirname(os.path.abspath(__file__))
IMG = os.path.join(HERE, "img")
OUT = os.path.join(os.path.dirname(HERE), "TazaAua-presentation.pptx")

HEAD, BODY, NUM = "Cambria", "Calibri", "Bahnschrift"
DARK, INK, LIGHT, WHITE = "14191C", "1D2326", "F6F5F1", "FFFFFF"
MUTED, LINE, FAINT, TINT = "5C666B", "D9D6CE", "E9E6DF", "ECEDEA"
GOLD, GOLD_D, GOLD_L = "B07A2E", "8C5E1E", "E0B978"
ON_DARK, MUTED_D, SMOG = "F2EFEA", "B4BCC0", "8E9599"
GOLD_BG, GOLD_INK = "D9B47C", "4A3210"

prs = Presentation()
prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
BLANK = prs.slide_layouts[6]
LOGOS = []  # PowerPoint арқылы кейін қосылатын логотип орындары


def rgb(h):
    return RGBColor.from_string(h)


def R(t, font=BODY, size=16, color=INK, bold=False, italic=False, spc=None):
    return (t, dict(font=font, size=size, color=color, bold=bold, italic=italic, spc=spc))


def P(*runs, align="l", after=None, line=None):
    return dict(runs=runs, align=align, after=after, line=line)


def fill_tf(tf, paras, anchor="top"):
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = {"top": MSO_ANCHOR.TOP, "middle": MSO_ANCHOR.MIDDLE, "bottom": MSO_ANCHOR.BOTTOM}[anchor]
    for i, p in enumerate(paras):
        para = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        para.alignment = {"l": PP_ALIGN.LEFT, "c": PP_ALIGN.CENTER, "r": PP_ALIGN.RIGHT}[p["align"]]
        if p["after"] is not None:
            para.space_after = Pt(p["after"])
        if p["line"] is not None:
            para.line_spacing = p["line"]
        for t, o in p["runs"]:
            r = para.add_run()
            r.text = t
            f = r.font
            f.name, f.size, f.bold, f.italic = o["font"], Pt(o["size"]), o["bold"], o["italic"]
            f.color.rgb = rgb(o["color"])
            if o["spc"]:
                r._r.get_or_add_rPr().set("spc", str(int(o["spc"] * 100)))


def text(s, x, y, w, h, paras, anchor="top"):
    tb = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    fill_tf(tb.text_frame, paras, anchor)
    return tb


def set_alpha(sh, a):
    clr = sh.fill._xPr.find(qn("a:solidFill"))[0]
    etree.SubElement(clr, qn("a:alpha")).set("val", str(int(a * 100000)))


def box(s, x, y, w, h, fill=None, line=None, shape=MSO_SHAPE.RECTANGLE, radius=None, alpha=None, lw=0.75):
    sh = s.shapes.add_shape(shape, Inches(x), Inches(y), Inches(w), Inches(h))
    sh.shadow.inherit = False
    if fill:
        sh.fill.solid()
        sh.fill.fore_color.rgb = rgb(fill)
        if alpha is not None:
            set_alpha(sh, alpha)
    else:
        sh.fill.background()
    if line:
        sh.line.color.rgb = rgb(line)
        sh.line.width = Pt(lw)
    else:
        sh.line.fill.background()
    if radius is not None:
        sh.adjustments[0] = radius
    return sh


def card(s, x, y, w, h, fill=WHITE, line=LINE):
    return box(s, x, y, w, h, fill, line, MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.06)


def badge(s, x, y, d, label, fill=GOLD_D, color=WHITE, line=None, size=13):
    sh = box(s, x, y, d, d, fill, line, MSO_SHAPE.OVAL, lw=1.5)
    fill_tf(sh.text_frame, [P(R(label, NUM, size, color, bold=True), align="c")], "middle")
    return sh


def hline(s, x1, y1, x2, y2, color=LINE, w=1.0):
    c = s.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Inches(x1), Inches(y1), Inches(x2), Inches(y2))
    c.line.color.rgb = rgb(color)
    c.line.width = Pt(w)
    return c


def new_slide(bg=LIGHT, image=None):
    s = prs.slides.add_slide(BLANK)
    s.background.fill.solid()
    s.background.fill.fore_color.rgb = rgb(bg)
    if image:
        s.shapes.add_picture(os.path.join(IMG, image), 0, 0, prs.slide_width, prs.slide_height)
    return s


def motif(s, num):
    text(s, 8.9, -0.42, 3.9, 2.5, [P(R(num, NUM, 160, FAINT, bold=True), align="r")])


def kicker(s, t, color=GOLD_D, x=0.6, y=0.55, w=8):
    text(s, x, y, w, 0.3, [P(R(t.upper(), NUM, 12, color, bold=True, spc=3))])


def title(s, t, color=INK, x=0.6, y=0.88, w=9.5, size=34, h=1.2):
    text(s, x, y, w, h, [P(R(t, HEAD, size, color), line=0.95)])


def footer(s, n, left=MUTED, right=MUTED):
    idx = len(prs.slides._sldIdLst)
    LOGOS.append(dict(slide=idx, x=0.6, y=6.92, d=0.3))
    text(s, 0.98, 6.99, 4, 0.25, [P(R("ТАЗААУА", NUM, 10, left, bold=True, spc=3))])
    text(s, 10.73, 6.99, 2.0, 0.25, [P(R(f"{n:02d} / 14", NUM, 10, right, bold=True, spc=2), align="r")])


def notes(s, t):
    s.notes_slide.notes_text_frame.text = t


# ---------------------------------------------------------------- 1. Мұқаба
s = new_slide(DARK, "cover.jpg")
LOGOS.append(dict(slide=1, x=0.75, y=0.7, d=1.0))
kicker(s, "Стартап · MVP · 2026", GOLD_L, y=3.0)
text(s, 0.6, 3.3, 8, 1.3, [P(R("ТазаАуа", HEAD, 80, ON_DARK))])
text(s, 0.6, 4.55, 8, 0.6, [P(R("Қазақстан қалаларына таза ауа", HEAD, 30, GOLD_L, italic=True))])
text(s, 0.6, 5.35, 6.0, 0.9, [P(R("Қысқы түтінге қарсы цифрлық шешім: ауа мониторы, ескертулер және түтін көздерінің халықтық картасы.", BODY, 16, MUTED_D), line=1.1)])
text(s, 0.6, 6.95, 6, 0.3, [P(R("ҚАЗАҚСТАН · 2026", NUM, 10, MUTED_D, bold=True, spc=3))])
notes(s, "Сәлеметсіздер ме! Біз — ТазаАуа жобасы. Бүгін Қазақстан қалаларындағы қысқы түтін және оны шешуге көмектесетін өніміміз туралы айтамыз.")

# ---------------------------------------------------------------- 2. Мәселе
s = new_slide(LIGHT)
s.shapes.add_picture(os.path.join(IMG, "smog_city.jpg"), Inches(7.0), 0, Inches(6.333), Inches(7.5))
kicker(s, "01 · Мәселе")
title(s, "Қысқы түтін қалаларды тұншықтырады", w=6.0)
rows = [
    ("6-орын", "2026 жылғы 8 қаңтарда Алматы әлемдегі ең лас ірі қалалар арасында алтыншы болды.", "The Astana Times, 2026"),
    ("≈5 есе", "Қазақстандағы орташа PM2.5 деңгейі ДДСҰ нормасынан шамамен бес есе жоғары.", "IQAir, 2025"),
    ("15", "мкг/м³ — ДДСҰ ұсынған PM2.5 тәуліктік шегі. Қыста қалалар оны бірнеше есе асырады.", "ДДСҰ, 2021"),
]
for i, (big, desc, src) in enumerate(rows):
    y = 2.55 + i * 1.38
    if i:
        hline(s, 0.6, y - 0.2, 6.6, y - 0.2)
    text(s, 0.6, y, 2.1, 0.8, [P(R(big, NUM, 38, GOLD, bold=True))])
    text(s, 2.75, y + 0.02, 3.85, 0.8, [P(R(desc, BODY, 15, INK), line=1.05)])
    text(s, 2.75, y + 0.83, 3.85, 0.25, [P(R(src, BODY, 11, MUTED))])
footer(s, 2, right=ON_DARK)
notes(s, "Мәселе нақты әрі ауқымды. Алматы қаңтарда әлемдегі ең лас қалалардың алтыншысы болды, ал елдегі орташа PM2.5 ДДСҰ нормасынан бес есе жоғары. Бұл — балалардың, қарттардың және демікпесі барлардың денсаулығы.")

# ---------------------------------------------------------------- 3. Себептері
s = new_slide(LIGHT)
motif(s, "02")
kicker(s, "02 · Себептері")
title(s, "Түтін қайдан шығады")
srcs = [("Көмір пештері", "Жеке сектор үйлерін көмірмен жылытады, әсіресе кешке."),
        ("ЖЭО, зауыттар", "Қала ішіндегі көмір жағатын жылу орталықтары."),
        ("Көлік", "Ескі әрі күтімсіз көліктер мен кептелістер."),
        ("Қоқыс өртеу", "Жапырақ пен қоқысты ашық жағу.")]
cw = (12.133 - 0.9) / 4
for i, (h3, t) in enumerate(srcs):
    x = 0.6 + i * (cw + 0.3)
    card(s, x, 2.0, cw, 2.65)
    badge(s, x + 0.3, 2.3, 0.55, f"0{i + 1}")
    text(s, x + 0.3, 3.0, cw - 0.6, 0.5, [P(R(h3, HEAD, 20, INK), line=0.95)])
    text(s, x + 0.3, 3.55, cw - 0.6, 0.95, [P(R(t, BODY, 14, MUTED), line=1.05)])
box(s, 0.6, 4.95, 12.133, 1.75, TINT, None, MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.08)
text(s, 0.95, 5.2, 6.4, 0.4, [P(R("Қыста неге нашарлайды", HEAD, 20, INK))])
text(s, 0.95, 5.65, 6.4, 0.95, [P(R("Суық ауа жерге жабысып, үстінен жылы қабат «қақпақ» сияқты жабады — температуралық инверсия. Таулардың етегіндегі Алматыда түтін тарамай тұрып қалады.", BODY, 14, MUTED), line=1.05)])
# Инверсия сызбасы
lay = box(s, 7.8, 5.15, 4.6, 0.36, "F1DDB8", None, MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.5)
fill_tf(lay.text_frame, [P(R("жылы ауа қабаты", BODY, 12, GOLD_D, bold=True), align="c")], "middle")
cold = box(s, 7.8, 5.6, 4.6, 0.55, "D9DCDB", None, MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.3)
fill_tf(cold.text_frame, [P(R("суық ауа + түтін", BODY, 12, MUTED, bold=True), align="c")], "middle")
for k, (dx, dy, d) in enumerate([(0.15, 0.1, 0.22), (0.55, 0.22, 0.18), (3.7, 0.08, 0.2), (4.15, 0.25, 0.16), (1.1, 0.3, 0.14), (3.2, 0.3, 0.15)]):
    box(s, 7.8 + dx, 5.6 + dy, d, d, "9AA0A2", None, MSO_SHAPE.OVAL, alpha=0.55)
for k, (dx, hh) in enumerate([(0.0, 0.22), (0.3, 0.36), (0.62, 0.18), (0.95, 0.3), (1.4, 0.4), (1.75, 0.2), (2.1, 0.33), (2.5, 0.25), (2.85, 0.38), (3.3, 0.2), (3.65, 0.3), (4.05, 0.24)]):
    box(s, 7.85 + dx, 6.6 - hh, 0.27, hh, "3A4246")
footer(s, 3)
notes(s, "Ластанудың төрт негізгі көзі бар. Қыста ең үлкені — көмір: жеке үйлердің пештері мен ЖЭО. Оған температуралық инверсия қосылады: түтін жерге жабысып, тарамай қалады.")

# ---------------------------------------------------------------- 4. Адамдардың қиындығы
s = new_slide(LIGHT)
motif(s, "03")
kicker(s, "03 · Адамдардың қиындығы")
title(s, "Деректер бар, бірақ жауап жоқ")
quotes = [("АТА-АНА", "Бүгін баламен серуендеуге бола ма?", "Ластанудың қай сағатта шыңына жететінін ешкім айтпайды."),
          ("ТҰРҒЫН", "Терезені қашан ашқан дұрыс?", "Көбі пәтерді кешкі шыңда, ауа ең лас кезде желдетеді."),
          ("ҚАЛА", "Түтінге кім кінәлі: көлік пе, көмір ме?", "Мамандар мен министрлік әлі бір пікірге келмеген.")]
qw = (12.133 - 0.66) / 3
for i, (who, q, t) in enumerate(quotes):
    x = 0.6 + i * (qw + 0.33)
    card(s, x, 2.0, qw, 3.55)
    text(s, x + 0.35, 2.1, 1.0, 0.9, [P(R("“", HEAD, 72, GOLD))])
    text(s, x + 0.35, 2.95, qw - 0.7, 1.2, [P(R(q, HEAD, 22, INK, italic=True), line=0.98)])
    text(s, x + 0.35, 4.3, qw - 0.7, 0.3, [P(R(who, NUM, 11, GOLD_D, bold=True, spc=3))])
    text(s, x + 0.35, 4.62, qw - 0.7, 0.8, [P(R(t, BODY, 15, MUTED), line=1.05)])
box(s, 0.6, 5.85, 12.133, 0.8, INK, None, MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.12)
text(s, 0.95, 5.85, 11.5, 0.8, [P(R("Адамдарға сандар емес, «қазір не істеу керек» деген нақты жауап керек.", HEAD, 20, ON_DARK, italic=True))], "middle")
footer(s, 4)
notes(s, "Ауа туралы сандар бар, бірақ қарапайым адамға олар түсініксіз. Адамдарға «қазір не істеу керек» деген нақты жауап керек, ал қалаға түтіннің нақты көздері туралы дәлел керек.")

# ---------------------------------------------------------------- 5. Басты шешім
s = new_slide(DARK, "clean.jpg")
kicker(s, "04 · Басты шешім", GOLD_L)
title(s, "Көмірді газ бен электрге ауыстыру", ON_DARK, w=6.6, size=44, h=1.6)
text(s, 0.6, 2.75, 6.2, 1.5, [P(R("Түтіннің негізгі көзін жоймай, онымен күресу мүмкін емес. Ал шешімнің орындалуын бақылау үшін ашық деректер керек. ТазаАуа дәл осы бөлікті шешеді.", BODY, 17, MUTED_D), line=1.1)])
box(s, 7.9, 1.15, 4.83, 5.2, "0F1416", "3A4449", MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.06, alpha=0.9)
items = [("01", "Өлшейміз", "12 қаланың ауасы мен болжамы сағат сайын жаңарады."),
         ("02", "Түсіндіреміз", "Сандарды әр адамға түсінікті кеңеске айналдырамыз."),
         ("03", "Дәлел жинаймыз", "Тұрғындармен бірге түтін көздерінің картасын жасаймыз.")]
for i, (n, h3, t) in enumerate(items):
    y = 1.5 + i * 1.6
    if i:
        hline(s, 8.25, y - 0.3, 12.4, y - 0.3, "3A4449")
    text(s, 8.25, y, 0.8, 0.5, [P(R(n, NUM, 26, GOLD_L, bold=True))])
    text(s, 9.15, y, 3.35, 0.45, [P(R(h3, HEAD, 22, ON_DARK))])
    text(s, 9.15, y + 0.5, 3.35, 0.7, [P(R(t, BODY, 15, MUTED_D), line=1.05)])
footer(s, 5, MUTED_D, MUTED_D)
notes(s, "Біздің басты ойымыз: түтінді көзінен жою керек, яғни көмірді газ бен электрге ауыстыру. Бұл — мемлекеттің шешімі. Ал ТазаАуа оның бақылау бөлігі: ауаны өлшейді, адамдарға түсіндіреді және дәлел жинайды.")

# ---------------------------------------------------------------- 6. Өнім
s = new_slide(LIGHT)
kicker(s, "05 · Өнім")
title(s, "Сайт және бот", w=4.1, h=0.8)
text(s, 0.6, 1.95, 3.9, 1.6, [P(R("Қазақ тіліндегі 7 беттік сайт және бот. Бәрі тегін, тіркелусіз, кез келген телефоннан ашылады.", BODY, 16, MUTED), line=1.1)])
text(s, 0.6, 3.5, 3.9, 0.4, [P(R("12 ҚАЛА · САҒАТ САЙЫН", NUM, 13, GOLD_D, bold=True, spc=2))])
tiles = [("Монитор", "12 қаланың ауасы, 3 күндік болжам және серуенге қолайлы уақыт."),
         ("Карта", "Барлық қала бір картада, түсі — ластану деңгейі."),
         ("Шешімдер", "Басты шешім, әр көзге шара, кім не істей алады."),
         ("Денсаулық", "PM2.5 деген не, деңгейлер кестесі, қорғану жолдары."),
         ("Хабарлау", "Тұрғындар түтін көзін белгілейді, аудандар картасы жиналады."),
         ("Бот", "Таңғы шолу, ластану туралы ескерту, бір минуттық хабарлама.")]
tw, th = (7.733 - 0.6) / 3, (5.75 - 0.3) / 2
for i, (h3, t) in enumerate(tiles):
    x, y = 5.0 + (i % 3) * (tw + 0.3), 0.88 + (i // 3) * (th + 0.3)
    hi = i == 0
    card(s, x, y, tw, th, INK if hi else WHITE, None if hi else LINE)
    text(s, x + 0.3, y + 0.3, 1.0, 0.3, [P(R(f"0{i + 1}", NUM, 12, GOLD_L if hi else GOLD_D, bold=True, spc=2))])
    text(s, x + 0.3, y + 0.7, tw - 0.6, 0.5, [P(R(h3, HEAD, 22, ON_DARK if hi else INK))])
    text(s, x + 0.3, y + 1.3, tw - 0.6, 1.2, [P(R(t, BODY, 15, MUTED_D if hi else MUTED), line=1.05)])
footer(s, 6)
notes(s, "MVP дайын: қазақ тіліндегі 7 беттік сайт және Telegram-бот. Монитор — басты бөлім: қазір ауа қандай, алдағы 3 күнде не болады және қашан серуендеуге болады.")

# ---------------------------------------------------------------- 7. Қалай жұмыс істейді
s = new_slide(LIGHT)
motif(s, "06")
kicker(s, "06 · Қалай жұмыс істейді")
title(s, "Деректен нақты кеңеске дейін")
steps = [("Деректер", "Open-Meteo, Copernicus CAMS моделі, сағат сайын"),
         ("Талдау", "US EPA 2024 шкаласы және ДДСҰ нормасы"),
         ("Кеңес", "Серуен мен желдету уақыты, 5 топқа жеке кеңес"),
         ("Ескерту", "Сайт пен бот: таңғы шолу және ластану дабылы")]
colw = 12.133 / 4
cx = [0.6 + colw / 2 + i * colw for i in range(4)]
for i in range(3):
    hline(s, cx[i] + 0.5, 2.5, cx[i + 1] - 0.5, 2.5, GOLD, 1.5)
for i, (h3, t) in enumerate(steps):
    last = i == 3
    badge(s, cx[i] - 0.45, 2.05, 0.9, f"0{i + 1}", GOLD_D if last else WHITE, WHITE if last else GOLD_D, None if last else GOLD_D, 18)
    text(s, cx[i] - 1.4, 3.15, 2.8, 0.45, [P(R(h3, HEAD, 22, INK), align="c")])
    text(s, cx[i] - 1.35, 3.62, 2.7, 0.8, [P(R(t, BODY, 15, MUTED), align="c", line=1.05)])
text(s, 0.6, 4.85, 12, 0.3, [P(R("PM2.5 деңгейлері, мкг/м³ · US EPA 2024".upper(), NUM, 12, GOLD_D, bold=True, spc=2))])
scale = [("0–9", "Жақсы", "8CC79E", INK), ("9,1–35,4", "Орташа", "E6C46E", INK), ("35,5–55,4", "Сезімталдарға зиянды", "E59A5C", INK),
         ("55,5–125,4", "Зиянды", "E0675D", INK), ("125,5–225,4", "Өте зиянды", "8E5FB0", WHITE), ("225,5+", "Қауіпті", "8E2F45", WHITE)]
sw = 12.133 / 6
for i, (rng, lab, col, tc) in enumerate(scale):
    seg = box(s, 0.6 + i * sw, 5.22, sw - 0.04, 0.55, col)
    fill_tf(seg.text_frame, [P(R(rng, NUM, 14, tc, bold=True), align="c")], "middle")
    text(s, 0.6 + i * sw, 5.88, sw - 0.1, 0.5, [P(R(lab, BODY, 13, INK), align="c")])
footer(s, 7)
notes(s, "Деректерді ашық Open-Meteo API-дан аламыз, ол Copernicus CAMS моделіне негізделген. Оларды US EPA шкаласымен бағалап, ДДСҰ нормасымен салыстырамыз. Нәтижесінде адам нақты кеңес пен уақытында ескерту алады.")

# ---------------------------------------------------------------- 8. Telegram-бот
s = new_slide(LIGHT)
box(s, 0, 0, 5.4, 7.5, DARK)
box(s, 1.4, 0.7, 2.6, 6.0, "0E1214", "3A4449", MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.09, lw=1.5)
text(s, 1.4, 0.95, 2.6, 0.25, [P(R("ТАЗААУА · БОТ", NUM, 10, MUTED_D, bold=True, spc=2), align="c")])
bub = box(s, 1.6, 1.4, 2.2, 1.85, "22303A", None, MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.1)
text(s, 1.75, 1.52, 1.95, 1.65, [
    P(R("Таңғы шолу · Алматы", BODY, 11, GOLD_L, bold=True), after=4),
    P(R("PM2.5: 48 мкг/м³", BODY, 13, ON_DARK, bold=True), after=4),
    P(R("Сезімтал топтарға зиянды. Терезені жабық ұстаңыз.", BODY, 11, MUTED_D), after=4),
    P(R("Серуенге: 13:00", BODY, 11, ON_DARK))])
btns = ["Қазір", "Серуен", "Болжам", "Рейтинг", "Хабарлау", "Баптау"]
for i, b in enumerate(btns):
    bx, by = 1.6 + (i % 2) * 1.15, 3.45 + (i // 2) * 0.52
    bt = box(s, bx, by, 1.05, 0.42, "1B2429", "3A4449", MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.3)
    fill_tf(bt.text_frame, [P(R(b, BODY, 11, ON_DARK), align="c")], "middle")
inp = box(s, 1.6, 6.05, 2.2, 0.4, "1B2429", None, MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.5)
fill_tf(inp.text_frame, [P(R("Хабарлама жазу…", BODY, 10, MUTED_D), align="c")], "middle")
kicker(s, "07 · Telegram-бот", x=6.0)
title(s, "Ауа туралы бірінші біліңіз", x=6.0, w=6.7)
feats = [("Таңғы шолу", "Әр таң 07:00–11:00 аралығында қалаңыздың ауасы мен кеңес."),
         ("Ескерту", "Ластану күшейсе — дабыл, ауа тазарса — қуанышты хабар."),
         ("Хабарлама", "Көрген түтінді бір минутта белгілеп, картаға қосасыз.")]
for i, (h3, t) in enumerate(feats):
    y = 2.35 + i * 1.4
    badge(s, 6.0, y, 0.55, f"0{i + 1}")
    text(s, 6.85, y - 0.02, 5.9, 0.45, [P(R(h3, HEAD, 22, INK))])
    text(s, 6.85, y + 0.45, 5.9, 0.7, [P(R(t, BODY, 15, MUTED), line=1.05)])
footer(s, 8, left=MUTED_D)
notes(s, "Бот қазақ тілінде жұмыс істейді. Қаланы бір рет таңдасаңыз болды: таңертең шолу келеді, ластану күшейгенде ескертеді. Сол жақта — боттың батырмалары және таңғы хабарламаның мысалы.")

# ---------------------------------------------------------------- 9. Шешу жолдары
s = new_slide(LIGHT)
motif(s, "08")
kicker(s, "08 · Шешу жолдары")
title(s, "Төрт бағыт, бір мақсат")
data = [("№", "Шара", "Кім", "Мерзімі"),
        ("01", "Жеке секторды газдандыру, жылу сорғысына субсидия", "Әкімдік, тұрғындар", "2–3 жыл"),
        ("02", "Қала ішіндегі ЖЭО-ны газға көшіру, сүзгілер", "Мемлекет, кәсіпорын", "3–5 жыл"),
        ("03", "Таза көлік: Euro-5, электробустар", "Мемлекет, қала", "1–5 жыл"),
        ("04", "Ашық деректер мен бақылау", "ТазаАуа, әкімдік", "Қазір")]
tshape = s.shapes.add_table(5, 4, Inches(0.6), Inches(2.0), Inches(12.133), Inches(3.1))
tbl = tshape.table
tbl.horz_banding = False
for i, wdt in enumerate([0.9, 6.0, 3.233, 2.0]):
    tbl.columns[i].width = Inches(wdt)
for r, row in enumerate(data):
    tbl.rows[r].height = Inches(0.62)
    for c, val in enumerate(row):
        cell = tbl.cell(r, c)
        cell.fill.solid()
        cell.fill.fore_color.rgb = rgb(INK if r == 0 else ("F3E6CF" if r == 4 else (WHITE if r % 2 else "F1F0EC")))
        cell.vertical_anchor = MSO_ANCHOR.MIDDLE
        cell.margin_left = cell.margin_right = Inches(0.18)
        if r == 0:
            run = R(val, BODY, 14, ON_DARK, bold=True)
        elif c == 0:
            run = R(val, NUM, 16, GOLD_D, bold=True)
        elif r == 4 and c == 3:
            run = R(val, BODY, 15, GOLD_D, bold=True)
        else:
            run = R(val, BODY, 15, INK)
        tf = cell.text_frame
        tf.paragraphs[0].text = ""
        fill_tf(tf, [P(run)], "middle")
text(s, 0.6, 5.45, 10.5, 0.8, [P(R("Ең үлкен әсер — жылытуды газ бен электрге ауыстыру. Төртінші бағыт қазірдің өзінде жұмыс істейді: бұл — ТазаАуа.", BODY, 16, MUTED), line=1.1)])
footer(s, 9)
notes(s, "Мәселені төрт бағытта шешу керек. Ең үлкен әсер — жылытуды газ бен электрге ауыстыру. Төртінші бағыт, ашық деректер мен бақылау, қазірдің өзінде жұмыс істейді: бұл — ТазаАуа.")

# ---------------------------------------------------------------- 10. Әлем тәжірибесі
s = new_slide(LIGHT)
motif(s, "09")
kicker(s, "09 · Әлем тәжірибесі")
title(s, "Бұл жол жұмыс істейді")
cd = CategoryChartData()
cd.categories = ["2013", "2017"]
cd.add_series("PM2.5", (89.5, 58))
gf = s.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(0.6), Inches(1.95), Inches(6.2), Inches(4.5), cd)
ch = gf.chart
ch.has_legend = False
ch.has_title = True
ch.chart_title.text_frame.text = "Пекин: жылдық орташа PM2.5, мкг/м³"
tr = ch.chart_title.text_frame.paragraphs[0].runs[0].font
tr.size, tr.name, tr.bold = Pt(14), BODY, False
tr.color.rgb = rgb(INK)
plot = ch.plots[0]
plot.gap_width = 70
plot.has_data_labels = True
dl = plot.data_labels
dl.font.size, dl.font.name, dl.font.bold = Pt(22), NUM, True
dl.font.color.rgb = rgb(INK)
dl.number_format, dl.number_format_is_linked = "General", False
dl.position = XL_LABEL_POSITION.OUTSIDE_END
ser = plot.series[0]
for i, col in enumerate([SMOG, GOLD]):
    pt = ser.points[i]
    pt.format.fill.solid()
    pt.format.fill.fore_color.rgb = rgb(col)
va = ch.value_axis
va.minimum_scale, va.maximum_scale = 0, 100
va.has_major_gridlines = False
va.visible = False
ca = ch.category_axis
ca.tick_labels.font.size, ca.tick_labels.font.name = Pt(14), BODY
ca.tick_labels.font.color.rgb = rgb(MUTED)
ca.format.line.color.rgb = rgb(LINE)
text(s, 0.6, 6.5, 6.2, 0.3, [P(R("Дереккөз: Бейжің экология бюросы", BODY, 11, MUTED))])
c1 = card(s, 7.2, 1.95, 5.533, 1.4)
text(s, 7.5, 1.95, 1.9, 1.4, [P(R("≈−35%", NUM, 32, GOLD, bold=True))], "middle")
text(s, 9.45, 1.95, 3.05, 1.4, [P(R("Пекин бес жылда үйлер мен қазандықтарды газ бен электрге көшірді.", BODY, 14, INK), line=1.05)], "middle")
for k, (lab, h3, t) in enumerate([("КРАКОВ · 2019", "Үйде көмір жағуға толық тыйым", "Алдымен ескі пештерді ауыстыруға субсидия берді."),
                                  ("ЛОНДОН · 1956", "Таза ауа туралы заң", "1952 жылғы «Ұлы түтіннен» кейін енгізілді.")]):
    y = 3.55 + k * 1.6
    card(s, 7.2, y, 5.533, 1.4)
    text(s, 7.5, y + 0.2, 4.9, 0.25, [P(R(lab, NUM, 11, GOLD_D, bold=True, spc=3))])
    text(s, 7.5, y + 0.47, 4.9, 0.4, [P(R(h3, HEAD, 20, INK))])
    text(s, 7.5, y + 0.88, 4.9, 0.45, [P(R(t, BODY, 14, MUTED))])
footer(s, 10)
notes(s, "Бұл — әлем сынаған жол. Пекин көмірді газ бен электрге ауыстырып, бес жылда PM2.5-ті шамамен үштен бірге азайтты: 89,5-тен 58 мкг/м³-ге дейін. Краков үйде көмір жағуға толық тыйым салды, Лондон 1956 жылы Таза ауа туралы заң қабылдады.")

# ---------------------------------------------------------------- 11. Бизнес-модель
s = new_slide(LIGHT)
motif(s, "10")
kicker(s, "10 · Бизнес-модель")
title(s, "Тұрғындарға тегін, ұйымдар төлейді", w=10)
plans = [("B2C · тұрғындар", "Тегін", "Сайт пен бот тегін. Отбасылық профиль — 990 ₸/ай."),
         ("B2B · балабақша, мектеп", "5 000 ₸/ай", "«Бүгін серуен бөлме ішінде» сигналы және ата-аналарға есеп."),
         ("B2G · әкімдік", "Келісім-шарт", "Түтін көздерінің картасы, аналитика, бақылау тақтасы."),
         ("Серіктестер", "CPA", "Ауа тазартқыш, респиратор сатушылары және клиникалар.")]
for i, (tag, price, t) in enumerate(plans):
    x = 0.6 + i * (cw + 0.3)
    hi = i == 1
    card(s, x, 2.0, cw, 3.55, INK if hi else WHITE, None if hi else LINE)
    text(s, x + 0.3, 2.3, cw - 0.6, 0.5, [P(R(tag.upper(), NUM, 11, GOLD_L if hi else GOLD_D, bold=True, spc=2), line=1.1)])
    text(s, x + 0.3, 2.95, cw - 0.6, 0.6, [P(R(price, HEAD, 26, GOLD_L if hi else INK))])
    text(s, x + 0.3, 3.75, cw - 0.6, 1.6, [P(R(t, BODY, 15, MUTED_D if hi else MUTED), line=1.08)])
text(s, 0.6, 5.85, 11.5, 0.8, [P(R("Тегін қызмет пайдаланушыларды тартады. Пайдаланушылар көбейген сайын деректер нақтыланып, ұйымдар үшін құндылығы артады.", BODY, 16, MUTED), line=1.1)])
footer(s, 11)
notes(s, "Негізгі қызмет тұрғындар үшін тегін, сондықтан тез таралады. Табыс балабақшалар мен мектептерден, әкімдіктерден және серіктестерден түседі: ластанған күндері ауа тазартқыш пен респираторға сұраныс ең жоғары болады.")

# ---------------------------------------------------------------- 12. Даму жоспары
s = new_slide(LIGHT)
motif(s, "11")
kicker(s, "11 · Жол картасы")
title(s, "Даму жоспары")
road = [("Қазір", "MVP", "7 беттік сайт, Telegram-бот, 12 қала, нақты деректер."),
        ("1-ай", "Ортақ сервер", "Хабарламалар бір базада, аудандар бойынша түтін картасы."),
        ("2–3-ай", "Пилот", "«Қазгидромет» станциялары, Алматыдағы 10 балабақша, орыс тілі."),
        ("4–6-ай", "Қосымша және B2G", "iOS мен Android, әкімдік кабинеті, жеке секторға арзан датчик.")]
hline(s, 0.78, 3.0, 12.733, 3.0, LINE, 2)
for i, (when, h3, t) in enumerate(road):
    x = 0.6 + i * colw
    now = i == 0
    box(s, x, 2.82, 0.36, 0.36, GOLD_D if now else WHITE, None if now else GOLD_D, MSO_SHAPE.OVAL, lw=2)
    text(s, x, 2.25, 2.8, 0.4, [P(R(when.upper(), NUM, 16, GOLD_D, bold=True, spc=2))])
    text(s, x, 3.45, 2.8, 0.45, [P(R(h3, HEAD, 22, INK))])
    text(s, x, 3.95, 2.7, 1.3, [P(R(t, BODY, 15, MUTED), line=1.08)])
box(s, 0.6, 5.6, 12.133, 0.9, TINT, None, MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.12)
text(s, 0.95, 5.6, 11.5, 0.9, [P(R("MVP қазірдің өзінде жұмыс істейді: сайт пен бот нақты деректермен ашық тұр.", HEAD, 19, INK, italic=True))], "middle")
footer(s, 12)
notes(s, "MVP қазірдің өзінде жұмыс істейді. Бір айда хабарламаларды бір серверге жинаймыз, екі-үш айда нақты станцияларды қосып, балабақшалармен пилот бастаймыз, ал жарты жылда мобильді қосымша мен әкімдікке арналған кабинет шығады.")

# ---------------------------------------------------------------- 13. Пилот мақсаты
s = new_slide(GOLD_BG)
kicker(s, "12 · Пилот мақсаты", GOLD_INK)
title(s, "Алматыда бір қыста")
goals = [("5 000", "белсенді пайдаланушы сайт пен ботта"), ("1 000", "түтін көзі туралы халықтық хабарлама"), ("10", "ақылы жазылымы бар балабақша")]
gw = (12.133 - 0.66) / 3
for i, (n, t) in enumerate(goals):
    x = 0.6 + i * (gw + 0.33)
    if i:
        hline(s, x - 0.17, 2.3, x - 0.17, 4.6, "B8935A", 1)
    text(s, x + (0.2 if i else 0), 2.2, gw - 0.3, 1.3, [P(R(n, NUM, 72, INK, bold=True))])
    text(s, x + (0.2 if i else 0), 3.6, gw - 0.5, 0.9, [P(R(t, BODY, 18, GOLD_INK), line=1.05)])
text(s, 0.6, 5.3, 11.6, 1.2, [P(R("Бұл — мақсат, әзірге нәтиже емес. Үш сан идеяның жұмыс істейтінін дәлелдейді: адамдарға керек, олар қатысады және ол үшін төлейді.", HEAD, 20, INK, italic=True), line=1.05)])
footer(s, 13, GOLD_INK, GOLD_INK)
notes(s, "Пилоттың мақсаты — бір қыста үш нәрсені дәлелдеу: адамдар қызметті қолданады, түтін туралы хабарлайды және ұйымдар ол үшін ақы төлейді.")

# ---------------------------------------------------------------- 14. Қорытынды
s = new_slide(DARK, "sunrise.jpg")
LOGOS.append(dict(slide=14, x=0.75, y=0.7, d=1.0))
kicker(s, "Рақмет!", GOLD_L, y=3.0)
text(s, 0.6, 3.3, 8.2, 1.9, [P(R("Таза ауаны бірге құрайық", HEAD, 54, ON_DARK), line=0.95)])
px = 0.6
for lab, wdt in [("Ауаны тексеріңіз", 2.3), ("Түтін туралы хабарлаңыз", 3.0), ("Ботқа жазылыңыз", 2.4)]:
    pl = box(s, px, 5.45, wdt, 0.52, None, GOLD_L, MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.5, lw=1.25)
    fill_tf(pl.text_frame, [P(R(lab, BODY, 14, ON_DARK), align="c")], "middle")
    px += wdt + 0.2
text(s, 0.6, 6.95, 6, 0.3, [P(R("ТАЗААУА · ТАЗА АУА — ТАЗА БОЛАШАҚ", NUM, 10, MUTED_D, bold=True, spc=3))])
notes(s, "Рақмет! Таза ауа — бәрімізге ортақ іс. Сайтта ауаны тексеріңіз, көрген түтінді белгілеңіз және ботқа жазылыңыз. Сұрақтарыңызға жауап беруге дайынбыз.")

prs.core_properties.title = "ТазаАуа — презентация"
prs.save(OUT)
with open(os.path.join(HERE, "logo_spots.json"), "w", encoding="utf-8") as f:
    json.dump(LOGOS, f)
print("saved", OUT, "slides:", len(prs.slides))
