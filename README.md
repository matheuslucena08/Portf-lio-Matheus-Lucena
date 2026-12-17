# Portfólio — Matheus Lucena

Site estático (HTML + CSS + JS, sem build obrigatório). A seção **Projetos** lê o arquivo
`content/portfolio.json`, e o painel **/admin** (Decap CMS) edita esse arquivo.
Cada salvamento no painel vira um commit no GitHub, e a hospedagem republica o site sozinha.

```
index.html            página (hero + projetos)
styles.css / work.css / about.css / contact.css / footer.css gerados a partir dos arquivos *.src.css  (python3 build.py)
hero-reveal.js        efeito do cursor na hero
projects.js           desenha filtros e cartões a partir do JSON
nav.js                menu hambúrguer (mobile)
content/portfolio.json   ← dados dos projetos (o CMS edita este arquivo)
img/projects/            ← capas dos projetos (o CMS envia as novas imagens para cá)
admin/                   ← painel do CMS (index.html + config.yml)
```

## Publicar em 5 passos (Netlify + GitHub — grátis)

1. Crie um repositório no **GitHub** e suba esta pasta.
2. Em `admin/config.yml`, troque `SEU-USUARIO/NOME-DO-REPOSITORIO` pelo seu repositório.
3. Crie uma conta no **Netlify**, escolha *Add new site → Import from Git* e selecione o repositório
   (build command: vazio · publish directory: `.`).
4. No Netlify: *Site configuration → Access control → OAuth → Install provider → GitHub*
   (crie um OAuth App no GitHub e cole o Client ID/Secret — o Netlify mostra o caminho).
5. Acesse `https://SEU-SITE/admin`, entre com o GitHub e pronto.

Outra hospedagem (Vercel, GitHub Pages, Hostinger…) também funciona; só muda a autenticação
(precisa de um servidor OAuth — veja https://decapcms.org/docs/backends-overview/).

## Como lançar um projeto

`/admin` → **Seção de projetos** → **Projetos** → *Adicionar projeto*: título, categoria, descrição,
capa (envie a imagem), link opcional → **Publicar**. Em ~1 minuto o site atualiza.
Arraste os projetos para mudar a ordem. Sem link, o cartão não é clicável.

**Capas:** use imagens de pelo menos **1566 × 1012 px** (2× o tamanho exibido) em `.webp` ou `.jpg`.
As capas que já estão no site foram recortadas do print do layout (baixa resolução) — substitua pelas originais.

## Testar localmente

```
python3 -m http.server 8000          # site em http://localhost:8000
npx decap-server                      # (em outro terminal) painel em http://localhost:8000/admin/
```
Abrir o `index.html` direto do disco também funciona: a seção usa uma cópia de segurança dos dados
(embutida no HTML). Depois de editar o JSON à mão, rode `python3 build.py` para atualizá-la.

## Nova categoria de filtro

1. `/admin` → Categorias → adicionar.
2. Em `admin/config.yml`, inclua o mesmo nome em `options:` da categoria dos projetos.
3. Commit — pronto. (Categoria sem projetos mostra "Nenhum projeto nesta categoria ainda.")

## Editar o visual

Edite `styles.src.css` (hero) ou `work.src.css` (projetos) em *px de design* (prancheta de 1800 px)
e rode `python3 build.py`. Fontes: o layout usa Century Gothic (licenciada); o site usa a TeX Gyre Adventor,
livre e quase idêntica. Se tiver licença da Century Gothic, troque os `@font-face` em `styles.src.css`.


## Seção "Sobre mim"
Textos em `index.html` (bloco `#sobre`), estilo em `about.src.css` (depois rode `python3 build.py`). A foto é `img/about-photo.png/.webp` (660×940, com transparência no trecho onde a cabeça cruza a moldura laranja). Para trocar por uma foto de maior resolução, mantenha a mesma proporção e o mesmo enquadramento.

## Seção "Entre em contato" (formulário)
O formulário usa o **Netlify Forms**: ao publicar no Netlify ele é detectado sozinho. Para receber os envios por e-mail: Netlify → *Forms* → *Form notifications* → *Add notification → Email*. Os envios também ficam guardados em *Forms*. Fora do Netlify (ou abrindo o arquivo do disco) o envio mostra a mensagem de erro, é esperado.
O fundo é `img/contact-bg.jpg/.webp` (desktop) e `img/contact-bg-m.*` (celular). Para trocar, use a foto original no mesmo enquadramento, sem texto nem formulário por cima.

## Rodapé
Textos e links em `index.html` (bloco `<footer>`); estilo em `footer.src.css`. Troque os endereços de Instagram, LinkedIn e Behance (comentário "TROQUE os endereços") e o ano do copyright quando precisar.

## Página de projeto (`projeto.html`)
Cada cartão da home abre `projeto.html?p=nome-do-projeto` (o endereço é criado a partir do título). A página lê o mesmo `content/portfolio.json` e mostra: etiqueta (categoria), título, descrição, capa, botão e as **páginas do projeto** empilhadas.
No painel `/admin`, em cada projeto, você preenche:
- **Páginas do projeto**: as imagens (de preferência 16:9, ex. 1920 × 1080) na ordem em que devem aparecer.
- **Link externo** (opcional): se preencher, aparece o botão "Acessar projeto" (o texto pode ser trocado em *Texto do botão*). Em branco, o botão some.
Contato e rodapé são compartilhados entre as duas páginas: edite `partials/contact.html` e `partials/footer.html` e rode `python3 build.py`.
Depois de mexer em qualquer `*.src.css`, nos `partials/` ou no JSON, rode sempre `python3 build.py`.

## Ajustes recentes
- Cabeçalho: fixo no topo (acompanha a rolagem), com efeito de vidro e só o traço inferior, na home e na página de projeto.
- Página de projeto: as imagens ficam com 48 px de margem de cada lado no desktop (16 px no celular), fundo preto puro. Envie as páginas em 1920 × 1080.
- Formulário: "Quantidade de funcionários" e "Orçamento esperado" viram listas de escolha. Para mudar as opções, edite `partials/contact.html` e rode `python3 build.py`.
