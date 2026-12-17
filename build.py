#!/usr/bin/env python3
"""Gera os CSS finais, monta as páginas e embute a cópia de segurança dos projetos.

  python3 build.py

 • *.src.css  → *.css   px de design (prancheta) viram calc(N * var(--u)); "Npx" → escalável · "Nrpx" → px reais
     styles (hero) · work (projetos) · about (sobre mim) · contact (contato) · footer (rodapé) · project (página de projeto)
 • partials/contact.html e partials/footer.html → copiados para index.html e projeto.html
   (blocos entre <!--partial:nome--> e <!--/partial:nome-->; {{home}} vira "" na home e "index.html" na página de projeto)
 • content/portfolio.json → <script id="portfolio-seed"> de index.html e projeto.html
   (cópia usada só quando a página é aberta direto do disco, sem servidor; o site publicado lê o JSON ao vivo)
"""
import json, re

def convert(css, keep_borders=True):
    out = []
    for line in css.split('\n'):
        if any(k in line for k in ('url(', '--u:', '@media', 'height: 1301px')) or line.strip().startswith('/*'):
            out.append(line); continue
        def conv(m):
            v = float(m.group(1))
            if v == 0: return '0'
            if keep_borders and v <= 1.5 and 'border' in m.string[max(0, m.start() - 30):m.start()]:
                return m.group(0)
            return f'calc({m.group(1)} * var(--u))'
        line = re.sub(r'(?<![\w.#-])(\d+(?:\.\d+)?)px', conv, line)
        line = re.sub(r'(?<![\w.#-])(\d+(?:\.\d+)?)rpx', r'\1px', line)
        out.append(line)
    return '\n'.join(out)

# hero: só a parte antes de "/* @mobile */" é convertida (o resto já está em px reais / unidades fluidas)
src = open('styles.src.css').read()
desk, sep, mob = src.partition('/* @mobile */')
desk = convert(desk).replace('height: 1301px', 'height: calc(1301 * var(--u))')
open('styles.css', 'w').write(desk + sep + mob)

for name in ('work', 'about', 'contact', 'footer', 'project'):
    open(f'{name}.css', 'w').write(convert(open(f'{name}.src.css').read()))

# partials
parts = {n: open(f'partials/{n}.html', encoding='utf-8').read() for n in ('contact', 'footer')}
data = json.load(open('content/portfolio.json', encoding='utf-8'))
seed = json.dumps(data, ensure_ascii=False, indent=2).replace('</', '<\\/')
for page, home in (('index.html', ''), ('projeto.html', 'index.html')):
    html = open(page, encoding='utf-8').read()
    for n, body in parts.items():
        html = re.sub(rf'(<!--partial:{n}-->).*?(<!--/partial:{n}-->)',
                      lambda m: m.group(1) + '\n' + body.replace('{{home}}', home).rstrip() + '\n' + m.group(2), html, flags=re.S)
    html = re.sub(r'(<script type="application/json" id="portfolio-seed">).*?(</script>)',
                  lambda m: m.group(1) + '\n' + seed + '\n  ' + m.group(2), html, flags=re.S)
    open(page, 'w', encoding='utf-8').write(html)
print('ok: CSS, partials e cópia de segurança atualizados')
