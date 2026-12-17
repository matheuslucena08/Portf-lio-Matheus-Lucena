/*!
 * HeroReveal — revelação progressiva de uma segunda fotografia, controlada pelo cursor.
 *
 * Camadas (de baixo para cima):
 *   1. <img.hero__base>      fotografia 1 (sempre visível, é a base e o LCP)
 *   2. <canvas.hero__halo>   halo azul persistente, só aparece como "aro" em volta da área revelada
 *   3. <canvas.hero__reveal> fotografia 2, recortada pela máscara pintada pelo cursor
 *   4. <canvas.hero__trail>  rastro luminoso azul (blend "screen"), some rápido
 *
 * A máscara é um canvas offscreen em meia resolução onde "carimbamos" um pincel macio
 * ao longo do trajeto do cursor. Nada é re-desenhado se nada mudou (dirty flag) e o
 * loop de rAF se desliga sozinho quando não há o que animar.
 */
(() => {
  'use strict';

  const CFG = {
    maskScale: 0.5,        // resolução da máscara/halo/rastro relativa ao tamanho CSS
    radiusVmin: 0.135,     // raio base do pincel (fração do menor lado do hero)
    radiusMin: 64,         // px
    radiusMax: 160,        // px
    stampAlpha: 0.2,       // opacidade de cada carimbo: passadas repetidas aprofundam a revelação
    spacing: 0.17,         // distância entre carimbos (fração do raio)
    followMs: 85,          // "peso" do cursor suavizado (maior = mais fluido/lento)
    trailFade: 0.13,       // quanto do rastro some por frame
    decayMs: 800,          // "meia-vida" da revelação: quanto menor, mais rápido a foto base volta
    decayStep: 40,         // a cada quantos ms aplicar o esmaecimento (evita resíduo de arredondamento)
    ambientMs: 5200,       // dica automática em dispositivos touch (uma única vez)
    blue: '59,130,255'     // #3B82FF
  };

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (t) => t * t * (3 - 2 * t);
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

  /** Sprite radial macio, pré-renderizado uma vez e reaproveitado em todos os carimbos. */
  function makeSprite(size, stops) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(([o, col]) => grad.addColorStop(o, col));
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  class HeroReveal {
    constructor(root) {
      this.root = root;
      this.stage = root.querySelector('.hero__art') || root.querySelector('.hero__stage') || root;
      this.base = root.querySelector('.hero__base');
      this.revealCv = root.querySelector('.hero__reveal');
      this.haloCv = root.querySelector('.hero__halo');
      this.trailCv = root.querySelector('.hero__trail');
      if (!this.base || !this.revealCv || !this.haloCv || !this.trailCv) return;

      this.ctx = this.revealCv.getContext('2d');
      this.hctx = this.haloCv.getContext('2d');
      this.tctx = this.trailCv.getContext('2d');
      this.mask = document.createElement('canvas');
      this.mctx = this.mask.getContext('2d', { willReadFrequently: true });

      const B = CFG.blue;
      // Pincel da máscara: centro cheio -> borda totalmente transparente (borda orgânica e suave)
      this.brush = makeSprite(256, [
        [0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,255,255,.92)'],
        [0.62, 'rgba(255,255,255,.4)'], [1, 'rgba(255,255,255,0)']
      ]);
      // Halo azul: mais largo que o pincel, então "vaza" como um aro luminoso em volta da revelação
      this.haloSprite = makeSprite(256, [
        [0, `rgba(${B},.0)`], [0.45, `rgba(${B},.26)`],
        [0.75, `rgba(${B},.12)`], [1, `rgba(${B},0)`]
      ]);
      // Rastro: anel azul vibrante + núcleo de luz
      this.ringSprite = makeSprite(256, [
        [0, `rgba(${B},0)`], [0.6, `rgba(${B},0)`], [0.84, `rgba(${B},.5)`],
        [0.93, `rgba(150,195,255,.3)`], [1, `rgba(${B},0)`]
      ]);
      this.coreSprite = makeSprite(128, [
        [0, 'rgba(190,215,255,.85)'], [0.25, `rgba(${B},.55)`], [1, `rgba(${B},0)`]
      ]);

      this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
      this.coarse = matchMedia('(hover: none), (pointer: coarse)').matches;

      // estado do cursor
      this.tx = 0; this.ty = 0;       // alvo (posição real do ponteiro)
      this.px = 0; this.py = 0;       // posição suavizada
      this.lastStamp = null;
      this.speed = 0;
      this.inside = false;
      this.leaveAt = 0;
      this.decayAcc = 0;
      this.lastPaint = 0;
      this.hasContent = false;
      this.blooms = [];
      this.ambient = null;
      this.lastMove = 0;
      this.dirty = true;
      this.raf = 0;
      this.lastT = 0;
      this.visible = true;

      this.loadReveal().then(() => {
        this.resize();
        this.bind();
        root.classList.add('is-ready');
        if (this.coarse && !this.reduced.matches) this.scheduleAmbient();
      }).catch(() => { /* sem 2ª imagem: a foto base continua intacta */ });
    }

    loadReveal() {
      const src = this.root.dataset.revealSrc;
      const fallback = this.root.dataset.revealFallback;
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => { this.img = img; resolve(); };
        img.onerror = () => {
          if (fallback && img.src.indexOf(fallback) === -1) img.src = fallback;
          else reject(new Error('reveal image failed'));
        };
        img.src = src;
      });
    }

    /* ---------- geometria ---------- */

    resize() {
      const r = this.stage.getBoundingClientRect();
      const W = Math.max(1, Math.round(r.width));
      const H = Math.max(1, Math.round(r.height));
      let dpr = Math.min(window.devicePixelRatio || 1, 2);
      while (W * H * dpr * dpr > 5.5e6 && dpr > 1) dpr -= 0.25;

      this.W = W; this.H = H; this.dpr = dpr;
      this.revealCv.width = Math.round(W * dpr);
      this.revealCv.height = Math.round(H * dpr);

      const mw = Math.round(W * CFG.maskScale);
      const mh = Math.round(H * CFG.maskScale);
      this.ms = CFG.maskScale;

      // preserva o que já foi pintado ao redimensionar
      const keep = (cv, ctx) => {
        if (cv.width === mw && cv.height === mh) return;
        let tmp = null;
        if (cv.width && cv.height && this.hasContent) {
          tmp = document.createElement('canvas');
          tmp.width = cv.width; tmp.height = cv.height;
          tmp.getContext('2d').drawImage(cv, 0, 0);
        }
        cv.width = mw; cv.height = mh;
        if (tmp) ctx.drawImage(tmp, 0, 0, mw, mh);
      };
      keep(this.mask, this.mctx);
      keep(this.haloCv, this.hctx);
      this.trailCv.width = mw; this.trailCv.height = mh;

      // mesma conta do `object-fit: cover` + `object-position` do <img> base -> alinhamento perfeito
      const pos = (getComputedStyle(this.base).objectPosition || '50% 50%').split(/\s+/);
      this.opx = clamp(parseFloat(pos[0]) / 100, 0, 1);
      this.opy = clamp(parseFloat(pos[1] ?? pos[0]) / 100, 0, 1);
      if (Number.isNaN(this.opx)) this.opx = 0.5;
      if (Number.isNaN(this.opy)) this.opy = 0.5;

      this.baseR = clamp(Math.min(W, H) * CFG.radiusVmin, CFG.radiusMin, CFG.radiusMax);
      this.dirty = true;
      this.kick();
    }

    cover() {
      const iw = this.img.naturalWidth, ih = this.img.naturalHeight;
      const s = Math.max(this.W / iw, this.H / ih);
      const dw = iw * s, dh = ih * s;
      return { dx: (this.W - dw) * this.opx, dy: (this.H - dh) * this.opy, dw, dh };
    }

    /* ---------- eventos ---------- */

    bind() {
      const root = this.root;
      new ResizeObserver(() => this.resize()).observe(this.stage);

      new IntersectionObserver(([e]) => {
        this.visible = e.isIntersecting;
        if (this.visible) this.kick();
      }).observe(root);

      const local = (e) => {
        const r = this.stage.getBoundingClientRect();
        return [e.clientX - r.left, e.clientY - r.top];
      };

      root.addEventListener('pointerenter', (e) => this.enter(...local(e)));
      root.addEventListener('pointermove', (e) => {
        const [x, y] = local(e);
        if (!this.inside) this.enter(x, y);
        this.tx = x; this.ty = y;
        this.lastMove = performance.now();
        this.touched();
        this.kick();
      }, { passive: true });
      root.addEventListener('pointerdown', (e) => {
        const [x, y] = local(e);
        this.enter(x, y);
        this.addBloom(x, y);
        this.touched();
      });
      const leave = () => this.leave();
      root.addEventListener('pointerleave', leave);
      root.addEventListener('pointercancel', leave);
      root.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') leave(); });

      this.reduced.addEventListener?.('change', () => this.kick());
    }

    touched() {
      this.ambient = null;
      if (!this.root.classList.contains('is-touched')) this.root.classList.add('is-touched');
    }

    enter(x, y) {
      this.inside = true;
      this.ambient = null;
      this.leaveAt = 0;
      this.tx = x; this.ty = y;
      // evita um "risco" saindo do canto: a primeira posição já nasce no lugar
      this.px = x; this.py = y;
      this.lastStamp = null;
      this.speed = 0;
      this.kick();
    }

    leave() {
      if (!this.inside) return;
      this.inside = false;
      this.leaveAt = performance.now();
      this.lastStamp = null;
      this.kick();
    }

    addBloom(x, y) {
      this.blooms.push({ x, y, t0: performance.now() });
      this.kick();
    }

    /** Dica automática (só touch): um gesto suave passa pelo rosto uma vez, mostrando que há algo a descobrir. */
    scheduleAmbient() {
      const io = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        setTimeout(() => {
          if (this.root.classList.contains('is-touched')) return;
          this.ambient = { t0: performance.now() };
          this.kick();
        }, 1100);
      }, { threshold: 0.6 });
      io.observe(this.root);
    }

    /* ---------- desenho ---------- */

    stampLine(x0, y0, x1, y1, r, t) {
      const step = Math.max(2, r * CFG.spacing);
      const dist = Math.hypot(x1 - x0, y1 - y0);
      const n = Math.max(1, Math.ceil(dist / step));
      const wob = 0.5 * (Math.sin(t * 0.0017) + Math.sin(t * 0.0031 + 1.7)); // -1..1, orgânico e coerente
      for (let i = 1; i <= n; i++) {
        const k = i / n;
        const x = x0 + (x1 - x0) * k;
        const y = y0 + (y1 - y0) * k;
        const rr = r * (1 + 0.14 * wob);
        this.stamp(x, y, rr);
        // segundo carimbo deslocado, menor: quebra a simetria do círculo
        const a = t * 0.002 + i * 0.9;
        this.stamp(x + Math.cos(a) * rr * 0.28, y + Math.sin(a) * rr * 0.28, rr * 0.72, 0.7);
      }
    }

    stamp(x, y, r, mul = 1) {
      const s = this.ms;
      this.mctx.globalAlpha = CFG.stampAlpha * mul;
      this.mctx.drawImage(this.brush, (x - r) * s, (y - r) * s, r * 2 * s, r * 2 * s);
      const hr = r * 1.65;
      this.hctx.globalAlpha = 0.05 * mul;
      this.hctx.drawImage(this.haloSprite, (x - hr) * s, (y - hr) * s, hr * 2 * s, hr * 2 * s);
      this.hasContent = true;
      this.lastPaint = performance.now();
      this.dirty = true;
    }

    drawTrail(x, y, r, strength) {
      const s = this.ms, c = this.tctx;
      c.globalCompositeOperation = 'lighter';
      const rr = r * 1.0;
      c.globalAlpha = clamp(0.1 + strength * 0.3, 0, 0.4);
      c.drawImage(this.ringSprite, (x - rr) * s, (y - rr) * s, rr * 2 * s, rr * 2 * s);
      const cr = r * 0.34;
      c.globalAlpha = clamp(0.12 + strength * 0.18, 0, 0.3);
      c.drawImage(this.coreSprite, (x - cr) * s, (y - cr) * s, cr * 2 * s, cr * 2 * s);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
    }

    render() {
      const { ctx, W, H, dpr } = this;
      const cw = this.revealCv.width, ch = this.revealCv.height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, cw, ch);
      const f = 1;
      if (this.hasContent) {
        const { dx, dy, dw, dh } = this.cover();
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(this.img, dx * dpr, dy * dpr, dw * dpr, dh * dpr);
        ctx.globalCompositeOperation = 'destination-in';
        ctx.globalAlpha = f;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(this.mask, 0, 0, cw, ch);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
      this.dirty = false;
    }

    sweepResidue() {
      const w = this.mask.width, h = this.mask.height;
      if (!w || !h) return;
      const img = this.mctx.getImageData(0, 0, w, h), d = img.data;
      let live = false;
      for (let i = 3; i < d.length; i += 4) {
        const v = d[i];
        if (v) { if (v <= 14) d[i] = v > 2 ? v - 2 : 0; if (d[i]) live = true; }
      }
      this.mctx.putImageData(img, 0, 0);
      if (!live) this.hasContent = false;
    }

    clearAll() {
      this.mctx.clearRect(0, 0, this.mask.width, this.mask.height);
      this.hctx.clearRect(0, 0, this.haloCv.width, this.haloCv.height);
      this.hasContent = false;
      this.dirty = true;
    }

    /* ---------- loop ---------- */

    kick() {
      if (!this.raf && this.visible && this.img) {
        this.lastT = performance.now();
        this.raf = requestAnimationFrame((t) => this.frame(t));
      }
    }

    frame(t) {
      this.raf = 0;
      const dt = clamp(t - this.lastT, 1, 50);
      this.lastT = t;
      const reduced = this.reduced.matches;
      let busy = false;

      // cursor virtual (dica touch)
      if (this.ambient && !reduced) {
        const p = (t - this.ambient.t0) / CFG.ambientMs;
        if (p >= 1) { this.ambient = null; this.inside = false; this.leaveAt = t; this.lastStamp = null; }
        else {
          const c = this.cover();
          const cx = c.dx + c.dw * 0.69, cy = c.dy + c.dh * 0.42;
          const a = Math.min(this.W, this.H) * 0.2;
          const e = easeOutCubic(Math.min(p * 3, 1)) * (1 - smooth(clamp((p - 0.8) / 0.2, 0, 1)));
          const s = p * Math.PI * 2.2;
          this.tx = cx + Math.sin(s * 1.3) * a * 1.15 * e;
          this.ty = cy + Math.sin(s * 1.9 + 0.8) * a * 0.8 * e;
          if (!this.inside) { this.px = this.tx; this.py = this.ty; this.lastStamp = null; this.inside = true; }
          this.lastMove = t;
          busy = true;
        }
      }

      // posição suavizada + velocidade
      if (this.inside) {
        const k = reduced ? 1 : 1 - Math.exp(-dt / CFG.followMs);
        const ox = this.px, oy = this.py;
        this.px += (this.tx - this.px) * k;
        this.py += (this.ty - this.py) * k;
        const v = Math.hypot(this.px - ox, this.py - oy) / dt;
        this.speed += (v - this.speed) * 0.2;
        const r = this.baseR * (0.92 + clamp(this.speed, 0, 2.5) * 0.17);

        if (!this.lastStamp) { this.lastStamp = [this.px, this.py]; this.stamp(this.px, this.py, r); }
        const moved = Math.hypot(this.px - this.lastStamp[0], this.py - this.lastStamp[1]);
        if (moved > 1) {
          this.stampLine(this.lastStamp[0], this.lastStamp[1], this.px, this.py, r, t);
          this.lastStamp = [this.px, this.py];
        }
        if (!reduced) this.drawTrail(this.px, this.py, r, clamp(this.speed, 0, 1.5) / 1.5);
        busy = true;
      }

      // toque / clique: uma "gota" de revelação que se expande
      if (this.blooms.length) {
        this.blooms = this.blooms.filter((b) => {
          const p = clamp((t - b.t0) / (reduced ? 1 : 650), 0, 1);
          const e = easeOutCubic(p);
          const r = this.baseR * (0.4 + 1.25 * e);
          this.mctx.globalAlpha = CFG.stampAlpha * (1.6 - p);
          const s = this.ms;
          this.mctx.drawImage(this.brush, (b.x - r) * s, (b.y - r) * s, r * 2 * s, r * 2 * s);
          this.hctx.globalAlpha = 0.08 * (1 - p);
          const hr = r * 1.6;
          this.hctx.drawImage(this.haloSprite, (b.x - hr) * s, (b.y - hr) * s, hr * 2 * s, hr * 2 * s);
          if (!reduced) this.drawTrail(b.x, b.y, r * 0.9, 1 - p);
          this.hasContent = true; this.lastPaint = t; this.dirty = true;
          return p < 1;
        });
        busy = true;
      }

      // rastro: some rápido por conta própria
      const trailAlive = !reduced && t - this.lastMove < 1100;
      if (reduced) {
        this.tctx.clearRect(0, 0, this.trailCv.width, this.trailCv.height);
      } else if (trailAlive || busy) {
        this.tctx.globalCompositeOperation = 'destination-out';
        this.tctx.fillStyle = `rgba(0,0,0,${CFG.trailFade})`;
        this.tctx.fillRect(0, 0, this.trailCv.width, this.trailCv.height);
        this.tctx.globalCompositeOperation = 'source-over';
        busy = busy || trailAlive;
      } else {
        this.tctx.clearRect(0, 0, this.trailCv.width, this.trailCv.height);
      }

      // a revelação "esquece" o que ficou para trás: cada trecho pintado volta aos poucos à foto base,
      // então o que o cursor já deixou para trás some enquanto ele segue pintando à frente
      if (this.hasContent) {
        this.decayAcc += dt;
        if (this.decayAcc >= CFG.decayStep) {
          const a = 1 - Math.exp(-this.decayAcc / CFG.decayMs);
          this.decayAcc = 0;
          for (const c of [this.mctx, this.hctx]) {
            c.globalCompositeOperation = 'destination-out';
            c.globalAlpha = 1;
            c.fillStyle = `rgba(0,0,0,${a})`;
            c.fillRect(0, 0, this.mask.width, this.mask.height);
            c.globalCompositeOperation = 'source-over';
          }
          // cursor parado sobre a imagem: mantém só o ponto sob ele
          if (this.inside) this.stamp(this.px, this.py, this.baseR * 0.9, 0.55);
          this.dirty = true;
          // o esmaecimento multiplicativo trava num pequeno resíduo (arredondamento de 8 bits): varre e zera
          if ((this.sweep = (this.sweep || 0) + 1) % 5 === 0) this.sweepResidue();
        }
        if (!this.inside && !this.blooms.length && t - this.lastPaint > CFG.decayMs * 7) {
          this.clearAll();
          this.tctx.clearRect(0, 0, this.trailCv.width, this.trailCv.height);
        }
        busy = true;
      }

      if (this.dirty) this.render();
      if (busy && this.visible) this.raf = requestAnimationFrame((n) => this.frame(n));
    }
  }

  const init = () => document.querySelectorAll('[data-hero-reveal]').forEach((el) => new HeroReveal(el));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
