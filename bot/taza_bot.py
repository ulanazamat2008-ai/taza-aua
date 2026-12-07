"""ТазаАуа — Telegram-бот о качестве воздуха в городах Казахстана (на казахском языке).

Работает без сторонних библиотек (только стандартный Python 3.9+).
Токен бота берётся из переменной окружения TAZA_BOT_TOKEN
или из файла token.txt рядом с этим скриптом.
"""

import datetime
import html
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
DATA_FILE = os.path.join(HERE, "data.json")

CHECK_EVERY_SEC = 15 * 60      # как часто проверять смог для уведомлений
AIR_CACHE_SEC = 10 * 60        # как долго держать данные о воздухе в кэше
DIGEST_HOUR = 7                # утренняя сводка с 07:00 по местному времени
WHO_DAILY = 15

CITIES = [
    ("Алматы", 43.238, 76.889),
    ("Астана", 51.169, 71.449),
    ("Шымкент", 42.341, 69.590),
    ("Қарағанды", 49.806, 73.085),
    ("Теміртау", 50.054, 72.964),
    ("Өскемен", 49.948, 82.628),
    ("Павлодар", 52.287, 76.967),
    ("Семей", 50.411, 80.227),
    ("Ақтөбе", 50.283, 57.167),
    ("Атырау", 47.094, 51.924),
    ("Қостанай", 53.214, 63.624),
    ("Тараз", 42.900, 71.367),
]

# Шкала US EPA для PM2.5 (2024), мкг/м³
LEVELS = [
    (9.0, "good", "🟢", "Жақсы"),
    (35.4, "moderate", "🟡", "Орташа"),
    (55.4, "sensitive", "🟠", "Сезімтал топтарға зиянды"),
    (125.4, "unhealthy", "🔴", "Зиянды"),
    (225.4, "very", "🟣", "Өте зиянды"),
    (float("inf"), "hazard", "🟤", "Қауіпті"),
]
ALERT_FROM = 2  # уведомлять, начиная с уровня «вреден для чувствительных»

PROFILES = [
    ("all", "Барлығы"),
    ("kids", "Балалар"),
    ("asthma", "Демікпе / аллергия"),
    ("sport", "Далада спорт"),
    ("preg", "Жүкті әйелдер / егде жастағылар"),
]

ADVICE = {
    "good": {
        "all": ["Пәтерді желдетуге тамаша сәт.", "Далада серуендеу мен спортқа шектеу жоқ."],
        "kids": ["Қалағаныңызша серуендей беріңіз.", "Арбамен серуендеуге қолайлы уақыт."],
        "asthma": ["Ауа таза, әдеттегідей серуендеуге болады.", "Ингаляторды әдеттегідей жаныңызда ұстаңыз."],
        "sport": ["Жүгіруге немесе жаттығуға тамаша жағдай."],
        "preg": ["Серуендеуге шектеу жоқ, бөлмелерді желдетіңіз."],
    },
    "moderate": {
        "all": ["Көпшілік әдеттегідей серуендей алады.", "Қысқа желдетіңіз, 10–15 минут."],
        "kids": ["Серуендеуге болады, бірақ көлігі көп жолдардан аулақ болыңыз.",
                 "Трассадан алыс балалар алаңын таңдаңыз."],
        "asthma": ["Даладағы ұзақ жүктемені азайтыңыз.", "Жөтел немесе ентігу пайда болса, үйге қайтыңыз."],
        "sport": ["Жаттығуға болады, бірақ жол жиегін емес, саябақты таңдаңыз."],
        "preg": ["Жолдан алыс саябақтарда серуендеңіз."],
    },
    "sensitive": {
        "all": ["Терезелерді жабық ұстаған дұрыс.", "Ауа тазартқышыңыз болса, қосыңыз."],
        "kids": ["Серуенді 30–40 минутқа дейін қысқартыңыз.", "Белсенді ойындарды бөлме ішіне көшірген дұрыс."],
        "asthma": ["Далада FFP2/KN95 респираторын киіңіз.",
                   "Ингалятор әрдайым жаныңызда болсын, ұзақ серуенді кейінге қалдырыңыз."],
        "sport": ["Қарқынды жаттығуды залға көшіріңіз."],
        "preg": ["Тек қажет болғанда шығыңыз, респиратормен шыққан дұрыс."],
    },
    "unhealthy": {
        "all": ["Далада болу уақытын шектеңіз, FFP2/KN95 респираторын киіңіз.",
                "Терезелерді жабыңыз, ауа тазартқышты қосыңыз."],
        "kids": ["Серуенді тоқтатқан немесе 15 минутқа дейін қысқартқан жөн.",
                 "Балабақшаларда ойындар тек бөлме ішінде."],
        "asthma": ["Үйде болыңыз, терезелерді жабық ұстаңыз.", "Жағдайыңыз нашарласа, дәрігерге қаралыңыз."],
        "sport": ["Тек зал. Қазір далада жаттығу зиянды."],
        "preg": ["Ауа тазартқышы бар бөлмеде болыңыз."],
    },
    "very": {
        "all": ["Аса қажет болмаса, далаға шықпаңыз.",
                "Далада тек FFP2/KN95 немесе одан жоғары респиратор киіңіз."],
        "kids": ["Балалар бөлме ішінде болуы керек."],
        "asthma": ["Үйде болыңыз. Ентігу болса, 103-ке хабарласыңыз."],
        "sport": ["Даладағы кез келген жүктемені тоқтатыңыз."],
        "preg": ["Үйде болыңыз, денсаулығыңызды бақылаңыз."],
    },
    "hazard": {
        "all": ["Қауіпті деңгей: бөлме ішінде болыңыз.", "Жағдайыңыз нашарласа, 103-ке хабарласыңыз."],
        "kids": ["Балалар тек бөлме ішінде."],
        "asthma": ["Үйде болыңыз. Ентігу болса, 103-ке хабарласыңыз."],
        "sport": ["Кез келген жүктемені тоқтатыңыз."],
        "preg": ["Үйде болыңыз, жағдайыңыз нашарласа, 103-ке хабарласыңыз."],
    },
}

REPORT_TYPES = [
    "Көмір пеші / мұржадан түтін",
    "Қоқыс немесе жапырақ өртеу",
    "Түтіндеген көлік",
    "Кәсіпорын / ЖЭО шығарындысы",
    "Басқа",
]

BTN_NOW = "🌫 Қазір"
BTN_BEST = "🚶 Қашан серуендеу"
BTN_FORECAST = "📈 Болжам"
BTN_TOP = "🏙 Рейтинг"
BTN_REPORT = "📍 Түтін туралы хабарлау"
BTN_SETTINGS = "⚙️ Баптаулар"
MAIN_BUTTONS = (BTN_NOW, BTN_BEST, BTN_FORECAST, BTN_TOP, BTN_REPORT, BTN_SETTINGS)
MAIN_KEYBOARD = {
    "keyboard": [[BTN_NOW, BTN_BEST], [BTN_FORECAST, BTN_TOP], [BTN_REPORT, BTN_SETTINGS]],
    "resize_keyboard": True,
}


# ---------- Уровни и расчёты ----------

def level_index(pm):
    for i, lv in enumerate(LEVELS):
        if pm <= lv[0]:
            return i
    return len(LEVELS) - 1


def level(pm):
    return LEVELS[level_index(pm)]


def fmt(v):
    return "—" if v is None else f"{v:.1f}".rstrip("0").rstrip(".")


def current_index(d):
    t = d["current"]["time"][:13] + ":00"
    try:
        return d["hourly"]["time"].index(t)
    except ValueError:
        return 0


def day_label(t, today):
    day = t[:10]
    if day == today:
        return "бүгін"
    y, m, dd = map(int, today.split("-"))
    tomorrow = (datetime.date(y, m, dd) + datetime.timedelta(days=1)).isoformat()
    return "ертең" if day == tomorrow else "бүрсігүні"


def best_and_worst(d, hours=36):
    """Лучшее 2-часовое окно днём (07–22) и пиковый час в ближайшие `hours` часов."""
    start = current_index(d)
    pm = d["hourly"]["pm2_5"]
    t = d["hourly"]["time"]
    end = min(len(pm), start + hours)
    best = worst = None
    for i in range(start, end - 1):
        if pm[i] is None or pm[i + 1] is None:
            continue
        h = int(t[i][11:13])
        avg = (pm[i] + pm[i + 1]) / 2
        if 7 <= h <= 20 and (best is None or avg < best[1]):
            best = (i, avg)
        if worst is None or pm[i] > worst[1]:
            worst = (i, pm[i])
    return best, worst


# ---------- Данные о воздухе ----------

_air_cache = {"at": 0, "data": None}


def http_json(url, payload=None, timeout=40):
    data = None
    headers = {"User-Agent": "TazaAuaBot/1.0"}
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def fetch_air(force=False):
    if not force and _air_cache["data"] and time.time() - _air_cache["at"] < AIR_CACHE_SEC:
        return _air_cache["data"]
    q = urllib.parse.urlencode({
        "latitude": ",".join(str(c[1]) for c in CITIES),
        "longitude": ",".join(str(c[2]) for c in CITIES),
        "current": "pm2_5,pm10,nitrogen_dioxide,us_aqi",
        "hourly": "pm2_5",
        "forecast_days": 3,
        "timezone": "auto",
    })
    data = http_json("https://air-quality-api.open-meteo.com/v1/air-quality?" + q)
    if isinstance(data, dict):
        data = [data]
    _air_cache.update(at=time.time(), data=data)
    return data


# ---------- Тексты сообщений ----------

def text_now(d, city_idx, profile):
    pm = d["current"]["pm2_5"]
    _, key, emoji, label = level(pm)
    times = pm / WHO_DAILY
    who = f"ДДСҰ нормасынан {times:.1f} есе жоғары" if times > 1 else "ДДСҰ нормасы шегінде"
    advice = ADVICE[key].get(profile) or ADVICE[key]["all"]
    prof_name = dict(PROFILES)[profile]
    lines = [
        f"{emoji} <b>{CITIES[city_idx][0]}: {label.lower()}</b>",
        f"PM2.5: <b>{fmt(pm)} мкг/м³</b> ({who})",
        f"PM10: {fmt(d['current'].get('pm10'))} · NO₂: {fmt(d['current'].get('nitrogen_dioxide'))} · "
        f"US AQI: {fmt(d['current'].get('us_aqi'))} · {d['current']['time'][11:16]} бойынша",
        "",
        f"<b>Кеңестер ({prof_name.lower()}):</b>",
    ]
    lines += [f"• {a}" for a in advice]
    return "\n".join(lines)


def text_best(d, city_idx):
    best, worst = best_and_worst(d)
    t = d["hourly"]["time"]
    today = d["current"]["time"][:10]
    out = [f"<b>{CITIES[city_idx][0]}</b>"]
    if best:
        i, avg = best
        h2 = f"{int(t[i][11:13]) + 2:02d}:00"
        _, _, emoji, label = level(avg)
        out.append(f"🚶 Серуендеу мен желдетуге ең қолайлы уақыт: <b>{day_label(t[i], today)}, "
                   f"{t[i][11:16]}–{h2}</b>\n{emoji} орташа есеппен {fmt(avg)} мкг/м³, {label.lower()}")
    else:
        out.append("🚶 Алдағы сағаттарда күндізгі (07:00–22:00) қолайлы уақыт жоқ.")
    if worst:
        i, v = worst
        _, _, emoji, label = level(v)
        out.append(f"🚫 Ластанудың шыңы: <b>{day_label(t[i], today)}, {t[i][11:16]}</b>\n"
                   f"{emoji} {fmt(v)} мкг/м³, {label.lower()}. Бұл уақытта терезелерді жабық ұстаңыз.")
    return "\n\n".join(out)


def text_forecast(d, city_idx):
    start = current_index(d)
    t = d["hourly"]["time"]
    pm = d["hourly"]["pm2_5"]
    today = d["current"]["time"][:10]
    rows = [f"📈 <b>{CITIES[city_idx][0]}: тәуліктік PM2.5 болжамы</b>, мкг/м³"]
    last_day = None
    for i in range(start, min(len(pm), start + 25), 3):
        if pm[i] is None:
            continue
        _, _, emoji, _ = level(pm[i])
        bar = "▮" * max(1, min(15, round(pm[i] / 5)))
        day = day_label(t[i], today)
        if day != last_day:
            rows.append(f"<b>{day.capitalize()}</b>")
            last_day = day
        rows.append(f"{emoji} {t[i][11:16]}  <code>{fmt(pm[i]):>5}</code> {bar}")
    rows.append(f"\nДДСҰ нормасы: тәулігіне орташа {WHO_DAILY} мкг/м³.")
    return "\n".join(rows)


def text_top(data, city_idx):
    order = sorted(range(len(CITIES)), key=lambda i: -data[i]["current"]["pm2_5"])
    rows = ["🏙 <b>Қалалар рейтингі: қазіргі PM2.5</b>", ""]
    for n, i in enumerate(order, 1):
        pm = data[i]["current"]["pm2_5"]
        name = CITIES[i][0]
        if i == city_idx:
            name = f"<b>{name}</b>"
        rows.append(f"{n}. {level(pm)[2]} {name}: {fmt(pm)}")
    return "\n".join(rows)


def text_stats(reports, city_idx):
    city = CITIES[city_idx][0]
    mine = [r for r in reports if r["city"] == city]
    if not mine:
        return f"📍 {city} қаласында әзірге түтін туралы хабарлама жоқ. Бірінші болыңыз: /report"
    by_type, by_place = {}, {}
    for r in mine:
        by_type[r["type"]] = by_type.get(r["type"], 0) + 1
        key = r["place"].strip().lower()
        by_place[key] = by_place.get(key, 0) + 1
    rows = [f"📍 <b>Түтін туралы хабарламалар: {city}</b> (барлығы {len(mine)})", "", "<b>Түрі бойынша:</b>"]
    rows += [f"• {html.escape(k)}: {v}" for k, v in sorted(by_type.items(), key=lambda x: -x[1])]
    rows += ["", "<b>Жиі белгіленетін орындар:</b>"]
    rows += [f"• {html.escape(k)}: {v}" for k, v in sorted(by_place.items(), key=lambda x: -x[1])[:5]]
    return "\n".join(rows)


HELP = (
    "<b>ТазаАуа</b> қандай ауамен тыныс алып жүргеніңізді және далаға қашан шыққан қауіпсіз екенін айтады.\n\n"
    "/now — қазіргі ауа және кеңестер\n"
    "/best — қашан серуендеп, желдету керек\n"
    "/forecast — тәуліктік болжам\n"
    "/top — қалалар рейтингі\n"
    "/report — түтін көзі туралы хабарлау\n"
    "/stats — қала бойынша хабарламалар жиынтығы\n"
    "/city — қаланы ауыстыру\n"
    "/profile — кеңестер кімге арналған (балалар, демікпе…)\n"
    "/alerts — хабарландыруларды қосу немесе өшіру\n\n"
    "Хабарландырулар: таңертеңгі шолу (07:00-ден бастап) және ластану зиянды деңгейге жеткендегі ескерту.\n"
    "Деректер: Open-Meteo (CAMS моделі). Кеңестер жалпы сипатта және дәрігердің кеңесін алмастырмайды."
)


# ---------- Хранилище ----------

def load_db():
    try:
        with open(DATA_FILE, encoding="utf-8") as f:
            db = json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        db = {}
    db.setdefault("users", {})
    db.setdefault("reports", [])
    db.setdefault("offset", 0)
    return db


def save_db(db):
    tmp = DATA_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(db, f, ensure_ascii=False, indent=1)
    os.replace(tmp, DATA_FILE)


def get_user(db, chat_id):
    u = db["users"].setdefault(str(chat_id), {})
    u.setdefault("city", None)
    u.setdefault("profile", "all")
    u.setdefault("alerts", True)
    u.setdefault("last_level", None)
    u.setdefault("last_digest", "")
    u.setdefault("pending", None)
    return u


# ---------- Telegram ----------

class Telegram:
    def __init__(self, token):
        self.base = f"https://api.telegram.org/bot{token}/"

    def call(self, method, **params):
        try:
            res = http_json(self.base + method, params, timeout=60)
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", "replace")
            try:
                return json.loads(body)
            except json.JSONDecodeError:
                return {"ok": False, "error_code": e.code, "description": body}
        return res

    def send(self, chat_id, text, markup=None):
        params = {"chat_id": chat_id, "text": text, "parse_mode": "HTML",
                  "disable_web_page_preview": True}
        if markup:
            params["reply_markup"] = markup
        return self.call("sendMessage", **params)


def city_keyboard():
    rows, row = [], []
    for i, c in enumerate(CITIES):
        row.append({"text": c[0], "callback_data": f"city:{i}"})
        if len(row) == 3:
            rows.append(row)
            row = []
    if row:
        rows.append(row)
    return {"inline_keyboard": rows}


def profile_keyboard(current):
    return {"inline_keyboard": [[{
        "text": ("✅ " if k == current else "") + name, "callback_data": f"prof:{k}"}]
        for k, name in PROFILES]}


def report_keyboard():
    return {"inline_keyboard": [[{"text": t, "callback_data": f"rep:{i}"}]
                                for i, t in enumerate(REPORT_TYPES)]}


def settings_keyboard(u):
    alerts = "🔔 Хабарландырулар: қосулы" if u["alerts"] else "🔕 Хабарландырулар: өшірулі"
    return {"inline_keyboard": [
        [{"text": "🏙 Қаланы ауыстыру", "callback_data": "menu:city"}],
        [{"text": "👤 Кеңестер кімге", "callback_data": "menu:profile"}],
        [{"text": alerts, "callback_data": "menu:alerts"}],
    ]}


# ---------- Логика бота ----------

class Bot:
    def __init__(self, tg, db, air=fetch_air):
        self.tg = tg
        self.db = db
        self.air = air

    def air_for(self, city_idx):
        return self.air()[city_idx]

    def need_city(self, chat_id, u):
        if u["city"] is None:
            self.tg.send(chat_id, "Алдымен қалаңызды таңдаңыз:", city_keyboard())
            return True
        return False

    def safe(self, chat_id, fn):
        try:
            fn()
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            print("Ошибка сети:", e)
            self.tg.send(chat_id, "Ауа туралы деректерді жүктеу мүмкін болмады. Бір минуттан кейін қайталап көріңіз.")

    def handle_update(self, upd):
        if "callback_query" in upd:
            self.handle_callback(upd["callback_query"])
        elif "message" in upd and "text" in upd["message"]:
            self.handle_text(upd["message"])
        save_db(self.db)

    def handle_text(self, msg):
        chat_id = msg["chat"]["id"]
        text = msg["text"].strip()
        u = get_user(self.db, chat_id)
        cmd = text.split()[0].split("@")[0].lower() if text.startswith("/") else None

        # Ждём от пользователя место для сообщения о дыме
        if u["pending"] is not None and cmd is None and text not in MAIN_BUTTONS:
            self.finish_report(chat_id, u, text)
            return
        if cmd == "/cancel":
            u["pending"] = None
            self.tg.send(chat_id, "Бас тартылды.", MAIN_KEYBOARD)
            return
        u["pending"] = None

        if cmd == "/start":
            self.tg.send(chat_id, "Сәлем! Мен — <b>ТазаАуа</b>. Қандай ауамен тыныс алып жүргеніңізді "
                                  "көрсетемін және қашан серуендеп, желдеткен қауіпсіз екенін айтамын.",
                         MAIN_KEYBOARD)
            self.tg.send(chat_id, "Қалаңызды таңдаңыз:", city_keyboard())
        elif cmd == "/help":
            self.tg.send(chat_id, HELP, MAIN_KEYBOARD)
        elif cmd == "/city":
            self.tg.send(chat_id, "Қаланы таңдаңыз:", city_keyboard())
        elif cmd == "/profile":
            self.tg.send(chat_id, "Кеңестерді кімге арнап берейін?", profile_keyboard(u["profile"]))
        elif cmd == "/alerts":
            self.toggle_alerts(chat_id, u)
        elif cmd == "/now" or text == BTN_NOW:
            if not self.need_city(chat_id, u):
                self.safe(chat_id, lambda: self.tg.send(
                    chat_id, text_now(self.air_for(u["city"]), u["city"], u["profile"])))
        elif cmd == "/best" or text == BTN_BEST:
            if not self.need_city(chat_id, u):
                self.safe(chat_id, lambda: self.tg.send(chat_id, text_best(self.air_for(u["city"]), u["city"])))
        elif cmd == "/forecast" or text == BTN_FORECAST:
            if not self.need_city(chat_id, u):
                self.safe(chat_id, lambda: self.tg.send(
                    chat_id, text_forecast(self.air_for(u["city"]), u["city"])))
        elif cmd == "/top" or text == BTN_TOP:
            self.safe(chat_id, lambda: self.tg.send(chat_id, text_top(self.air(), u["city"])))
        elif cmd == "/report" or text == BTN_REPORT:
            if not self.need_city(chat_id, u):
                self.tg.send(chat_id, "Не көріп тұрсыз?", report_keyboard())
        elif cmd == "/stats":
            if not self.need_city(chat_id, u):
                self.tg.send(chat_id, text_stats(self.db["reports"], u["city"]))
        elif text == BTN_SETTINGS or cmd == "/settings":
            city = CITIES[u["city"]][0] if u["city"] is not None else "таңдалмаған"
            self.tg.send(chat_id, f"Қала: <b>{city}</b>\nКеңестер: <b>{dict(PROFILES)[u['profile']]}</b>",
                         settings_keyboard(u))
        else:
            self.tg.send(chat_id, "Түсінбедім. Төмендегі батырмаларды немесе /help пайдаланыңыз.",
                         MAIN_KEYBOARD)

    def handle_callback(self, cq):
        chat_id = cq["message"]["chat"]["id"]
        u = get_user(self.db, chat_id)
        kind, _, val = cq.get("data", "").partition(":")
        self.tg.call("answerCallbackQuery", callback_query_id=cq["id"])

        if kind == "city" and val.isdigit() and int(val) < len(CITIES):
            u["city"] = int(val)
            u["last_level"] = None
            self.tg.send(chat_id, f"Қала: <b>{CITIES[u['city']][0]}</b>. Таңертеңгі шолуды жіберемін "
                                  "және қатты ластану туралы ескертемін.", MAIN_KEYBOARD)
            self.safe(chat_id, lambda: self.tg.send(
                chat_id, text_now(self.air_for(u["city"]), u["city"], u["profile"])))
        elif kind == "prof" and val in dict(PROFILES):
            u["profile"] = val
            self.tg.send(chat_id, f"Кеңестер мына топқа арналады: <b>{dict(PROFILES)[val]}</b>.")
        elif kind == "rep" and val.isdigit() and int(val) < len(REPORT_TYPES):
            u["pending"] = int(val)
            self.tg.send(chat_id, "Бұл қай жерде? Ауданды, көшені немесе бағдарды жазыңыз.\nБас тарту: /cancel")
        elif kind == "menu":
            if val == "city":
                self.tg.send(chat_id, "Қаланы таңдаңыз:", city_keyboard())
            elif val == "profile":
                self.tg.send(chat_id, "Кеңестерді кімге арнап берейін?", profile_keyboard(u["profile"]))
            elif val == "alerts":
                self.toggle_alerts(chat_id, u)

    def toggle_alerts(self, chat_id, u):
        u["alerts"] = not u["alerts"]
        self.tg.send(chat_id, "🔔 Хабарландырулар қосылды." if u["alerts"] else "🔕 Хабарландырулар өшірілді.")

    def finish_report(self, chat_id, u, place):
        place = place[:80]
        pm = None
        try:
            pm = self.air_for(u["city"])["current"]["pm2_5"]
        except (urllib.error.URLError, TimeoutError, OSError):
            pass
        rtype = REPORT_TYPES[u["pending"]]
        self.db["reports"].append({
            "city": CITIES[u["city"]][0],
            "type": rtype,
            "place": place,
            "pm2_5": pm,
            "at": int(time.time()),
            "user": str(chat_id),
        })
        u["pending"] = None
        n = sum(1 for r in self.db["reports"] if r["city"] == CITIES[u["city"]][0])
        self.tg.send(chat_id, f"Рақмет! Хабарлама жазылды: <b>{html.escape(rtype)}</b>, "
                              f"{html.escape(place)}.\nҚала бойынша барлық хабарлама: {n}. Жиынтық: /stats",
                     MAIN_KEYBOARD)

    # ----- Уведомления -----

    def check_alerts(self):
        data = self.air(force=True)
        for chat_id, u in list(self.db["users"].items()):
            if not u.get("alerts") or u.get("city") is None:
                continue
            d = data[u["city"]]
            pm = d["current"]["pm2_5"]
            lv = level_index(pm)
            hour = int(d["current"]["time"][11:13])
            today = d["current"]["time"][:10]
            res = None

            if DIGEST_HOUR <= hour < DIGEST_HOUR + 4 and u.get("last_digest") != today:
                u["last_digest"] = today
                res = self.tg.send(chat_id, "☀️ <b>Қайырлы таң! Бүгінгі ауа</b>\n\n"
                                   + text_now(d, u["city"], u.get("profile", "all"))
                                   + "\n\n" + text_best(d, u["city"]))
            prev = u.get("last_level")
            if lv >= ALERT_FROM and (prev is None or lv > prev):
                _, key, emoji, label = LEVELS[lv]
                advice = ADVICE[key].get(u.get("profile", "all")) or ADVICE[key]["all"]
                res = self.tg.send(chat_id, f"⚠️ <b>Ластану күшейіп жатыр: {CITIES[u['city']][0]}</b>\n"
                                   f"{emoji} PM2.5 {fmt(pm)} мкг/м³, {label.lower()}.\n\n"
                                   + "\n".join(f"• {a}" for a in advice))
            elif prev is not None and prev >= ALERT_FROM and lv < ALERT_FROM:
                res = self.tg.send(chat_id, f"✅ <b>Ауа жақсарды: {CITIES[u['city']][0]}</b>\n"
                                   f"PM2.5 {fmt(pm)} мкг/м³. Пәтерді желдетуге болады.")
            u["last_level"] = lv

            if res and not res.get("ok") and res.get("error_code") == 403:
                u["alerts"] = False  # пользователь заблокировал бота
        save_db(self.db)


# ---------- Запуск ----------

def read_token():
    token = os.environ.get("TAZA_BOT_TOKEN", "").strip()
    if not token:
        try:
            with open(os.path.join(HERE, "token.txt"), encoding="utf-8") as f:
                token = f.read().strip()
        except FileNotFoundError:
            pass
    return token


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except AttributeError:
        pass
    token = read_token()
    if not token or ":" not in token:
        print("Нет токена бота. Создайте бота у @BotFather в Telegram и вставьте токен "
              "в файл token.txt рядом с taza_bot.py (одна строка).")
        sys.exit(1)

    tg = Telegram(token)
    me = tg.call("getMe")
    if not me.get("ok"):
        print("Telegram не принял токен:", me.get("description"))
        sys.exit(1)
    tg.call("setMyCommands", commands=[
        {"command": "now", "description": "Қазіргі ауа және кеңестер"},
        {"command": "best", "description": "Қашан серуендеп, желдету керек"},
        {"command": "forecast", "description": "Тәуліктік болжам"},
        {"command": "top", "description": "Қалалар рейтингі"},
        {"command": "report", "description": "Түтін көзі туралы хабарлау"},
        {"command": "stats", "description": "Түтін туралы хабарламалар жиынтығы"},
        {"command": "city", "description": "Қаланы ауыстыру"},
        {"command": "profile", "description": "Кеңестер кімге арналған"},
        {"command": "alerts", "description": "Хабарландыруларды қосу/өшіру"},
        {"command": "help", "description": "Көмек"},
    ])
    print(f"Бот @{me['result']['username']} запущен. Остановить: Ctrl+C")

    db = load_db()
    bot = Bot(tg, db)
    last_check = 0
    while True:
        try:
            res = tg.call("getUpdates", offset=db["offset"], timeout=25,
                          allowed_updates=["message", "callback_query"])
            for upd in res.get("result", []):
                db["offset"] = upd["update_id"] + 1
                try:
                    bot.handle_update(upd)
                except Exception as e:  # одна ошибка не должна ронять бота
                    print("Ошибка обработки:", repr(e))
            save_db(db)
            if time.time() - last_check > CHECK_EVERY_SEC:
                last_check = time.time()
                try:
                    bot.check_alerts()
                except Exception as e:
                    print("Ошибка уведомлений:", repr(e))
        except KeyboardInterrupt:
            print("Остановлено.")
            break
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            print("Нет связи, повтор через 5 с:", e)
            time.sleep(5)


if __name__ == "__main__":
    main()
