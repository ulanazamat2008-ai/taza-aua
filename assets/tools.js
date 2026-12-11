/* ТазаАуа — қуатты құралдар: қосымша ретінде орнату (PWA), «Менің қалам» (геолокация),
   ластану туралы ескертулер, ауа картасымен бөлісу, тыныс есептегіші.
   common.js-тен кейін қосылады. */
(function () {
  const CIG_PM = 22; // Berkeley Earth (2015): тәулік бойы 22 мкг/м³ PM2.5 ≈ 1 темекі
  const SITE = "https://ulanazamat2008-ai.github.io/taza-aua/";
  const ALERT_KEY = "taza-alert";
  const THRESHOLDS = [
    [35.4, "Сезімтал топтарға зиянды болғанда (35+)"],
    [55.4, "Зиянды болғанда (55+)"],
    [125.4, "Өте зиянды болғанда (125+)"],
  ];

  const page = document.body.dataset.page || "index.html";
  const usesCity = ["index.html", "monitor.html", "map.html"].includes(page);

  // ---------------- Көмекшілер ----------------
  function h(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  let toastTimer;
  function toast(msg, kind) {
    let t = document.querySelector(".toast");
    if (!t) { t = h("div", "toast"); t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.className = "toast show " + (kind || "");
    t.innerHTML = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 4200);
  }
  function km(a, b, c, d) {
    const R = 6371, r = Math.PI / 180;
    const x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  function nf(n, d) { return Number(n).toFixed(d == null ? 1 : d).replace(".", ","); }
  function next24avg(d) {
    const i = currentIndex(d);
    const arr = d.hourly.pm2_5.slice(i, i + 24).filter((v) => v != null);
    return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : d.current.pm2_5;
  }

  // ---------------- 1. PWA: Service Worker және орнату ----------------
  let swReg = null;
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js").then((r) => { swReg = r; }).catch(() => {});
  }
  let installEvt = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installEvt = e;
    const b = document.querySelector('[data-act="install"]');
    if (b) b.hidden = false;
  });
  window.addEventListener("appinstalled", () => {
    toast("ТазаАуа қосымша ретінде орнатылды ✓", "ok");
    const b = document.querySelector('[data-act="install"]');
    if (b) b.hidden = true;
  });
  const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);

  async function doInstall() {
    if (installEvt) {
      installEvt.prompt();
      await installEvt.userChoice;
      installEvt = null;
    } else if (isIOS) {
      toast("iPhone-да: Safari-дің <b>Бөлісу</b> батырмасын басып, <b>«Басты экранға қосу»</b> таңдаңыз.");
    } else {
      toast("Браузер мәзірінен <b>«Қосымшаны орнату»</b> немесе <b>«Басты экранға қосу»</b> таңдаңыз.");
    }
  }

  // ---------------- 2. Менің қалам ----------------
  function nearestCity() {
    return new Promise((res, rej) => {
      if (!navigator.geolocation) return rej(new Error("no-geo"));
      navigator.geolocation.getCurrentPosition((p) => {
        const { latitude: la, longitude: lo } = p.coords;
        let best = 0, bd = Infinity;
        CITIES.forEach((c, i) => { const dd = km(la, lo, c.lat, c.lon); if (dd < bd) { bd = dd; best = i; } });
        res({ i: best, dist: bd });
      }, rej, { enableHighAccuracy: false, timeout: 12000, maximumAge: 30 * 60 * 1000 });
    });
  }
  async function doGeo(btn) {
    btn && btn.classList.add("busy");
    try {
      const { i, dist } = await nearestCity();
      setCityIdx(i);
      toast(`Сізге ең жақын қала: <b>${CITIES[i].name}</b> (${Math.round(dist)} км)`, "ok");
      if (usesCity) setTimeout(() => { location.href = `${page}?city=${i}`; }, 900);
    } catch (e) {
      toast(e && e.code === 1
        ? "Орналасқан жерге рұқсат берілмеді. Қаланы тізімнен таңдаңыз."
        : "Орналасқан жерді анықтау мүмкін болмады.", "bad");
    } finally {
      btn && btn.classList.remove("busy");
    }
  }

  // ---------------- 3. Ескертулер ----------------
  function alertCfg() { return store(ALERT_KEY) || { on: false, city: getCityIdx(), th: 35.4, last: "" }; }
  async function saveCfg(cfg) {
    store(ALERT_KEY, cfg);
    // Service Worker фонда тексеруі үшін баптауларды Cache-ке де жазамыз
    try {
      const c = await caches.open("taza-settings");
      await c.put("settings.json", new Response(JSON.stringify(cfg), { headers: { "Content-Type": "application/json" } }));
    } catch (e) { /* ignore */ }
    if (cfg.on && swReg && "periodicSync" in swReg) {
      try { await swReg.periodicSync.register("taza-air", { minInterval: 60 * 60 * 1000 }); } catch (e) { /* ignore */ }
    }
  }
  async function notify(title, body) {
    const opts = { body, icon: "assets/icon-192.png", badge: "assets/icon-192.png", tag: "taza-air", lang: "kk" };
    try {
      const reg = swReg || (navigator.serviceWorker && await navigator.serviceWorker.getRegistration());
      if (reg) return reg.showNotification(title, opts);
    } catch (e) { /* fall through */ }
    try { new Notification(title, opts); } catch (e) { /* ignore */ }
  }
  async function checkAlert(force) {
    const cfg = alertCfg();
    if (!cfg.on || !("Notification" in window) || Notification.permission !== "granted") return;
    try {
      const data = await loadAir();
      const d = data[cfg.city];
      const pm = d.current.pm2_5;
      const stamp = d.current.time.slice(0, 13) + "|" + cfg.city;
      if ((pm > cfg.th && cfg.last !== stamp) || force) {
        const lv = levelOf(pm);
        await notify(`${CITIES[cfg.city].name}: ${lv.label.toLowerCase()}`,
          `PM2.5 ${fmt(pm)} мкг/м³ — ДДСҰ нормасынан ${nf(pm / WHO_DAILY)} есе жоғары. Ең қолайлы уақыт: ${bestLabel(d)}.`);
        if (!force) { cfg.last = stamp; store(ALERT_KEY, cfg); }
      }
    } catch (e) { /* желі жоқ */ }
  }

  function alertPanel() {
    const cfg = alertCfg();
    const supported = "Notification" in window;
    const p = h("div", "tool-panel");
    p.innerHTML = `
      <h3>Ластану туралы <em>ескерту</em></h3>
      ${supported ? "" : `<p class="err">Бұл браузер хабарландыруды қолдамайды. Telegram-бот арқылы ескерту алыңыз.</p>`}
      <label>Қала<select data-k="city">${CITIES.map((c, i) => `<option value="${i}" ${i === cfg.city ? "selected" : ""}>${c.name}</option>`).join("")}</select></label>
      <label>Қашан хабарлау<select data-k="th">${THRESHOLDS.map(([v, t]) => `<option value="${v}" ${v === cfg.th ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      <div class="tp-row">
        <button class="btn btn-gold btn-sm" type="button" data-k="on">${cfg.on ? "Ескертуді өшіру" : "Ескертуді қосу"}</button>
        <button class="btn btn-sm" type="button" data-k="test">Сынап көру</button>
      </div>
      <p class="sub">Сайт не орнатылған қосымша ашық тұрғанда әр 15 минут сайын тексереді. Android-тағы орнатылған қосымшада фонда да тексеруі мүмкін.</p>`;
    const city = p.querySelector('[data-k="city"]');
    const th = p.querySelector('[data-k="th"]');
    const onBtn = p.querySelector('[data-k="on"]');
    const upd = () => { const c = alertCfg(); c.city = +city.value; c.th = +th.value; c.last = ""; saveCfg(c); };
    city.onchange = upd; th.onchange = upd;
    onBtn.onclick = async () => {
      const c = alertCfg();
      c.city = +city.value; c.th = +th.value;
      if (!c.on) {
        if (!supported) return;
        const perm = await Notification.requestPermission();
        if (perm !== "granted") { toast("Хабарландыруға рұқсат берілмеді.", "bad"); return; }
        c.on = true; c.last = "";
        await saveCfg(c);
        toast(`Ескерту қосылды: <b>${CITIES[c.city].name}</b>`, "ok");
        checkAlert();
      } else {
        c.on = false;
        await saveCfg(c);
        toast("Ескерту өшірілді.");
      }
      onBtn.textContent = c.on ? "Ескертуді өшіру" : "Ескертуді қосу";
      syncDock();
    };
    p.querySelector('[data-k="test"]').onclick = async () => {
      if (!supported) return;
      if (Notification.permission !== "granted") {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") { toast("Хабарландыруға рұқсат берілмеді.", "bad"); return; }
      }
      const c = alertCfg(); c.city = +city.value; store(ALERT_KEY, c);
      const was = c.on; c.on = true; store(ALERT_KEY, c);
      await checkAlert(true);
      c.on = was; store(ALERT_KEY, c);
    };
    return p;
  }

  // ---------------- 4. Бөлісу: ауа картасы (PNG) ----------------
  async function shareCard(i) {
    const data = await loadAir();
    const d = data[i];
    const pm = d.current.pm2_5;
    const lv = levelOf(pm);
    const W = 1080, H = 1350;
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d");
    try { await document.fonts.load('300 200px "Cormorant Garamond"'); await document.fonts.load('600 40px Inter'); } catch (e) { /* ignore */ }
    const serif = '"Cormorant Garamond", Georgia, serif', sans = 'Inter, "Segoe UI", sans-serif';

    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#0f0b09"); bg.addColorStop(0.55, "#2b1e16"); bg.addColorStop(1, mixHex("#7a5436", lv.color, 0.35));
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const glow = g.createRadialGradient(W * 0.72, 470, 0, W * 0.72, 470, 640);
    glow.addColorStop(0, "rgba(246,211,160,.45)"); glow.addColorStop(1, "rgba(246,211,160,0)");
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    // Таулар
    const ridge = (base, amp, col, seed) => {
      g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W; x += 12) g.lineTo(x, base - amp * (0.5 + 0.5 * Math.sin(x / 90 + seed) * Math.cos(x / 37 + seed * 2)));
      g.lineTo(W, H); g.closePath(); g.fillStyle = col; g.fill();
    };
    ridge(1010, 140, "rgba(63,45,34,.9)", 1); ridge(1120, 100, "rgba(42,30,23,.95)", 3); ridge(1230, 70, "#18120e", 5);
    // Түтін
    g.fillStyle = mixHex("#c2ab8d", lv.color, 0.3);
    for (let k = 0; k < 26; k++) {
      g.globalAlpha = Math.min(0.18, pm / 900);
      g.beginPath(); g.ellipse((k * 137) % W, 900 + (k * 53) % 300, 220, 70, 0, 0, 6.283); g.fill();
    }
    g.globalAlpha = 1;
    // Рамка
    g.strokeStyle = "rgba(229,200,151,.35)"; g.lineWidth = 2; g.strokeRect(40, 40, W - 80, H - 80);

    g.fillStyle = "#e5c897"; g.font = `600 30px ${sans}`;
    g.letterSpacing = "8px";
    g.fillText("ТАЗААУА · АУА САПАСЫ", 96, 150);
    g.letterSpacing = "0px";
    g.fillStyle = "#f3ece2"; g.font = `400 120px ${serif}`;
    g.fillText(CITIES[i].name.toUpperCase(), 92, 300);
    g.font = `300 340px ${serif}`; g.fillStyle = "#f3ece2";
    const num = String(Math.round(pm));
    g.fillText(num, 80, 640);
    const nw = g.measureText(num).width;
    g.font = `500 34px ${sans}`; g.fillStyle = "#b5a795";
    g.fillText("PM2.5", 110 + nw, 520); g.fillText("мкг/м³", 110 + nw, 566);
    g.fillStyle = lv.color; g.font = `italic 400 76px ${serif}`;
    g.fillText(lv.label, 96, 760, W - 190);
    g.fillStyle = "#e9dfd2"; g.font = `400 36px ${sans}`;
    const times = pm / WHO_DAILY;
    g.fillText(times > 1 ? `ДДСҰ нормасынан ${nf(times)} есе жоғары` : "ДДСҰ нормасы шегінде", 96, 840);
    const cig = next24avg(d) / CIG_PM;
    g.fillText(`Тәулік тынысы ≈ ${nf(cig)} темекі`, 96, 896);
    g.fillStyle = "#b5a795"; g.font = `400 28px ${sans}`;
    g.fillText(`${d.current.time.slice(0, 10).split("-").reverse().join(".")} · ${d.current.time.slice(11, 16)} · Copernicus CAMS`, 96, H - 150);
    g.fillStyle = "#e5c897"; g.font = `600 28px ${sans}`;
    g.fillText(SITE.replace("https://", ""), 96, H - 100);

    const blob = await new Promise((r) => c.toBlob(r, "image/png"));
    const file = new File([blob], `TazaAua-${CITIES[i].name}.png`, { type: "image/png" });
    return { blob, file, url: URL.createObjectURL(blob), text: `${CITIES[i].name}: PM2.5 ${fmt(pm)} мкг/м³ — ${lv.label.toLowerCase()}. ${SITE}monitor.html?city=${i}` };
  }

  function sharePanel() {
    const p = h("div", "tool-panel");
    const i = getCityIdx();
    p.innerHTML = `<h3>Ауамен <em>бөлісу</em></h3>
      <label>Қала<select data-k="city">${CITIES.map((c, k) => `<option value="${k}" ${k === i ? "selected" : ""}>${c.name}</option>`).join("")}</select></label>
      <div class="share-prev"><p class="loading">Сурет дайындалуда…</p></div>
      <div class="tp-row">
        <button class="btn btn-gold btn-sm" type="button" data-k="share">Бөлісу</button>
        <a class="btn btn-sm" data-k="dl" download>Жүктеу</a>
        <button class="btn btn-sm" type="button" data-k="copy">Сілтеме</button>
      </div>`;
    let cur = null;
    const sel = p.querySelector('[data-k="city"]');
    const prev = p.querySelector(".share-prev");
    const dl = p.querySelector('[data-k="dl"]');
    const build = async () => {
      prev.innerHTML = `<p class="loading">Сурет дайындалуда…</p>`;
      try {
        cur = await shareCard(+sel.value);
        prev.innerHTML = `<img src="${cur.url}" alt="${esc(cur.text)}">`;
        dl.href = cur.url; dl.download = cur.file.name;
      } catch (e) { prev.innerHTML = airError(e); }
    };
    sel.onchange = build;
    build();
    p.querySelector('[data-k="share"]').onclick = async () => {
      if (!cur) return;
      try {
        if (navigator.canShare && navigator.canShare({ files: [cur.file] })) {
          await navigator.share({ files: [cur.file], text: cur.text, title: "ТазаАуа" });
        } else if (navigator.share) {
          await navigator.share({ text: cur.text, title: "ТазаАуа", url: SITE });
        } else {
          dl.click();
        }
      } catch (e) { /* бас тартты */ }
    };
    p.querySelector('[data-k="copy"]').onclick = async () => {
      if (!cur) return;
      try { await navigator.clipboard.writeText(cur.text); toast("Сілтеме көшірілді ✓", "ok"); }
      catch (e) { toast("Көшіру мүмкін болмады.", "bad"); }
    };
    return p;
  }

  // ---------------- 5. Тыныс: темекі баламасы ----------------
  function cigIcons(n) {
    const full = Math.min(10, Math.floor(n));
    const part = Math.min(1, n - full);
    let s = "";
    for (let k = 0; k < full; k++) s += `<i class="cig"><b style="width:100%"></b></i>`;
    if (full < 10 && part > 0.05) s += `<i class="cig"><b style="width:${Math.round(part * 100)}%"></b></i>`;
    return s || `<i class="cig"><b style="width:3%"></b></i>`;
  }
  function breath(el, d, name) {
    if (!el || !d) return;
    const avg = next24avg(d);
    const cig = avg / CIG_PM;
    const year = cig * 120; // қыс маусымы ≈ 120 күн
    el.innerHTML = `
      <h2 class="eyebrow">Тыныстың бағасы · келесі 24 сағат</h2>
      <div class="breath">
        <div class="breath-num"><b data-count="${nf(cig)}">${nf(cig)}</b><span>темекі<br>тәулігіне</span></div>
        <div>
          <div class="cigs" aria-hidden="true">${cigIcons(cig)}</div>
          <p>${esc(name)} ауасымен бір тәулік тыныс алу шамамен <b>${nf(cig)} темекі</b> шегумен тең. Қыс бойы осындай болса, бұл <b>≈ ${Math.round(year)} темекі</b>.</p>
          <p class="sub">Орташа PM2.5 (24 сағат болжамы): ${nf(avg)} мкг/м³. Есеп: Berkeley Earth (2015), 22 мкг/м³ ≈ 1 темекі/тәулік. Шамамен алынған көрсеткіш.</p>
        </div>
      </div>`;
  }

  // ---------------- 6. Тыныс калькуляторы (Денсаулық беті) ----------------
  const ACT = [[0.5, "Демалыс, отыру"], [1.0, "Жаяу жүру"], [1.6, "Белсенді ойын, жүгіру"], [2.5, "Спорт, ауыр жұмыс"]];
  const MASK = [[0, "Маскасыз"], [0.3, "Мата маска (~30%)"], [0.6, "Медициналық маска (~60%)"], [0.9, "N95 / FFP2, тығыз киілген (~90%)"]];
  function calculator(el) {
    if (!el) return;
    const ci = getCityIdx();
    el.innerHTML = `
      <div class="calc-grid">
        <div class="calc-in">
          <label>Қала<select data-k="city">${CITIES.map((c, k) => `<option value="${k}" ${k === ci ? "selected" : ""}>${c.name}</option>`).join("")}</select></label>
          <label><span>Далада болатын уақыт: <b data-o="hours">2</b> сағат</span><input type="range" min="0.5" max="12" step="0.5" value="2" data-k="hours"></label>
          <label>Не істейсіз<select data-k="act">${ACT.map(([v, t], k) => `<option value="${v}" ${k === 1 ? "selected" : ""}>${t}</option>`).join("")}</select></label>
          <label>Қорғаныс<select data-k="mask">${MASK.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select></label>
          <label class="chk"><input type="checkbox" data-k="kid"><span>Бала үшін есептеу (дене салмағына шаққанда ~2 есе көп)</span></label>
        </div>
        <div class="calc-out" aria-live="polite"><p class="loading">Деректер жүктелуде…</p></div>
      </div>`;
    const q = (k) => el.querySelector(`[data-k="${k}"]`);
    let data = null;
    const run = () => {
      const hours = +q("hours").value;
      el.querySelector('[data-o="hours"]').textContent = nf(hours, hours % 1 ? 1 : 0);
      if (!data) return;
      const d = data[+q("city").value];
      const pm = d.current.pm2_5;
      const rate = +q("act").value;
      const mask = +q("mask").value;
      const kid = q("kid").checked ? 2 : 1;
      const dose = pm * rate * hours * (1 - mask);
      const cig = (pm / CIG_PM) * (hours / 24) * (1 - mask) * kid;
      const lv = levelOf(pm);
      const safe = pm <= 0 ? 24 : Math.min(24, (WHO_DAILY * 24) / pm);
      el.querySelector(".calc-out").innerHTML = `
        <p class="kicker" style="margin-bottom:10px">${CITIES[+q("city").value].name} · PM2.5 ${fmt(pm)} · <span style="color:${lv.color}">${lv.label.toLowerCase()}</span></p>
        <div class="calc-big"><b>${nf(dose, 0)}</b><span>мкг ұсақ бөлшек<br>өкпеге түседі</span></div>
        <div class="calc-big"><b>${nf(cig, 2)}</b><span>темекіге<br>тең</span></div>
        <div class="cigs" aria-hidden="true">${cigIcons(cig)}</div>
        <p class="sub">${pm > WHO_DAILY
          ? `ДДСҰ тәуліктік нормасынан аспау үшін бұл ауада күніне <b>${nf(safe, 1)} сағаттан</b> артық болмаған жөн.`
          : "Ауа ДДСҰ нормасы шегінде, далада еркін жүруге болады."}
          ${mask === 0 && pm > 35.4 ? " N95/FFP2 респираторы дозаны шамамен 10 есе азайтады." : ""}</p>`;
    };
    el.querySelectorAll("select, input").forEach((x) => x.addEventListener("input", run));
    loadAir().then((dd) => { data = dd; run(); }).catch((e) => { el.querySelector(".calc-out").innerHTML = airError(e); });
    run();
  }

  // ---------------- 7. Құралдар тақтасы (барлық бетте) ----------------
  const I = {
    geo: '<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7"/></svg>',
    bell: '<svg class="i" viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
    share: '<svg class="i" viewBox="0 0 24 24"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/></svg>',
    install: '<svg class="i" viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/></svg>',
    tools: '<svg class="i" viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
    close: '<svg class="i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  };
  let dock, sheet;
  function syncDock() {
    if (!dock) return;
    dock.querySelector('[data-act="alert"]').classList.toggle("on", !!alertCfg().on);
  }
  function openSheet(panel) {
    sheet.querySelector(".sheet-body").replaceChildren(panel);
    sheet.hidden = false;
    requestAnimationFrame(() => sheet.classList.add("open"));
  }
  function closeSheet() {
    sheet.classList.remove("open");
    setTimeout(() => { sheet.hidden = true; }, 300);
  }
  function buildDock() {
    dock = h("div", "dock");
    dock.innerHTML = `
      <div class="dock-items" id="dockItems">
        <button type="button" data-act="geo"><span>Менің қалам</span>${I.geo}</button>
        <button type="button" data-act="alert"><span>Ескерту</span>${I.bell}</button>
        <button type="button" data-act="share"><span>Бөлісу</span>${I.share}</button>
        <button type="button" data-act="install" ${installEvt || (isIOS && !standalone) ? "" : "hidden"}><span>Қосымшаны орнату</span>${I.install}</button>
      </div>
      <button type="button" class="dock-main" aria-expanded="false" aria-controls="dockItems" aria-label="Құралдар">${I.tools}</button>`;
    document.body.appendChild(dock);
    sheet = h("div", "sheet");
    sheet.hidden = true;
    sheet.innerHTML = `<div class="sheet-card" role="dialog" aria-modal="true"><button type="button" class="round sheet-x" aria-label="Жабу">${I.close}</button><div class="sheet-body"></div></div>`;
    document.body.appendChild(sheet);
    sheet.addEventListener("click", (e) => { if (e.target === sheet || e.target.closest(".sheet-x")) closeSheet(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.hidden) closeSheet(); });

    const main = dock.querySelector(".dock-main");
    main.addEventListener("click", () => {
      const open = dock.classList.toggle("open");
      main.setAttribute("aria-expanded", open);
    });
    dock.addEventListener("click", (e) => {
      const b = e.target.closest("[data-act]");
      if (!b) return;
      dock.classList.remove("open");
      main.setAttribute("aria-expanded", "false");
      const act = b.dataset.act;
      if (act === "geo") doGeo(main);
      if (act === "alert") openSheet(alertPanel());
      if (act === "share") openSheet(sharePanel());
      if (act === "install") doInstall();
    });
    syncDock();
  }

  function init() {
    buildDock();
    checkAlert();
    setInterval(checkAlert, 15 * 60 * 1000);
    if (!navigator.onLine) toast("Интернет жоқ: соңғы сақталған деректер көрсетілуде.");
    window.addEventListener("offline", () => toast("Интернет жоқ: соңғы сақталған деректер көрсетілуде."));
  }

  window.TazaTools = { breath, calculator, toast, nearestCity };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
