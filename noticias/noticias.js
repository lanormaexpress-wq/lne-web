(async function () {
    'use strict';
    const root = document.getElementById('noticias-root'); if (!root) return;
    const C = window.LNENewsContent, el = C.node;
    const path = location.pathname.replace(/\/+$/, '');
    if (path === '/noticias/archivo') {
        const params = new URLSearchParams(location.search);
        params.delete('pagina');
        params.delete('page');
        location.replace('/noticias' + (params.size ? '?' + params : ''));
        return;
    }
    const live = () => root.isConnected && location.pathname.replace(/\/+$/, '') === path;
    const initialData = JSON.parse(document.getElementById('lne-news-data')?.textContent || 'null');

    function link(label, href, className) { const a = el('a', label, className); a.href = href; return a; }

    function cover(doc, featured = false) {
        const img = el('img', '', 'lne-news-image');
        img.alt = doc.cover?.alt || doc.title || '';
        img.style.objectPosition = `${doc.cover?.x ?? 50}% ${doc.cover?.y ?? 50}%`;
        img.style.objectFit='cover';
        img.width = 960;
        img.height = 640;
        img.loading = featured ? 'eager' : 'lazy';
        img.decoding = 'async';
        if (featured) img.fetchPriority = 'high';
        img.src = C.media(doc.cover?.path, true) || '/noticias/imagenes/justicia.svg';
        return img;
    }

    const repository = window.LNENewsRepository;
    const recentLimit = 6;

    function publicNav() {
        const nav = el('nav', '', 'lne-news-navigation');
        nav.setAttribute('aria-label', 'Navegación editorial');
        const links = el('div', '', 'lne-news-nav-links');
        const params = new URLSearchParams(location.search);
        const active = params.get('categoria') || params.get('category');
        const latest = link('Últimas noticias', '/noticias');
        if (!active) latest.setAttribute('aria-current','page');
        links.append(latest);
        const more = el('details', '', 'lne-news-nav-more');
        const summary = el('summary', 'Más categorías');
        more.append(summary);
        more.addEventListener('pointerenter', event => {
            if (event.pointerType === 'mouse') more.open = true;
        });
        more.addEventListener('pointerleave', event => {
            if (event.pointerType === 'mouse' && !more.contains(document.activeElement)) more.open = false;
        });
        more.addEventListener('toggle', () => {
            document.removeEventListener('pointerdown',closeMoreOutside,true);
            if (more.open) document.addEventListener('pointerdown',closeMoreOutside,true);
        });
        function closeMoreOutside(event) {
            if (!more.contains(event.target)) more.open = false;
        }
        more.addEventListener('click', event => {
            if (event.target.closest('a')) more.open = false;
        });
        const moreLinks = el('div', '', 'lne-news-nav-more-links');
        more.append(moreLinks);
        for (const [index,category] of C.categories.entries()) {
            const item = link(category, '/noticias?categoria=' + encodeURIComponent(category));
            if (active === category) item.setAttribute('aria-current', 'page');
            if (index >= 3) {
                moreLinks.append(item.cloneNode(true));
                item.classList.add('lne-news-nav-mobile-category');
            }
            links.append(item);
        }
        if (moreLinks.querySelector('[aria-current]')) more.classList.add('has-active-category');
        if (moreLinks.childElementCount) links.append(more);
        const menu = el('button', '☰', 'lne-news-nav-toggle');
        menu.type = 'button';
        menu.setAttribute('aria-label','Menú de Noticias');
        links.id = 'lne-news-nav-links';
        menu.setAttribute('aria-controls',links.id);
        function setMenu(open) {
            menu.setAttribute('aria-expanded',String(open));
            nav.classList.toggle('is-menu-open',open);
            more.open = false;
        }
        setMenu(false);
        menu.onclick = () => setMenu(!nav.classList.contains('is-menu-open'));
        root.addEventListener('pointerdown', event => {
            if (nav.classList.contains('is-menu-open') && !nav.contains(event.target)) setMenu(false);
        });
        nav.addEventListener('keydown', event => {
            if (event.key !== 'Escape') return;
            if (more.open) { more.open = false; more.querySelector('summary').focus(); }
            else if (nav.classList.contains('is-menu-open')) { setMenu(false); menu.focus(); }
        });
        nav.addEventListener('focusout', event => {
            if (event.relatedTarget && !nav.contains(event.relatedTarget)) setMenu(false);
        });
        const form = el('form', '', 'lne-news-nav-search');
        form.setAttribute('role','search');
        form.setAttribute('aria-label','Buscador editorial');
        const input = el('input');
        input.type = 'search';
        input.name = 'q';
        input.value = params.get('q') || '';
        input.placeholder = 'Buscar noticias';
        input.setAttribute('aria-label', 'Buscar noticias');
        const submit = el('button', '', 'lne-news-nav-submit');
        submit.type = 'submit';
        submit.setAttribute('aria-label','Buscar noticias');
        const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        icon.setAttribute('viewBox','0 0 24 24');
        icon.setAttribute('aria-hidden','true');
        const shape = document.createElementNS(icon.namespaceURI, 'path');
        shape.setAttribute('d','M16 16l4 4M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z');
        icon.append(shape);
        submit.append(icon);
        form.append(submit, input);
        form.onsubmit = event => {
            event.preventDefault();
            const query = input.value.trim();
            window.LNERouter.navigate(query ? '/noticias?q=' + encodeURIComponent(query) : '/noticias');
        };
        nav.append(menu, links, form);
        animateSearch(input);
        return nav;
    }

    function animateSearch(input) {
        const desktop = matchMedia('(min-width: 851px) and (hover: hover) and (prefers-reduced-motion: no-preference)');
        const phrases = ['Buscar noticias','Actualidad jurídica','Noticias penales','Noticias laborales'];
        let index = 0;
        let length = phrases[0].length;
        let erasing = true;
        let timer;
        function reset() {
            clearTimeout(timer);
            index = 0;
            length = phrases[0].length;
            erasing = true;
            input.placeholder = phrases[0];
        }
        function step() {
            if (!input.isConnected || !live()) return;
            if (!desktop.matches || document.activeElement === input || input.value) {
                reset();
                return;
            }
            const phrase = phrases[index];
            length += erasing ? -1 : 1;
            input.placeholder = phrase.slice(0, length);
            if (length === 0) {
                index = (index + 1) % phrases.length;
                erasing = false;
                timer = setTimeout(step, 160);
            } else if (length === phrase.length) {
                erasing = true;
                timer = setTimeout(step, 1900);
            } else {
                timer = setTimeout(step, erasing ? 52 : 65);
            }
        }
        function resume() {
            reset();
            if (desktop.matches && !input.value) timer = setTimeout(step, 1900);
        }
        input.addEventListener('focus', reset);
        input.addEventListener('blur', resume);
        resume();
    }

    function editorialCard(story) {
        const doc = C.validate(story.document);
        const item = el('article', '', 'lne-news-row dossier-editorial-card');
        const cardLink = link('', '/noticias/' + doc.slug, 'dossier-card-link');
        const image = cover(doc);
        image.alt = '';
        const head = el('div', '', 'dossier-card-head');
        head.append(el('span', C.readingTime(doc), 'dossier-card-reading'),
            C.publicationTime(doc,story.published_at,''));
        cardLink.append(image,head,el('h3',doc.title));
        item.append(cardLink);
        return item;
    }

    function wideNewsCard(story) {
        const doc = C.validate(story.document);
        const item = el('article', '', 'lne-news-row lne-news-archive-card');
        const card = link('', '/noticias/' + doc.slug, 'lne-news-wide-link');
        const picture = el('div', '', 'lne-news-cover');
        const image = cover(doc);
        image.alt = '';
        picture.append(image);
        const meta = el('div', '', 'lne-news-wide-meta');
        meta.append(el('span',C.readingTime(doc),'lne-news-reading-badge'),
            C.publicationTime(doc,story.published_at));
        const titleArea = el('div','','lne-news-wide-title');
        card.setAttribute('aria-label',doc.title);
        titleArea.append(el('h3',doc.title));
        card.append(picture,meta,titleArea);
        item.append(card);
        return item;
    }

    function coverExcerpt(text, limit) {
        const characters = Array.from(text);
        if (characters.length <= limit) return text;
        const excerpt = characters.slice(0, limit - 1).join('');
        const boundary = excerpt.search(/\s+\S*$/u);
        return (boundary > 0 ? excerpt.slice(0, boundary) : excerpt) + '…';
    }

    function feature(story) {
        const doc = C.validate(story.document);
        const item = el('article', '', 'dossier-feature');
        const featuredLink = link('', '/noticias/' + doc.slug, 'dossier-feature-link');
        featuredLink.setAttribute('aria-label',doc.title);
        const media = el('div','','dossier-feature-media');
        const image = cover(doc, true);
        image.alt = doc.cover?.alt || '';
        media.append(image);
        const meta = el('div','','lne-news-wide-meta');
        meta.append(el('span',C.readingTime(doc),'lne-news-reading-badge'),C.publicationTime(doc,story.published_at));
        const copy = el('div', '', 'dossier-feature-copy');
        const title = el('h1', doc.title);
        title.style.setProperty('--feature-title-step',doc.title_size || 0);
        copy.append(title);
        media.append(meta);
        if (doc.summary) {
            copy.append(el('p', coverExcerpt(doc.summary, C.coverSummaryLimit), 'dossier-feature-summary'));
        }
        featuredLink.append(media,copy);
        item.append(featuredLink);
        return item;
    }

    function recentSection(stories, title, layout = 'recent', hasMore = false) {
        const section = el('section', '', layout === 'related' ? 'lne-news-related dossier-recent' : 'lne-news-secondary dossier-recent');
        const header = el('div', '', 'dossier-section-heading');
        header.append(el(layout === 'related' || layout === 'recent' ? 'h2' : 'h1', title));
        if (hasMore) header.append(link('Ver más noticias',
            layout === 'recent' ? '/noticias?archivo=1&pagina=2' : '/noticias?archivo=1', 'dossier-section-link'));
        const grid = el('div', '', layout === 'recent' || layout === 'archive' ? 'lne-news-archive-grid' : 'dossier-grid');
        grid.append(...stories.slice(0,recentLimit).map(layout === 'results' ? editorialCard : wideNewsCard));
        section.append(header, grid);
        return section;
    }

    function distinctStories(stories, excluded) {
        const seen = new Set(excluded ? [C.storyKey(excluded.document)] : []);
        return stories.filter(story => {
            const key = C.storyKey(story.document);
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    }

    function searchPager(page, total, pageSize, filters) {
        const nav = el('nav', '', 'lne-news-pagination');
        nav.setAttribute('aria-label','Páginas de resultados');
        const totalPages = Math.ceil(total / pageSize);
        function pageLink(label, number) {
            const params = new URLSearchParams(filters);
            if (number > 1) params.set('pagina', String(number));
            return link(label,'/noticias?' + params.toString());
        }
        if (page > 0) nav.append(pageLink('Página anterior',page));
        nav.append(el('span', 'Página ' + (page + 1) + ' de ' + totalPages));
        if (page + 1 < totalPages) nav.append(pageLink('Página siguiente',page + 2));
        return nav;
    }

    async function buildRelatedSection(current) {
        try {
            const result = await repository.list(0, 12);
            return recentSection(distinctStories(result.articles, current), 'Últimas noticias publicadas', 'related', result.total > recentLimit + 1);
        } catch (_) {
            return null;
        }
    }

    root.replaceChildren(el('p', 'Consultando la edición jurídica…', 'lne-news-status'));
    root.setAttribute('aria-busy', 'true');

    try {
        if (path === '/noticias') {
            const params = new URLSearchParams(location.search);
            const search = (params.get('q') || '').trim();
            const category = params.get('categoria') || params.get('category') || '';
            const filtered = Boolean(search || category);
            const archive = params.get('archivo') === '1';
            const browsing = filtered || archive;
            const requested = Number(params.get('pagina') || 1);
            const page = browsing && Number.isInteger(requested) && requested > 0 ? requested - 1 : 0;
            const pageSize = browsing ? recentLimit : recentLimit + 1;
            const result = initialData || await repository.list(page,pageSize,search,category,archive && !filtered);
            if (!live()) return;

            root.classList.add('lne-news-front');
            root.replaceChildren(publicNav());
            document.title = 'Últimas noticias | La Norma Express';

            if (archive && !filtered) {
                const section = recentSection(result.articles, 'Más noticias', 'archive');
                section.querySelector('.dossier-section-heading').append(link('Volver a Últimas noticias', '/noticias'));
                if (!result.articles.length) section.append(el('p','No hay noticias en esta página.','lne-news-empty'));
                root.append(section);
                if (result.total > pageSize) root.append(searchPager(page,result.total,pageSize,{ archivo:'1' }));
            } else if (filtered) {
                const filterBar = el('div', '', 'lne-news-active-filters');
                filterBar.append(el('span', search ? 'Resultados para «' + search + '»' : category),
                    link('Quitar filtro', '/noticias', 'lne-news-clear-filters'));
                root.append(filterBar);
                if (result.articles.length) {
                    root.append(recentSection(result.articles, 'Resultados', 'results'));
                } else {
                    root.append(el('p','No se encontraron noticias con esos criterios.','lne-news-empty'));
                }
                if (result.total > pageSize) {
                    root.append(searchPager(page,result.total,pageSize,{
                        ...(search ? { q:search } : {}), ...(category ? { categoria:category } : {})
                    }));
                }
            } else if (result.articles.length) {
                const [featured, ...recent] = result.articles;
                root.append(feature(featured));
                if (recent.length) root.append(recentSection(recent, 'Noticias recientes', 'recent', result.total > pageSize));
            } else {
                const empty = el('div', '', 'lne-news-empty');
                empty.append(el('h2','La próxima edición empieza aquí'),
                    el('p','Cuando el equipo editorial publique su primera noticia, la encontrarás en este espacio.'));
                root.append(empty);
            }

        } else if (path === '/noticias/preview') {
            // New Tab Fullscreen Preview
            document.title = 'Vista previa — Sin publicar | La Norma Express';
            let previewPayload = null;
            try {
                const stored = sessionStorage.getItem('lne_news_preview') || localStorage.getItem('lne_news_preview');
                if (stored) previewPayload = JSON.parse(stored);
            } catch (_) {}

            if (!previewPayload) {
                const empty = el('div', '', 'lne-news-empty');
                empty.append(
                    el('p', 'VISTA PREVIA DE NOTICIAS', 'lne-news-eyebrow'),
                    el('h1', 'No hay ninguna vista previa activa'),
                    el('p', 'Abre el editor de Noticias en el panel de administración y pulsa «Previsualizar» para cargar el borrador.'),
                    link('Ir al Administrador de Noticias', '/admin/noticias', 'lne-news-back')
                );
                root.replaceChildren(empty);
                return;
            }

            const doc = C.validate(previewPayload.document || previewPayload);
            const previewBanner = el('div', '', 'lne-news-preview-banner');
            const previewInner = el('div', '', 'lne-news-preview-banner-inner');
            previewInner.append(
                el('strong', 'Vista previa — Sin publicar', 'lne-news-preview-title'),
                el('span', 'Este borrador refleja fielmente los cambios pendientes del editor y no es accesible al público.')
            );
            previewBanner.append(previewInner);

            const article = C.article(doc, { publishedAt:previewPayload.publishedAt });

            root.replaceChildren(previewBanner, article);

        } else {
            // Single article detail
            const slug = path.slice('/noticias/'.length);
            const story = initialData || await repository.findBySlug(slug);
            if (!live()) return;

            const doc = C.validate(story.document);
            const article = C.article(doc,{publishedAt:story.published_at});
            document.title = `${doc.title} | La Norma Express`;

            root.classList.add('lne-news-story');
            root.replaceChildren(publicNav(), article);
            const relatedSection = await buildRelatedSection(story);
            if (live() && relatedSection) root.append(relatedSection);
        }
    } catch (error) {
        if (!live()) return;
        document.title = 'Noticias | La Norma Express';
        const message = el('div', '', 'lne-news-empty');
        message.setAttribute('role', 'alert');
        message.append(
            el('p', 'LA NORMA EXPRESS / NOTICIAS', 'lne-news-eyebrow'),
            el('h1', error.status === 404 ? 'No encontramos esta noticia' : 'La edición no está disponible'),
            el('p', error.message || 'Ocurrió un error al cargar el contenido.'),
            link('Volver a Noticias', '/noticias', 'lne-news-back')
        );
        const retry = el('button', 'Volver a intentar', 'lne-news-retry');
        retry.type = 'button';
        retry.onclick = () => location.reload();
        message.append(retry);
        root.replaceChildren(message);
    } finally {
        if (root.isConnected) root.removeAttribute('aria-busy');
        root.addEventListener('click', event => {
            const a = event.target.closest('a');
            if (!a || a.dataset.lneRouterBound || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || a.target) return;
            if (a.origin === location.origin && /^\/noticias(?:\/|$)/.test(a.pathname)) {
                event.preventDefault();
                window.LNERouter.navigate(a.pathname + a.search);
            }
        });
    }
})();
