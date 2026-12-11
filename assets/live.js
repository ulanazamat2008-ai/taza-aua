/* ТазаАуа — «тірі» қабат: қозғалатын түтін мен қар, параллакс, жанды карточкалар,
   санауыштар және қалалардың жүгіртпе жолы. common.js-тен кейін қосылады. */
(function () {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(pointer: fine)").matches;
  const month = new Date().getMonth();
  const winter = month >= 10 || month <= 2; // қараша — наурыз: қар жауады

  const mouse = { x: 0.5, y: 0.5 }; // 0..1
  window.addEventListener("pointermove", (e) => {
    mouse.x = e.clientX / window.innerWidth;
    mouse.y = e.clientY / window.innerHeight;
  }, { passive: true });

  // ---------------- 1. Атмосфера: түтін бұлттары + қар ----------------
  const atmos = [];

  function hexRgb(h) { return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); }

  function puffSprite(color) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    const [r, gg, b] = hexRgb(color);
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, `rgba(${r},${gg},${b},1)`);
    grd.addColorStop(0.45, `rgba(${r},${gg},${b},0.45)`);
    grd.addColorStop(1, `rgba(${r},${gg},${b},0)`);
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    return c;
  }

  function Atmos(el) {
    this.el = el;
    this.canvas = document.createElement("canvas");
    this.canvas.className = "atmos";
    this.canvas.setAttribute("aria-hidden", "true");
    this.ctx = this.canvas.getContext("2d");
    this.visible = true;
    this.pm = -1;
    this.puffs = [];
    this.flakes = [];
    el._atmos = this;
    el.appendChild(this.canvas);
    this.resize();
    this.sync();
  }
  Atmos.prototype.resize = function () {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = this.el.clientWidth, h = this.el.clientHeight;
    this.w = w; this.h = h;
    this.canvas.width = Math.max(1, Math.round(w * dpr));
    this.canvas.height = Math.max(1, Math.round(h * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  Atmos.prototype.sync = function () {
    const pm = +this.el.dataset.pm || 40;
    if (pm === this.pm) return;
    this.pm = pm;
    const lv = levelOf(pm);
    this.sprite = puffSprite(mixHex("#c2ab8d", lv.color, 0.3));
    const dens = Math.max(0.15, Math.min(1, pm / 110));
    this.dens = dens;
    const n = Math.round(8 + dens * 26);
    while (this.puffs.length < n) this.puffs.push(this.newPuff(true));
    this.puffs.length = n;
    const fl = winter ? Math.round(this.w / 14) : Math.round(this.w / 40);
    while (this.flakes.length < fl) this.flakes.push(this.newFlake(true));
    this.flakes.length = Math.min(this.flakes.length, fl);
  };
  Atmos.prototype.newPuff = function (anywhere) {
    const r = 90 + Math.random() * 220;
    return {
      x: anywhere ? Math.random() * this.w : -r,
      y: this.h * (0.35 + Math.random() * 0.7),
      r,
      vx: 0.08 + Math.random() * 0.3,
      a: 0.05 + Math.random() * 0.09,
      ph: Math.random() * 6.28,
    };
  };
  Atmos.prototype.newFlake = function (anywhere) {
    return {
      x: Math.random() * this.w,
      y: anywhere ? Math.random() * this.h : -6,
      r: winter ? 0.6 + Math.random() * 1.8 : 0.5 + Math.random() * 1.1,
      vy: winter ? 0.25 + Math.random() * 0.9 : -0.05 - Math.random() * 0.15,
      sw: Math.random() * 6.28,
      a: winter ? 0.35 + Math.random() * 0.5 : 0.2 + Math.random() * 0.4,
    };
  };
  Atmos.prototype.frame = function (t) {
    const g = this.ctx, w = this.w, h = this.h;
    g.clearRect(0, 0, w, h);
    const wind = (mouse.x - 0.5) * 0.9;
    g.globalCompositeOperation = "source-over";
    for (const p of this.puffs) {
      p.x += p.vx + wind * 0.35;
      p.ph += 0.004;
      if (p.x - p.r > w) Object.assign(p, this.newPuff(false));
      if (p.x + p.r < -p.r * 2) p.x = w + p.r;
      const yy = p.y + Math.sin(p.ph) * 14;
      g.globalAlpha = p.a * (0.55 + this.dens * 0.8);
      g.drawImage(this.sprite, p.x - p.r, yy - p.r * 0.6, p.r * 2, p.r * 1.2);
    }
    g.fillStyle = winter ? "#f6ecdd" : "#e9c995";
    for (const f of this.flakes) {
      f.sw += 0.012;
      f.y += f.vy;
      f.x += Math.sin(f.sw) * 0.35 + wind * (winter ? 0.9 : 0.3);
      if (f.y > h + 6 || f.y < -10) Object.assign(f, this.newFlake(false), winter ? {} : { y: h + 4 });
      if (f.x > w + 6) f.x = -6; else if (f.x < -6) f.x = w + 6;
      g.globalAlpha = f.a;
      g.beginPath();
      g.arc(f.x, f.y, f.r, 0, 6.283);
      g.fill();
    }
    g.globalAlpha = 1;
  };

  function attachAtmos(el) {
    if (!el || el._atmos || reduce) return;
    atmos.push(new Atmos(el));
  }

  let running = false;
  function loop(t) {
    if (document.hidden) { running = false; return; }
    for (const a of atmos) {
      if (!a.visible) continue;
      if (!a.canvas.isConnected) a.el.appendChild(a.canvas); // пейзаж қайта салынса
      a.sync();
      a.frame(t);
    }
    requestAnimationFrame(loop);
  }
  function start() { if (!running && atmos.length) { running = true; requestAnimationFrame(loop); } }
  document.addEventListener("visibilitychange", start);
  window.addEventListener("resize", () => atmos.forEach((a) => { a.resize(); a.flakes.length = 0; a.pm = -1; }));

  // ---------------- 2. Параллакс ----------------
  const parallax = [];
  function onScroll() {
    const vh = window.innerHeight;
    const y = window.scrollY;
    const doc = document.documentElement.scrollHeight - vh;
    bar.style.transform = `scaleX(${doc > 0 ? Math.min(1, y / doc) : 0})`;
    for (const el of parallax) {
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) continue;
      el.style.setProperty("--py", `${(-r.top * 0.28).toFixed(1)}px`);
    }
    document.querySelectorAll(".mega-word").forEach((m) => {
      const r = m.getBoundingClientRect();
      if (r.bottom < -200 || r.top > vh + 200) return;
      m.style.setProperty("--mx", `${((r.top - vh / 2) * 0.35).toFixed(1)}px`);
    });
  }
  function onMouseParallax() {
    for (const el of parallax) {
      el.style.setProperty("--px", `${((0.5 - mouse.x) * 26).toFixed(1)}px`);
    }
    requestAnimationFrame(onMouseParallax);
  }

  // ---------------- 3. Оқу жолағы ----------------
  const bar = document.createElement("div");
  bar.className = "scroll-bar";
  bar.setAttribute("aria-hidden", "true");
  document.body.appendChild(bar);

  // ---------------- 4. Карточкалардағы жарық пен еңкею ----------------
  const GLOW = ".card, .story, .band, .verdict, .mega-panel";
  const TILT = ".city-card, .tile, .photo-card";
  const MAGNET = ".btn-gold, .btn-primary, .round";
  if (finePointer && !reduce) {
    document.addEventListener("pointermove", (e) => {
      const glow = e.target.closest(GLOW);
      if (glow) {
        const r = glow.getBoundingClientRect();
        glow.style.setProperty("--gx", `${e.clientX - r.left}px`);
        glow.style.setProperty("--gy", `${e.clientY - r.top}px`);
        glow.classList.add("lit");
      }
      const tilt = e.target.closest(TILT);
      if (tilt) {
        const r = tilt.getBoundingClientRect();
        const dx = (e.clientX - r.left) / r.width - 0.5;
        const dy = (e.clientY - r.top) / r.height - 0.5;
        const k = tilt.classList.contains("photo-card") ? 3 : 7;
        tilt.style.transform = `perspective(900px) rotateX(${(-dy * k).toFixed(2)}deg) rotateY(${(dx * k).toFixed(2)}deg) translateY(-4px)`;
        tilt.classList.add("tilting");
      }
      const mag = e.target.closest(MAGNET);
      if (mag) {
        const r = mag.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        mag.style.transform = `translate(${(dx * 0.18).toFixed(1)}px, ${(dy * 0.25).toFixed(1)}px)`;
      }
    }, { passive: true });
    document.addEventListener("pointerout", (e) => {
      const to = e.relatedTarget;
      const glow = e.target.closest(GLOW);
      if (glow && !(to && glow.contains(to))) glow.classList.remove("lit");
      const tilt = e.target.closest(TILT);
      if (tilt && !(to && tilt.contains(to))) { tilt.style.transform = ""; tilt.classList.remove("tilting"); }
      const mag = e.target.closest(MAGNET);
      if (mag && !(to && mag.contains(to))) mag.style.transform = "";
    });

    // Курсордың алтын жарығы
    const halo = document.createElement("div");
    halo.className = "halo";
    halo.setAttribute("aria-hidden", "true");
    document.body.appendChild(halo);
    let hx = innerWidth / 2, hy = innerHeight / 2;
    (function follow() {
      hx += (mouse.x * innerWidth - hx) * 0.12;
      hy += (mouse.y * innerHeight - hy) * 0.12;
      halo.style.transform = `translate(${hx - 260}px, ${hy - 260}px)`;
      requestAnimationFrame(follow);
    })();
  }

  // ---------------- 5. Санауыштар: <span data-count="10,5"> ----------------
  function runCount(el) {
    const raw = el.dataset.count;
    const comma = raw.includes(",");
    const to = parseFloat(raw.replace(",", "."));
    const dec = (raw.split(/[.,]/)[1] || "").length;
    const t0 = performance.now();
    const dur = 1600;
    (function step(now) {
      const k = Math.min(1, (now - t0) / dur);
      const v = to * (1 - Math.pow(1 - k, 4));
      let s = v.toFixed(dec);
      if (comma) s = s.replace(".", ",");
      el.textContent = s;
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  }

  // ---------------- 6. Қалалардың жүгіртпе жолы ----------------
  function ticker(el, data) {
    if (!el || !data) return;
    const items = data.map((d, i) => {
      const pm = d.current.pm2_5;
      const lv = levelOf(pm);
      const ci = currentIndex(d);
      const later = d.hourly.pm2_5[ci + 3];
      let trend = "";
      if (later != null && Math.abs(later - pm) >= 2) {
        trend = later > pm
          ? `<i class="up" title="3 сағатта нашарлайды">▲</i>`
          : `<i class="down" title="3 сағатта жақсарады">▼</i>`;
      }
      return `<a class="tk" href="monitor.html?city=${i}"><span class="dot" style="background:${lv.color};color:${lv.color}"></span>${CITIES[i].name}<b style="color:${lv.color}">${fmt(pm)}</b>${trend}</a>`;
    }).join("");
    const time = data[0].current.time.slice(11, 16);
    el.innerHTML = `<div class="tk-label"><span class="live">Тікелей</span><small>${time} · PM2.5</small></div>
      <div class="tk-viewport"><div class="tk-track">${items}${items.replace(/<a /g, '<a tabindex="-1" aria-hidden="true" ')}</div></div>`;
    el.hidden = false;
  }

  // ---------------- 7. Іске қосу ----------------
  function init() {
    // Атмосфера мен параллакс — басты сахналарда
    document.querySelectorAll("#heroScene, .page-head > .scene").forEach((el) => {
      attachAtmos(el);
      el.classList.add("parallax");
      parallax.push(el);
    });
    document.querySelectorAll("#megaScene, .photo-card .scene").forEach(attachAtmos);

    if ("IntersectionObserver" in window) {
      const vis = new IntersectionObserver((ents) => ents.forEach((en) => {
        if (en.target._atmos) en.target._atmos.visible = en.isIntersecting;
      }), { rootMargin: "100px" });
      atmos.forEach((a) => vis.observe(a.el));

      const cio = new IntersectionObserver((ents) => ents.forEach((en) => {
        if (en.isIntersecting) { cio.unobserve(en.target); reduce ? null : runCount(en.target); }
      }), { threshold: 0.6 });
      document.querySelectorAll("[data-count]").forEach((el) => { if (!reduce) el.textContent = "0"; cio.observe(el); });
    }
    start();

    // Кіріспе: тақырып, мәтін, батырмалар кезекпен шығады
    const intro = document.querySelectorAll(".hero-home .hero-grid > div > *, .hero-home .story, .page-head > :not(.scene)");
    intro.forEach((el, i) => { el.classList.add("intro"); el.style.setProperty("--d", `${120 + i * 110}ms`); });

    // Торлардағы элементтер кезекпен шығады
    document.querySelectorAll(".reveal").forEach((sec) => {
      sec.querySelectorAll(".grid2, .grid3, .grid4, .mega-cols, .band ul, .pillars, .tiles, .city-cards").forEach((grid) => {
        grid.classList.add("stagger");
      });
    });

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    if (finePointer && !reduce && parallax.length) onMouseParallax();
  }

  window.TazaLive = { ticker, attachAtmos };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
