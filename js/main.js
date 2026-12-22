(() => {
  const doc = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const header = document.querySelector('.header');
  const mobileBar = document.querySelector('.mobile-bar');
  const hero = document.querySelector('.hero');

  /* ---------- Интро ---------- */
  const startHero = () => {
    hero && hero.classList.add('go');
    const h1 = document.querySelector('[data-split]');
    h1 && h1.classList.add('go');
    countUp(document.querySelectorAll('.hero [data-count]'));
  };
  if (doc.classList.contains('intro')) {
    try { sessionStorage.setItem('zg-intro', '1'); } catch (e) {}
    setTimeout(() => { doc.classList.remove('intro'); }, 3000);
    setTimeout(startHero, 2300);
  } else {
    requestAnimationFrame(() => setTimeout(startHero, 60));
  }

  /* ---------- Разбивка заголовка на слова ---------- */
  const splitWords = (el) => {
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
            const w = document.createElement('span');
            w.className = 'w';
            const s = document.createElement('span');
            s.textContent = part;
            s.style.setProperty('--i', i++);
            w.appendChild(s);
            frag.appendChild(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) walk(n);
      });
    };
    walk(el);
  };
  document.querySelectorAll('[data-split]').forEach(splitWords);

  /* ---------- Счётчики ---------- */
  function countUp(nodes) {
    nodes.forEach((el) => {
      if (el.dataset.done) return;
      el.dataset.done = '1';
      const src = el.textContent;
      const m = src.match(/\d[\d\s\u00a0]*/);
      if (!m || reduce) return;
      const target = parseInt(m[0].replace(/\D/g, ''), 10);
      if (!target || target < 2) return;
      const pre = src.slice(0, m.index);
      const post = src.slice(m.index + m[0].length);
      const fmt = (n) => (target >= 1000 ? n.toLocaleString('ru-RU') : String(n));
      const t0 = performance.now();
      const dur = 1600;
      const tick = (t) => {
        const k = Math.min(1, (t - t0) / dur);
        const e = 1 - Math.pow(1 - k, 4);
        el.textContent = pre + fmt(Math.round(target * e)) + post;
        if (k < 1) requestAnimationFrame(tick);
        else el.textContent = src;
      };
      requestAnimationFrame(tick);
    });
  }

  /* ---------- Прокрутка: шапка, мобильная панель, параллакс, кино ---------- */
  const heroImg = document.querySelector('.hero-media img');
  const cinema = document.querySelector('.cinema');
  const cinemaFrame = cinema && cinema.querySelector('.cinema-frame');
  const scrollLine = document.querySelector('.scroll-line span');
  let ticking = false;
  const onScroll = () => {
    const y = window.scrollY;
    const vh = window.innerHeight;
    const max = doc.scrollHeight - doc.clientHeight;
    scrollLine.style.transform = `scaleX(${max > 0 ? Math.min(1, Math.max(0, y / max)).toFixed(4) : 0})`;
    header.classList.toggle('is-solid', y > 40);
    if (mobileBar) mobileBar.classList.toggle('show', y > vh * 0.6);
    if (!reduce) {
      if (heroImg && y < vh * 1.2) heroImg.style.translate = `0 ${y * 0.25}px`;
      if (cinemaFrame) {
        const r = cinema.getBoundingClientRect();
        const total = r.height - vh;
        const p = Math.min(1, Math.max(0, -r.top / (total * 0.75)));
        cinemaFrame.style.setProperty('--p', p.toFixed(4));
      }
    }
    ticking = false;
  };
  onScroll();
  window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  window.addEventListener('resize', onScroll);
  // Высота страницы меняется: раскрыли вопрос, открыли все фото
  if ('ResizeObserver' in window) new ResizeObserver(onScroll).observe(document.body);

  /* ---------- Меню ---------- */
  const burger = document.querySelector('.burger');
  // Фото в меню грузим, только когда меню собираются открыть
  const navPhoto = document.querySelector('.nav-photo img');
  const loadNavPhoto = () => { if (navPhoto && !navPhoto.src && matchMedia('(min-width: 921px)').matches) navPhoto.src = navPhoto.dataset.src; };
  burger.addEventListener('pointerenter', loadNavPhoto);
  const setMenu = (open) => {
    if (open) loadNavPhoto();
    doc.classList.toggle('menu-open', open);
    burger.setAttribute('aria-expanded', String(open));
  };
  burger.addEventListener('click', () => setMenu(!doc.classList.contains('menu-open')));
  document.querySelectorAll('.nav a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && doc.classList.contains('menu-open')) { setMenu(false); burger.focus(); } });

  /* ---------- Появление блоков ---------- */
  const io = 'IntersectionObserver' in window && new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      en.target.classList.add('in');
      countUp(en.target.querySelectorAll ? en.target.querySelectorAll('[data-count]') : []);
      io.unobserve(en.target);
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  const observe = (el) => (io ? io.observe(el) : el.classList.add('in'));
  document.querySelectorAll('.reveal').forEach(observe);

  /* ---------- Частицы в hero: снег зимой (с сугробом), светлячки летом ---------- */
  const canvas = document.querySelector('.hero-fx');
  if (canvas && !reduce) {
    const ctx = canvas.getContext('2d');
    const snow = document.documentElement.classList.contains('snowy');
    let w = 0, h = 0, dpr, parts = [], running = true, last = 0;

    /* Сугроб: высота снега по столбикам шириной COL пикселей */
    const COL = 4;
    let pile = new Float32Array(0), cap = new Float32Array(0), chunks = [];
    const PEAK = 1.7; // во сколько раз сгребённая куча может быть выше обычного сугроба
    const buildPile = () => {
      const n = Math.ceil(w / COL) + 1;
      const base = w < 600 ? 40 : 64;
      const old = pile;
      cap = Float32Array.from({ length: n }, (_, i) => {
        const x = i * COL;
        return base * (0.76 + 0.14 * Math.sin(x / 170 + 1) + 0.1 * Math.sin(x / 61));
      });
      pile = Float32Array.from({ length: n }, (_, i) => (old.length
        ? Math.min(cap[i], old[Math.floor((i / n) * old.length)])
        : cap[i] * 0.3));
    };
    /* Насыпать снег; возвращает то, что не поместилось */
    const deposit = (x, area, spread) => {
      const c = Math.min(pile.length - 1, Math.max(0, Math.round(x / COL)));
      let sum = 0, left = 0;
      for (let k = -spread; k <= spread; k++) if (c + k >= 0 && c + k < pile.length) sum += 1 - Math.abs(k) / (spread + 1);
      for (let k = -spread; k <= spread; k++) {
        const i = c + k;
        if (i < 0 || i >= pile.length) continue;
        const want = pile[i] + (area / COL) * ((1 - Math.abs(k) / (spread + 1)) / sum);
        const top = Math.max(pile[i], cap[i] * PEAK);
        pile[i] = Math.min(top, want);
        left += (want - pile[i]) * COL;
      }
      return left;
    };
    /* Сгрести снег в сторону dir: если куча полная, он переваливается дальше */
    const push = (x, area, dir) => {
      for (let i = 0; i < 60 && area > 1; i++) {
        if (x < 0 || x > w) {
          x = x < 0 ? 0 : w;
          area = deposit(x, area, 6);
          dir = -dir;
        } else area = deposit(x, area, 6);
        x += dir * 26;
      }
    };
    /* Крутые склоны осыпаются */
    const settle = () => {
      const max = 3;
      for (let i = 0; i < pile.length - 1; i++) {
        const d = pile[i] - pile[i + 1];
        if (Math.abs(d) > max) {
          const m = (Math.abs(d) - max) * 0.25 * Math.sign(d);
          pile[i] -= m; pile[i + 1] += m;
        }
      }
    };
    /* Копаем: большая часть снега сгребается в кучу по ходу движения, остальное летит комьями */
    const dig = (x, y, vx, vy, R) => {
      let removed = 0;
      const from = Math.max(0, Math.ceil((x - R) / COL)), to = Math.min(pile.length - 1, Math.floor((x + R) / COL));
      for (let i = from; i <= to; i++) {
        const d = i * COL - x;
        const floor = Math.max(0, h - (y + Math.sqrt(R * R - d * d)));
        if (pile[i] > floor) { removed += (pile[i] - floor) * COL; pile[i] = floor; }
      }
      if (removed < 4) return;
      const n = Math.max(0, Math.min(10, Math.ceil(removed / 90), 420 - chunks.length));
      const fly = n ? removed * 0.25 : 0;
      for (let k = 0; k < n; k++) {
        chunks.push({
          x: x + (Math.random() - 0.5) * R * 1.5,
          y: Math.min(h - 4, y + Math.random() * R * 0.6),
          vx: vx * (0.3 + Math.random() * 0.5) + (Math.random() - 0.5) * 4,
          vy: vy * 0.3 - 2 - Math.random() * 6,
          r: 1.2 + Math.random() * Math.random() * 5,
          m: fly / n
        });
      }
      const right = Math.max(0, Math.min(1, 0.5 + vx / 6)); // без движения вбок — поровну на обе стороны
      push(x + R + 12, (removed - fly) * right, 1);
      push(x - R - 12, (removed - fly) * (1 - right), -1);
    };
    const drawPile = () => {
      const top = h - Math.max(...pile) - 4;
      const g = ctx.createLinearGradient(0, top, 0, h);
      g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#cfdde6');
      ctx.beginPath(); ctx.moveTo(0, h + 2);
      for (let i = 0; i < pile.length; i++) ctx.lineTo(i * COL, h - pile[i] + 0.5);
      ctx.lineTo(w, h + 2); ctx.closePath();
      ctx.fillStyle = g; ctx.fill();
    };

    const make = (init) => ({
      x: Math.random() * w,
      y: init ? Math.random() * h : (snow ? -10 : h + 10),
      r: snow ? Math.random() * 2.4 + 0.6 : Math.random() * 2 + 1,
      vx: (Math.random() - 0.5) * (snow ? 0.4 : 0.3),
      vy: snow ? Math.random() * 0.8 + 0.35 : -(Math.random() * 0.35 + 0.1),
      ph: Math.random() * Math.PI * 2,
      a: Math.random() * 0.5 + 0.4
    });
    const resize = () => {
      if (canvas.clientWidth === w && canvas.clientHeight === h) return;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(Math.min(140, (w * h) / (snow ? 9000 : 22000)));
      parts = Array.from({ length: n }, () => make(true));
      if (snow) buildPile();
    };
    const draw = (t) => {
      if (!running) return;
      const k = Math.min(3, last ? (t - last) / 16.7 : 1);
      last = t;
      ctx.clearRect(0, 0, w, h);
      parts.forEach((p, i) => {
        p.ph += 0.01 * k;
        p.x += (p.vx + Math.sin(p.ph) * 0.35) * k;
        p.y += p.vy * k;
        if (snow) {
          const c = Math.round(p.x / COL);
          if (c >= 0 && c < pile.length && p.y > h - pile[c]) {
            deposit(p.x, (60 + p.r * 70) * Math.max(0, 1 - pile[c] / cap[c]), 7);
            parts[i] = make(false);
            return;
          }
        }
        if (p.y > h + 12 || p.y < -12 || p.x < -12 || p.x > w + 12) { parts[i] = make(false); return; }
        if (snow) {
          ctx.fillStyle = `rgba(255,255,255,${p.a})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
        } else {
          const glow = 0.5 + 0.5 * Math.sin(t / 400 + p.ph * 3);
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 6);
          g.addColorStop(0, `rgba(255,214,150,${0.9 * glow})`);
          g.addColorStop(1, 'rgba(255,214,150,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 6, 0, Math.PI * 2); ctx.fill();
        }
      });
      if (snow) {
        settle(); settle();
        drawPile();
        ctx.fillStyle = '#fff';
        chunks = chunks.filter((c) => {
          c.vy += 0.24 * k; c.vx *= 1 - 0.012 * k;
          c.x += c.vx * k; c.y += c.vy * k;
          if (c.x < 0 || c.x > w) { c.x = c.x < 0 ? 0 : w; c.vx *= -0.2; }
          const i = Math.min(pile.length - 1, Math.max(0, Math.round(c.x / COL)));
          if (c.vy > 0 && c.y >= h - pile[i]) { deposit(c.x, c.m, 3); return false; }
          ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2); ctx.fill();
          return true;
        });
      }
      requestAnimationFrame(draw);
    };
    resize();
    window.addEventListener('resize', resize);
    if (snow) {
      const hero = canvas.parentElement;
      let prev = null;
      const at = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp }; };
      hero.addEventListener('pointermove', (e) => {
        const p = at(e);
        if (finePointer) { // над сугробом курсор превращается в метлу и поворачивается по ходу движения
          const top = pile[Math.min(pile.length - 1, Math.max(0, Math.round(p.x / COL)))] || 0;
          hero.classList.toggle('sweep', p.y > h - Math.max(top, 40) - 55);
          if (prev && Math.abs(p.x - prev.x) > 2) hero.classList.toggle('sweep-r', p.x > prev.x);
        }
        if (prev && p.t - prev.t < 200) {
          const dt = Math.max(8, p.t - prev.t) / 16.7;
          const lim = (v) => Math.max(-26, Math.min(26, v / dt));
          const steps = Math.min(30, Math.ceil(Math.hypot(p.x - prev.x, p.y - prev.y) / 18));
          for (let s = 1; s <= steps; s++) {
            dig(prev.x + ((p.x - prev.x) * s) / steps, prev.y + ((p.y - prev.y) * s) / steps, lim(p.x - prev.x), lim(p.y - prev.y), 30);
          }
        }
        prev = p;
      }, { passive: true });
      hero.addEventListener('pointerdown', (e) => { if (e.target.closest('a, button')) return; prev = at(e); dig(prev.x, prev.y, 0, -4, 46); }, { passive: true });
      hero.addEventListener('pointerleave', () => { prev = null; hero.classList.remove('sweep'); });
    }
    new IntersectionObserver(([en]) => {
      const was = running; running = en.isIntersecting;
      if (running && !was) { last = 0; requestAnimationFrame(draw); }
    }).observe(canvas);
    requestAnimationFrame(draw);
  }

  /* ---------- 3D-наклон карточек и магнитные кнопки ---------- */
  if (finePointer && !reduce) {
    document.querySelectorAll('.tilt').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        card.style.setProperty('--mx', `${x * 100}%`);
        card.style.setProperty('--my', `${y * 100}%`);
        card.style.setProperty('--rx', `${(0.5 - y) * 8}deg`);
        card.style.setProperty('--ry', `${(x - 0.5) * 10}deg`);
      });
      card.addEventListener('pointerleave', () => { card.style.removeProperty('--rx'); card.style.removeProperty('--ry'); });
    });
    document.querySelectorAll('.hero-cta .btn, .calc-actions .btn').forEach((btn) => {
      btn.classList.add('magnet');
      btn.addEventListener('pointermove', (e) => {
        const r = btn.getBoundingClientRect();
        btn.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.2}px, ${(e.clientY - r.top - r.height / 2) * 0.3}px)`;
      });
      btn.addEventListener('pointerleave', () => { btn.style.transform = ''; });
    });
  }

  /* ---------- Галерея: фильтры и «показать все» ---------- */
  const gallery = document.querySelector('.gallery');
  const moreBtn = document.querySelector('[data-more]');
  const LIMIT = 12;
  let filter = 'all';
  let expanded = false;
  const items = gallery ? [...gallery.querySelectorAll('a')] : [];
  const applyFilter = () => {
    let shown = 0;
    items.forEach((a) => {
      const match = filter === 'all' || a.dataset.cat === filter;
      const visible = match && (expanded || filter !== 'all' || shown < LIMIT);
      a.hidden = !visible;
      if (visible) {
        a.style.transitionDelay = `${(shown % 12) * 45}ms`;
        a.classList.remove('in');
        shown++;
      }
    });
    requestAnimationFrame(() => items.forEach((a) => { if (!a.hidden) observe(a); }));
    if (moreBtn) moreBtn.parentElement.hidden = expanded || filter !== 'all';
  };
  document.querySelectorAll('.filters button').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filters button').forEach((b) => b.setAttribute('aria-pressed', 'false'));
      btn.setAttribute('aria-pressed', 'true');
      filter = btn.dataset.filter;
      applyFilter();
    });
  });
  if (moreBtn) moreBtn.addEventListener('click', () => { expanded = true; applyFilter(); });
  document.querySelectorAll('[data-open-cat]').forEach((link) => {
    link.addEventListener('click', () => {
      const btn = document.querySelector(`.filters button[data-filter="${link.dataset.openCat}"]`);
      if (btn) btn.click();
    });
  });
  applyFilter();

  /* ---------- Лайтбокс ---------- */
  const lb = document.querySelector('.lightbox');
  if (lb && items.length) {
    const img = lb.querySelector('img');
    const cap = lb.querySelector('figcaption');
    let list = [];
    let idx = 0;
    let lastFocus = null;
    const show = (i) => {
      idx = (i + list.length) % list.length;
      const a = list[idx];
      img.src = a.href;
      img.alt = a.querySelector('img').alt;
      cap.textContent = `${a.dataset.title} · ${idx + 1} / ${list.length}`;
      [1, -1].forEach((d) => { const n = list[(idx + d + list.length) % list.length]; if (n) new Image().src = n.href; });
    };
    const open = (a) => {
      list = items.filter((x) => filter === 'all' || x.dataset.cat === filter);
      lastFocus = document.activeElement;
      lb.classList.add('open');
      lb.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      show(list.indexOf(a));
      lb.querySelector('.lb-close').focus();
    };
    const close = () => {
      lb.classList.remove('open');
      lb.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      if (lastFocus) lastFocus.focus();
    };
    items.forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); open(a); }));
    lb.querySelector('.lb-close').addEventListener('click', close);
    lb.querySelector('.lb-prev').addEventListener('click', () => show(idx - 1));
    lb.querySelector('.lb-next').addEventListener('click', () => show(idx + 1));
    lb.addEventListener('click', (e) => { if (e.target === lb || e.target.tagName === 'FIGURE') close(); });
    document.addEventListener('keydown', (e) => {
      if (!lb.classList.contains('open')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') show(idx - 1);
      if (e.key === 'ArrowRight') show(idx + 1);
    });
    let x0 = null;
    lb.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 50) show(idx + (dx < 0 ? 1 : -1));
      x0 = null;
    });
  }

  /* ---------- Калькулятор стоимости ---------- */
  const calc = document.querySelector('[data-calc]');
  if (calc) {
    const L = JSON.parse(calc.dataset.i18n);
    const P = JSON.parse(calc.dataset.prices);
    const fIn = calc.elements.in;
    const fOut = calc.elements.out;
    const fGuests = calc.elements.guests;
    const fSauna = calc.elements.sauna;
    const fVat = calc.elements.vat;
    const lines = calc.querySelector('[data-lines]');
    const out = calc.querySelector('[data-total]');
    const waLink = calc.querySelector('[data-wa-link]');
    // Праздничные дни РФ (ночи по тарифу субботы)
    const HOLIDAYS = ['12-31', '01-01', '01-02', '01-03', '01-04', '01-05', '01-06', '01-07', '01-08', '02-23', '03-08', '05-01', '05-09', '06-12', '11-04'];
    const pad = (n) => String(n).padStart(2, '0');
    const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
    const money = (n) => n.toLocaleString(L.locale_num).replace(/\s/g, '\u00a0');
    const human = (d) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}`;
    const plural = (n) => {
      const f = L.nights;
      if (doc.lang === 'en') return n === 1 ? f[0] : f[1];
      const m10 = n % 10; const m100 = n % 100;
      if (m10 === 1 && m100 !== 11) return f[0];
      if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return f[1];
      return f[2];
    };
    // Тариф ночи: суббота и праздники - peak, пятница и воскресенье - we, остальные - wd
    const tier = (d) => {
      if (d.getDay() === 6 || HOLIDAYS.includes(`${pad(d.getMonth() + 1)}-${pad(d.getDate())}`)) return 'peak';
      return d.getDay() === 5 || d.getDay() === 0 ? 'we' : 'wd';
    };

    // По умолчанию — ближайшие выходные
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const fri = new Date(today); fri.setDate(today.getDate() + ((5 - today.getDay() + 7) % 7 || 7));
    const sun = new Date(fri); sun.setDate(fri.getDate() + 2);
    fIn.min = iso(today); fOut.min = iso(new Date(today.getTime() + 864e5));
    fIn.value = iso(fri); fOut.value = iso(sun);

    let shownTotal = 0;
    const animateTotal = (to) => {
      const from = shownTotal; shownTotal = to;
      if (reduce) { out.textContent = `${money(to)} ₽`; return; }
      const t0 = performance.now();
      const step = (t) => {
        const k = Math.min(1, (t - t0) / 600);
        const e = 1 - Math.pow(1 - k, 3);
        out.textContent = `${money(Math.round(from + (to - from) * e))} ₽`;
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };

    const update = () => {
      lines.innerHTML = '';
      if (!fIn.value || !fOut.value) return;
      const a = parse(fIn.value);
      const b = parse(fOut.value);
      fOut.min = iso(new Date(a.getTime() + 864e5));
      const nights = Math.round((b - a) / 864e5);
      if (nights < 1) {
        lines.innerHTML = `<li class="err">${L.calc_err}</li>`;
        animateTotal(0);
        return;
      }
      const count = { wd: 0, we: 0, peak: 0 };
      for (let d = new Date(a); d < b; d.setDate(d.getDate() + 1)) count[tier(d)]++;
      const guests = +fGuests.value;
      const extra = Math.max(0, guests - P.base);
      const hours = +fSauna.value;
      const rows = [
        ['wd', L.calc_weekday], ['we', L.calc_weekend], ['peak', L.calc_peak]
      ].filter(([k]) => count[k]).map(([k, label]) => [`${count[k]} ${plural(count[k])} · ${label}`, count[k] * P[k]]);
      if (extra) rows.push([`${L.calc_extra}: ${extra} × ${nights} ${plural(nights)}`, extra * nights * P.guest]);
      if (hours) rows.push([`${L.calc_sauna} · ${hours} ${L.calc_hour}`, hours * P.sauna]);
      if (fVat.checked) rows.push([L.calc_vat, P.vat]);
      const total = rows.reduce((sum, [, v]) => sum + v, 0);
      lines.innerHTML = rows.map(([l, v]) => `<li><span>${l}</span><b>${money(v)} ₽</b></li>`).join('');
      animateTotal(total);
      const msg = L.wa_msg
        .replace('{in}', human(a)).replace('{out}', human(b))
        .replace('{n}', `${nights} ${plural(nights)}`)
        .replace('{guests}', guests)
        .replace('{sauna}', hours ? `${hours} ${L.calc_hour}` : L.no)
        .replace('{vat}', fVat.checked ? L.yes : L.no)
        .replace('{total}', money(total).replace(/\u00a0/g, ' '));
      waLink.href = `${calc.dataset.wa}?text=${encodeURIComponent(msg)}`;
    };
    [fIn, fOut, fGuests, fSauna, fVat].forEach((f) => f.addEventListener('change', update));
    fIn.addEventListener('change', () => {
      if (fOut.value <= fIn.value) {
        const n = parse(fIn.value); n.setDate(n.getDate() + 1); fOut.value = iso(n); update();
      }
    });
    update();
  }

  /* ---------- Карта (загружается, когда блок рядом) ---------- */
  const map = document.querySelector('[data-map]');
  if (map) {
    const load = () => {
      if (map.classList.contains('loaded')) return;
      const f = document.createElement('iframe');
      f.src = map.dataset.map;
      f.title = map.dataset.title;
      f.loading = 'lazy';
      f.allowFullscreen = true;
      map.appendChild(f);
      map.classList.add('loaded');
    };
    map.querySelector('[data-map-load]').addEventListener('click', load);
  }

  /* ---------- Год в подвале ---------- */
  const y = document.querySelector('[data-year]');
  if (y) y.textContent = new Date().getFullYear();
})();
