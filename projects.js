/* Seção de projetos: lê content/portfolio.json (o mesmo arquivo que o CMS edita) e desenha filtros + cartões. */
(() => {
  'use strict';
  const root = document.querySelector('[data-work]');
  if (!root) return;

  const filtersEl = root.querySelector('.work__filters');
  const gridEl = root.querySelector('.work__grid');
  const emptyEl = root.querySelector('.work__empty');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;       // textContent: o que vier do CMS nunca vira HTML
    return n;
  };
  const norm = (s) => String(s || '').trim().toLowerCase();

  async function loadData() {
    try {
      const res = await fetch(root.dataset.src, { cache: 'no-cache' });
      if (!res.ok) throw new Error(res.status);
      return await res.json();
    } catch (e) {
      // aberto direto do disco (file://) ou sem rede: usa a cópia de segurança embutida
      const seed = document.getElementById('portfolio-seed');
      try { return seed ? JSON.parse(seed.textContent) : null; } catch (_) { return null; }
    }
  }

  const slugify = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

  function buildCard(p) {
    const card = el('a', 'card');                                  // todo cartão abre a página do projeto
    card.href = `projeto.html?p=${encodeURIComponent(slugify(p.slug || p.title))}`;
    card.setAttribute('aria-label', `${p.title} — ver projeto`);
    card.dataset.category = norm(p.category);

    const media = el('div', 'card__media');
    if (p.image) {
      const img = el('img');
      img.src = p.image;
      img.alt = p.image_alt || p.title || '';
      img.width = 783; img.height = 506;
      img.loading = 'lazy'; img.decoding = 'async';
      media.appendChild(img);
    }
    card.append(media, el('span', 'card__tag', p.category), el('h3', 'card__title', p.title), el('p', 'card__desc', p.description));
    return card;
  }

  function render(data) {
    const s = data.section || {};
    root.querySelectorAll('[data-bind]').forEach((n) => { if (s[n.dataset.bind]) n.textContent = s[n.dataset.bind]; });

    const cats = (data.categories || []).filter(Boolean);
    const labels = [s.all_label || 'Todos', ...cats];

    filtersEl.textContent = '';
    labels.forEach((label, i) => {
      const b = el('button', 'chip', label);
      b.type = 'button';
      b.dataset.filter = i === 0 ? '*' : norm(label);
      b.setAttribute('aria-pressed', String(i === 0));
      filtersEl.appendChild(b);
    });

    gridEl.textContent = '';
    (data.projects || []).forEach((p) => gridEl.appendChild(buildCard(p)));
    emptyEl.hidden = true;
    if (!gridEl.children.length) { emptyEl.textContent = 'Em breve, novos projetos por aqui.'; emptyEl.hidden = false; }

    reveal();
    filtersEl.addEventListener('click', (e) => {
      const b = e.target.closest('.chip');
      if (b) applyFilter(b);
    });
  }

  let io;
  function reveal() {
    const cards = [...gridEl.querySelectorAll('.card:not(.is-in)')];
    if (!('IntersectionObserver' in window) || reduced.matches) { cards.forEach((c) => c.classList.add('is-in')); return; }
    io = io || new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    cards.forEach((c, i) => { c.style.setProperty('--delay', `${(i % 2) * 0.08}s`); io.observe(c); });
  }

  let switching = 0;
  function applyFilter(btn) {
    if (btn.getAttribute('aria-pressed') === 'true') return;
    filtersEl.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c === btn)));
    const f = btn.dataset.filter;

    const apply = () => {
      let shown = 0;
      gridEl.querySelectorAll('.card').forEach((c) => {
        const ok = f === '*' || c.dataset.category === f;
        c.hidden = !ok;
        if (ok) { shown++; c.classList.add('is-in'); }
      });
      emptyEl.textContent = 'Nenhum projeto nesta categoria ainda.';
      emptyEl.hidden = shown > 0;
    };

    if (reduced.matches) { apply(); return; }
    const token = ++switching;
    gridEl.classList.add('is-switching');               // esmaece a grade, troca os cartões e revela de novo
    setTimeout(() => {
      if (token !== switching) return;
      apply();
      gridEl.classList.remove('is-switching');
    }, 220);
  }

  loadData().then((data) => { if (data) render(data); });
})();
