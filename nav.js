/* Menu hambúrguer (só aparece em celular/tablet; no desktop os links ficam na barra).
   Funciona na home (.nav) e na página de projeto (.pnav). */
(() => {
  const nav = document.querySelector('.nav, .pnav');
  const btn = nav && nav.querySelector('.nav__toggle, .pnav__toggle');
  if (!btn) return;

  const set = (open) => {
    nav.classList.toggle('is-open', open);
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
  };
  const isOpen = () => nav.classList.contains('is-open');

  btn.addEventListener('click', () => set(!isOpen()));
  nav.querySelectorAll('.nav__links a, .pnav__links a').forEach((a) => a.addEventListener('click', () => set(false)));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) { set(false); btn.focus(); } });
  document.addEventListener('pointerdown', (e) => { if (isOpen() && !nav.contains(e.target)) set(false); });
  ['(max-aspect-ratio: 1/1)', '(max-width: 900px)'].forEach((q) => matchMedia(q).addEventListener('change', () => set(false)));
})();
