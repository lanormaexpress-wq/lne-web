(async function () {
    'use strict';
    const root = document.getElementById('noticias-root'); if (!root) return;
    const C = window.LNENewsContent, el = C.node;
    const date = value => new Intl.DateTimeFormat('es-PE', { dateStyle:'long', timeZone:'America/Lima' }).format(new Date(value));
    const path = location.pathname.replace(/\/+$/, '');
    const live = () => root.isConnected && location.pathname.replace(/\/+$/, '') === path;
    function link(label, href, className) { const a = el('a', label, className); a.href = href; return a; }
    function meta(story) {
        const div = el('div', '', 'lne-news-meta'), time = el('time', date(story.published_at)); time.dateTime = story.published_at;
        div.append(el('span', story.document.category, 'lne-news-category'), time); return div;
    }
    function cover(doc) { const img = el('img', '', 'lne-news-image'); img.src = C.media(doc.cover?.path); img.alt = doc.cover?.alt || ''; img.style.objectPosition = `${doc.cover?.x ?? 50}% ${doc.cover?.y ?? 50}%`; img.width = 960; img.height = 640; return img; }
    function card(story, featured = false) {
        const doc = C.validate(story.document), article = el('article', '', featured ? 'lne-news-feature' : 'lne-news-row');
        const picture = link('', `/noticias/${doc.slug}`, 'lne-news-cover'); picture.setAttribute('aria-label', `Leer: ${doc.title}`); picture.append(cover(doc));
        const body = el('div', '', 'lne-news-card-body'); if (featured) body.append(el('p', 'EN PRIMER PLANO', 'lne-news-eyebrow'));
        const title = el('h2'); title.append(link(doc.title, `/noticias/${doc.slug}`));
        body.append(meta(story), title, el('p', doc.summary, 'lne-news-description'), link('Leer el análisis →', `/noticias/${doc.slug}`, 'lne-news-read'));
        article.append(picture, body); return article;
    }
    function pager(page, total) {
        const nav = el('nav', '', 'lne-news-pagination'); nav.setAttribute('aria-label', 'Archivo de Noticias');
        if (page > 1) nav.append(link('← Más recientes', `/noticias/archivo?pagina=${page - 1}`));
        else nav.append(link('← Últimas noticias', '/noticias'));
        nav.append(el('span', `Página ${page + 1} de ${Math.max(1, Math.ceil(total / 4))}`));
        if ((page + 1) * 4 < total) nav.append(link('Anteriores →', `/noticias/archivo?pagina=${page + 1}`));
        return nav;
    }
    root.replaceChildren(el('p', 'Consultando la edición…', 'lne-news-status')); root.setAttribute('aria-busy', 'true');
    try {
        if (path === '/noticias' || path === '/noticias/archivo') {
            const archive = path.endsWith('/archivo');
            const requested = Number(new URLSearchParams(location.search).get('pagina') || 1);
            const page = archive && Number.isInteger(requested) && requested >= 1 ? requested : 0;
            const result = await window.LNENewsRepository.list(page); if (!live()) return;
            root.replaceChildren(); document.title = `${archive ? 'Archivo de Noticias' : 'Noticias'} | La Norma Express`;
            const intro = el('div', '', 'lne-news-intro');
            intro.append(el('p', 'LA NORMA EXPRESS · ACTUALIDAD JURÍDICA', 'lne-news-eyebrow'), el('h1', archive ? 'Archivo de Noticias' : 'Noticias, con criterio.'), el('p', archive ? 'Consulta nuestras ediciones anteriores.' : 'Los hechos, su contexto jurídico y lo que significan para ti.', 'lne-news-lead'));
            root.append(intro);
            if (!result.articles.length) {
                const empty = el('div', '', 'lne-news-empty'); empty.append(el('h2', archive ? 'No hay más noticias en esta página' : 'La próxima edición empieza aquí'), el('p', archive ? 'Regresa a las noticias más recientes para continuar la lectura.' : 'Cuando el equipo editorial publique su primera noticia, la encontrarás en este espacio.'), link('Volver a Noticias', '/noticias', 'lne-news-back')); root.append(empty); return;
            }
            if (archive) { const list = el('section', '', 'lne-news-secondary'); list.setAttribute('aria-label', 'Noticias anteriores'); list.append(...result.articles.map(story => card(story))); root.append(list, pager(page, result.total)); }
            else {
                root.append(card(result.articles[0], true));
                if (result.articles.length > 1) {
                    const secondary = el('section', '', 'lne-news-secondary'); secondary.setAttribute('aria-label', 'También en esta edición');
                    secondary.append(el('h2', 'También en esta edición', 'lne-news-section-title'), ...result.articles.slice(1).map(story => card(story))); root.append(secondary);
                }
                if (result.total > 4) root.append(link('Explorar el archivo de Noticias →', '/noticias/archivo', 'lne-news-archive-link'));
            }
        } else {
            const story = await window.LNENewsRepository.findBySlug(path.slice('/noticias/'.length)); if (!live()) return;
            const doc = C.validate(story.document), article = el('article', '', 'lne-news-detail');
            document.title = `${doc.title} | La Norma Express`; root.replaceChildren(link('← Volver a Noticias', '/noticias', 'lne-news-back'));
            const heading = el('div', '', 'lne-news-article-heading');
            heading.append(meta(story), el('h1', doc.title), el('p', doc.subtitle || doc.summary, 'lne-news-lead'), el('p', `Por ${doc.author_name} · La Norma Express`, 'lne-news-byline'));
            article.append(heading, C.figure(doc.cover, true), C.body(doc), link('← Volver a Noticias', '/noticias', 'lne-news-back')); root.append(article);
        }
    } catch (error) {
        if (!live()) return;
        document.title = 'Noticias | La Norma Express';
        const message = el('div', '', 'lne-news-empty'); message.setAttribute('role', 'alert');
        message.append(el('p', 'LA NORMA EXPRESS / NOTICIAS', 'lne-news-eyebrow'), el('h1', error.status === 404 ? 'No encontramos esta noticia' : 'La edición no está disponible'), el('p', error.message), link('Volver a Noticias', '/noticias', 'lne-news-back'));
        const retry = el('button', 'Volver a intentar', 'lne-news-retry'); retry.type = 'button'; retry.onclick = () => location.reload(); message.append(retry); root.replaceChildren(message);
    } finally {
        if (root.isConnected) root.removeAttribute('aria-busy');
        root.addEventListener('click', event => {
            const a = event.target.closest('a');
            if (!a || a.dataset.lneRouterBound || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || a.target) return;
            if (a.origin === location.origin && /^\/noticias(?:\/|$)/.test(a.pathname)) { event.preventDefault(); window.LNERouter.navigate(a.pathname + a.search); }
        });
    }
})();
