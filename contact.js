/* Formulário de contato — envia via Netlify Forms (sem servidor próprio). */
(function () {
  'use strict';
  var form = document.querySelector('[data-contact-form]');
  if (!form) return;
  var btn = form.querySelector('.contact__send');
  var status = form.querySelector('.contact__status');
  var label = btn.textContent;

  function say(msg, state) { status.textContent = msg; if (state) status.dataset.state = state; else delete status.dataset.state; }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var bad = false;
    ['name', 'email', 'message'].forEach(function (n) {
      var f = form.elements[n]; var ok = f.value.trim() !== '' && (n !== 'email' || /^\S+@\S+\.\S+$/.test(f.value.trim()));
      f.setAttribute('aria-invalid', ok ? 'false' : 'true'); if (!ok) bad = true;
    });
    if (bad) { say('Preencha nome, e-mail válido e a descrição do projeto.', 'error'); return; }

    btn.disabled = true; btn.textContent = 'Enviando…'; say('');
    var body = new URLSearchParams(new FormData(form)).toString();
    fetch(form.getAttribute('action') || '/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body })
      .then(function (r) { if (!r.ok) throw new Error(r.status); form.reset(); say('Mensagem enviada! Responderei em breve.', 'ok'); btn.textContent = 'Enviado ✓'; setTimeout(function () { btn.textContent = label; btn.disabled = false; }, 4000); })
      .catch(function () { say('Não consegui enviar agora. Tente de novo em instantes.', 'error'); btn.textContent = label; btn.disabled = false; });
  });
  form.addEventListener('input', function (e) { if (e.target.getAttribute('aria-invalid')) e.target.setAttribute('aria-invalid', 'false'); });
})();
