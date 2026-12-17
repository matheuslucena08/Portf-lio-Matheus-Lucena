/* Página de projeto: lê content/portfolio.json (o mesmo arquivo que o CMS edita) e monta o projeto pedido em ?p=nome-do-projeto. */
(() => {
  'use strict';
  const root = document.querySelector('[data-project]');
  if (!root) return;

  const slugify = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

  async function loadData() {
    try {
      const res = await fetch(root.dataset.src, { cache: 'no-cache' });
      if (!res.ok) throw new Error(res.status);
      return await res.json();
    } catch (e) {
      const seed = document.getElementById('portfolio-seed');
      try { return seed ? JSON.parse(seed.textContent) : null; } catch (_) { return null; }
    }
  }

  function missing() {
    root.querySelector('[data-hero]').hidden = true;
    root.querySelector('[data-missing]').hidden = false;
    document.title = 'Projeto não encontrado — Matheus Lucena';
  }

  function show(p) {
    // textContent em tudo: o que vier do CMS nunca vira HTML
    root.querySelectorAll('[data-bind]').forEach((n) => { n.textContent = p[n.dataset.bind] || ''; });
    document.title = `${p.title} — Matheus Lucena`;
    const meta = document.querySelector('meta[name="description"]');
    if (meta && p.description) meta.content = p.description;

    const fig = root.querySelector('[data-cover]');
    if (p.image) {
      const img = fig.querySelector('img');
      img.src = p.image; img.alt = p.image_alt || p.title || '';
      fig.hidden = false;
    }

    const btn = root.querySelector('[data-btn]');
    const link = p.link && String(p.link).trim();
    if (link) {
      btn.href = link;
      if (/^https?:/i.test(link)) { btn.target = '_blank'; btn.rel = 'noopener'; }
      btn.firstChild.textContent = (p.button_label && p.button_label.trim() ? p.button_label.trim() : 'Acessar projeto') + ' ';
      btn.hidden = false;
    }

    const gal = root.querySelector('[data-gallery]');
    gal.textContent = '';
    (p.gallery || []).forEach((g, i) => {
      const src = typeof g === 'string' ? g : g && g.image;
      if (!src) return;
      const img = document.createElement('img');
      img.src = src;
      img.alt = (g && g.alt) || `${p.title} — página ${i + 1}`;
      img.width = 1920; img.height = 1080;
      img.decoding = 'async';
      if (i > 0) img.loading = 'lazy';
      gal.appendChild(img);
    });
  }

  loadData().then((data) => {
    const list = (data && data.projects) || [];
    const want = new URLSearchParams(location.search).get('p');
    const p = want && list.find((x) => (x.slug && slugify(x.slug) === slugify(want)) || slugify(x.title) === slugify(want));
    if (p) show(p); else missing();
  });
})();
