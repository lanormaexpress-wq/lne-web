(async function () {
    'use strict';
    const root = document.getElementById('noticias-root'); if (!root) return;
    const C = window.LNENewsContent, el = C.node;
    const date = value => {
        try {
            return new Intl.DateTimeFormat('es-PE', { dateStyle:'long', timeZone:'America/Lima' }).format(new Date(value));
        } catch (_) { return value || ''; }
    };
    const path = location.pathname.replace(/\/+$/, '');
    const live = () => root.isConnected && location.pathname.replace(/\/+$/, '') === path;

    function link(label, href, className) { const a = el('a', label, className); a.href = href; return a; }

    function meta(story) {
        const div = el('div', '', 'lne-news-meta');
        const pubDate = story.published_at || new Date().toISOString();
        const time = el('time', date(pubDate));
        time.dateTime = pubDate;
        div.append(el('span', story.document.category || 'Actualidad jurídica', 'lne-news-category'), time);
        return div;
    }

    function cover(doc) {
        const img = el('img', '', 'lne-news-image');
        img.src = C.media(doc.cover?.path) || '/noticias/imagenes/justicia.svg';
        img.alt = doc.cover?.alt || doc.title || '';
        img.style.objectPosition = `${doc.cover?.x ?? 50}% ${doc.cover?.y ?? 50}%`;
        img.width = 960;
        img.height = 640;
        img.loading = 'lazy';
        return img;
    }

    function card(story, featured = false, modifier = '') {
        const doc = C.validate(story.document);
        const article = el('article', '', (featured ? 'lne-news-feature' : 'lne-news-row') + (modifier ? ` ${modifier}` : ''));
        const picture = link('', `/noticias/${doc.slug}`, 'lne-news-cover');
        picture.setAttribute('aria-label', `Leer: ${doc.title}`);
        picture.append(cover(doc));

        const body = el('div', '', 'lne-news-card-body');
        if (featured) body.append(el('p', 'EN PRIMER PLANO', 'lne-news-eyebrow'));

        const title = el('h2');
        title.append(link(doc.title, `/noticias/${doc.slug}`));

        const byline = el('span', `Por ${doc.author_name || 'Redacción La Norma Express'}`, 'lne-news-author');
        const metaDiv = meta(story);
        metaDiv.append(byline);

        body.append(metaDiv, title, el('p', doc.summary || doc.subtitle, 'lne-news-description'), link('Leer el análisis →', `/noticias/${doc.slug}`, 'lne-news-read'));
        article.append(picture, body);
        return article;
    }

    function pager(page, total, baseUrl = '/noticias/archivo', queryParams = {}) {
        const nav = el('nav', '', 'lne-news-pagination');
        nav.setAttribute('aria-label', 'Paginación de Noticias');
        const totalPages = Math.max(1, Math.ceil(total / 12));

        const makeUrl = p => {
            const params = new URLSearchParams(queryParams);
            params.set('pagina', p);
            return `${baseUrl}?${params.toString()}`;
        };

        if (page > 0) {
            nav.append(link('← Más recientes', makeUrl(page)));
        } else {
            nav.append(link('← Últimas noticias', '/noticias'));
        }

        nav.append(el('span', `Página ${page + 1} de ${totalPages} (${total} noticias)`));

        if ((page + 1) < totalPages) {
            nav.append(link('Anteriores →', makeUrl(page + 2)));
        }
        return nav;
    }

    function shareBar(doc, fullUrl) {
        const bar = el('div', '', 'lne-news-share-bar');
        bar.append(el('span', 'Compartir este análisis:', 'lne-news-share-label'));
        const actions = el('div', '', 'lne-news-share-actions');

        const copyBtn = el('button', 'Copiar enlace', 'lne-news-share-btn');
        copyBtn.type = 'button';
        copyBtn.onclick = async () => {
            try {
                await navigator.clipboard.writeText(fullUrl);
                const prevText = copyBtn.textContent;
                copyBtn.textContent = '¡Copiado!';
                setTimeout(() => { copyBtn.textContent = prevText; }, 2000);
            } catch (_) {
                prompt('Copia el enlace permanente:', fullUrl);
            }
        };

        const titleEncoded = encodeURIComponent(doc.title + ' | La Norma Express');
        const urlEncoded = encodeURIComponent(fullUrl);

        const wa = el('a', 'WhatsApp', 'lne-news-share-btn');
        wa.href = `https://api.whatsapp.com/send?text=${titleEncoded}%20${urlEncoded}`;
        wa.target = '_blank';
        wa.rel = 'noopener noreferrer';

        const li = el('a', 'LinkedIn', 'lne-news-share-btn');
        li.href = `https://www.linkedin.com/sharing/share-offsite/?url=${urlEncoded}`;
        li.target = '_blank';
        li.rel = 'noopener noreferrer';

        const tw = el('a', 'X (Twitter)', 'lne-news-share-btn');
        tw.href = `https://twitter.com/intent/tweet?text=${titleEncoded}&url=${urlEncoded}`;
        tw.target = '_blank';
        tw.rel = 'noopener noreferrer';

        actions.append(copyBtn, wa, li, tw);
        bar.append(actions);
        return bar;
    }

    async function buildRelatedSection(currentSlug, currentCategory) {
        try {
            const result = await window.LNENewsRepository.list(0, 6, '', currentCategory);
            const candidates = (result.articles || []).filter(s => s.slug !== currentSlug).slice(0, 3);
            if (!candidates.length) return null;

            const section = el('section', '', 'lne-news-related');
            section.append(el('h2', 'Noticias y análisis relacionados', 'lne-news-section-title'));
            const grid = el('div', '', 'lne-news-related-grid');

            for (const story of candidates) {
                const doc = C.validate(story.document);
                const item = el('article', '', 'lne-news-related-card');
                const pic = link('', `/noticias/${doc.slug}`, 'lne-news-cover');
                pic.append(cover(doc));
                const b = el('div', '', 'lne-news-related-body');
                b.append(el('span', doc.category, 'lne-news-category'));
                const h3 = el('h3');
                h3.append(link(doc.title, `/noticias/${doc.slug}`));
                b.append(h3, el('time', date(story.published_at)));
                item.append(pic, b);
                grid.append(item);
            }
            section.append(grid);
            return section;
        } catch (_) {
            return null;
        }
    }

    root.replaceChildren(el('p', 'Consultando la edición jurídica…', 'lne-news-status'));
    root.setAttribute('aria-busy', 'true');

    try {
        if (path === '/noticias' || path === '/noticias/archivo') {
            const archive = path.endsWith('/archivo');
            const searchParams = new URLSearchParams(location.search);
            const search = searchParams.get('q') || '';
            const category = searchParams.get('categoria') || searchParams.get('category') || '';
            const requested = Number(searchParams.get('pagina') || searchParams.get('page') || 1);
            const page = archive && Number.isInteger(requested) && requested >= 1 ? requested - 1 : 0;
            const pageSize = archive ? 12 : 7;

            const result = await window.LNENewsRepository.list(page, pageSize, search, category);
            if (!live()) return;

            root.replaceChildren();
            document.title = `${archive ? 'Archivo de Noticias' : 'Noticias'} | La Norma Express`;

            const intro = el('div', '', 'lne-news-intro');
            const eyebrow = el('p', 'LA NORMA EXPRESS · PERIODISMO JURÍDICO RIGUROSO', 'lne-news-eyebrow');
            const h1 = el('h1', archive ? 'Archivo de Noticias' : 'Noticias, con criterio y rigor.');
            const lead = el('p', archive
                ? 'Consulta las ediciones anteriores, busca por materia jurídica o revisa el registro histórico de publicaciones.'
                : 'Los hechos, su contexto procesal y su impacto práctico para la ciudadanía y las organizaciones.', 'lne-news-lead');
            intro.append(eyebrow, h1, lead);
            root.append(intro);

            if (archive) {
                // Toolbar for Search & Category filter
                const toolbar = el('div', '', 'lne-news-archive-toolbar');
                const form = el('form', '', 'lne-news-search-form');
                form.onsubmit = e => {
                    e.preventDefault();
                    const input = form.querySelector('[name="q"]');
                    const sel = form.querySelector('[name="categoria"]');
                    const nextParams = new URLSearchParams();
                    if (input?.value.trim()) nextParams.set('q', input.value.trim());
                    if (sel?.value) nextParams.set('categoria', sel.value);
                    nextParams.set('pagina', '1');
                    window.LNERouter.navigate('/noticias/archivo?' + nextParams.toString());
                };

                const searchWrap = el('div', '', 'lne-news-search-input-wrap');
                const searchInput = el('input');
                searchInput.type = 'search';
                searchInput.name = 'q';
                searchInput.id = 'news-search-input';
                searchInput.placeholder = 'Buscar por título, materia o contenido…';
                searchInput.value = search;
                searchInput.setAttribute('aria-label', 'Buscar noticias en el archivo');
                searchWrap.append(searchInput);

                const selectWrap = el('div', '', 'lne-news-category-select-wrap');
                const select = el('select');
                select.name = 'categoria';
                select.id = 'news-category-select';
                select.setAttribute('aria-label', 'Filtrar por categoría');

                const defaultOpt = el('option', 'Todas las categorías');
                defaultOpt.value = '';
                select.append(defaultOpt);

                const categoryList = result.categories || [
                    'Justicia digital', 'Derecho laboral', 'Consumidor', 'Gestión pública',
                    'Derecho constitucional', 'Derecho tributario', 'Contratación pública',
                    'Derecho civil', 'Tecnología y derecho'
                ];
                for (const cat of categoryList) {
                    const opt = el('option', cat);
                    opt.value = cat;
                    if (cat.toLowerCase() === category.toLowerCase()) opt.selected = true;
                    select.append(opt);
                }
                select.onchange = () => form.dispatchEvent(new Event('submit', { cancelable:true }));
                selectWrap.append(select);

                const submitBtn = el('button', 'Buscar', 'lne-news-search-submit');
                submitBtn.type = 'submit';

                form.append(searchWrap, selectWrap, submitBtn);
                toolbar.append(form);

                if (search || category) {
                    const activeFilters = el('div', '', 'lne-news-active-filters');
                    activeFilters.append(el('span', `Filtros activos: ${search ? `«${search}» ` : ''}${category ? `[${category}]` : ''}`));
                    const clearBtn = link('Limpiar filtros', '/noticias/archivo', 'lne-news-clear-filters');
                    activeFilters.append(clearBtn);
                    toolbar.append(activeFilters);
                }
                root.append(toolbar);

                if (!result.articles.length) {
                    const empty = el('div', '', 'lne-news-empty');
                    empty.append(
                        el('h2', 'No se encontraron noticias con los criterios seleccionados'),
                        el('p', 'Prueba con otros términos de búsqueda o selecciona otra categoría.'),
                        link('Ver todas las noticias del archivo', '/noticias/archivo', 'lne-news-back')
                    );
                    root.append(empty);
                    return;
                }

                const list = el('section', '', 'lne-news-secondary lne-news-archive-grid');
                list.setAttribute('aria-label', 'Noticias anteriores');
                list.append(...result.articles.map(story => card(story, false, 'lne-news-archive-card')));
                root.append(list, pager(page, result.total, '/noticias/archivo', { ...(search ? { q:search } : {}), ...(category ? { categoria:category } : {}) }));

            } else {
                // Portada
                if (!result.articles.length) {
                    const empty = el('div', '', 'lne-news-empty');
                    empty.append(
                        el('h2', 'La próxima edición empieza aquí'),
                        el('p', 'Cuando el equipo editorial publique su primera noticia, la encontrarás en este espacio.'),
                        link('Volver a inicio', '/', 'lne-news-back')
                    );
                    root.append(empty);
                    return;
                }

                // Lead hero story (1 story)
                const leadStory = result.articles[0];
                root.append(card(leadStory, true));

                // 6 additional stories (editorial layout: total up to 7 without duplicates)
                if (result.articles.length > 1) {
                    const secondary = el('section', '', 'lne-news-secondary');
                    secondary.setAttribute('aria-label', 'Noticias recientes');

                    const sectionHeader = el('div', '', 'lne-news-section-header');
                    sectionHeader.append(
                        el('h2', 'Actualidad Jurídica Destacada', 'lne-news-section-title'),
                        link('Ver archivo completo →', '/noticias/archivo', 'lne-news-section-link')
                    );
                    secondary.append(sectionHeader);

                    const grid = el('div', '', 'lne-news-editorial-grid');
                    const additional = result.articles.slice(1, 7);
                    grid.append(...additional.map(story => card(story, false)));
                    secondary.append(grid);
                    root.append(secondary);
                }

                // CTA Button: Ver todas las noticias
                const ctaWrap = el('div', '', 'lne-news-archive-cta');
                const ctaBtn = link('Ver todas las noticias →', '/noticias/archivo', 'lne-news-archive-button lne-news-archive-link');
                ctaWrap.append(ctaBtn);
                root.append(ctaWrap);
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

            const doc = C.validate(previewPayload);
            const previewBanner = el('div', '', 'lne-news-preview-banner');
            const previewInner = el('div', '', 'lne-news-preview-banner-inner');
            previewInner.append(
                el('strong', 'Vista previa — Sin publicar', 'lne-news-preview-title'),
                el('span', 'Este borrador refleja fielmente los cambios pendientes del editor y no es accesible al público.')
            );
            previewBanner.append(previewInner);

            const article = el('article', '', 'lne-news-detail');
            const heading = el('div', '', 'lne-news-article-heading');
            const previewMeta = el('div', '', 'lne-news-meta');
            previewMeta.append(
                el('span', doc.category || 'Borrador editorial', 'lne-news-category'),
                el('time', date(new Date().toISOString()))
            );
            heading.append(
                previewMeta,
                el('h1', doc.title),
                el('p', doc.subtitle || doc.summary, 'lne-news-lead'),
                el('p', `Por ${doc.author_name || 'Redacción editorial'} · La Norma Express`, 'lne-news-byline')
            );
            article.append(heading, C.figure(doc.cover, true), C.body(doc));

            root.replaceChildren(previewBanner, article);

        } else {
            // Single article detail
            const slug = path.slice('/noticias/'.length);
            const story = await window.LNENewsRepository.findBySlug(slug);
            if (!live()) return;

            const doc = C.validate(story.document);
            const article = el('article', '', 'lne-news-detail');
            document.title = `${doc.title} | La Norma Express`;

            const breadcrumbs = el('nav', '', 'lne-news-breadcrumbs');
            breadcrumbs.append(
                link('Inicio', '/'),
                el('span', ' / '),
                link('Noticias', '/noticias'),
                el('span', ' / '),
                link(doc.category, `/noticias/archivo?categoria=${encodeURIComponent(doc.category)}`)
            );

            root.replaceChildren(link('← Volver a Noticias', '/noticias', 'lne-news-back'), breadcrumbs);

            const heading = el('div', '', 'lne-news-article-heading');
            heading.append(
                meta(story),
                el('h1', doc.title),
                el('p', doc.subtitle || doc.summary, 'lne-news-lead'),
                el('p', `Por ${doc.author_name || 'Redacción La Norma Express'} · La Norma Express`, 'lne-news-byline')
            );

            const fullUrl = location.origin + `/noticias/${doc.slug}`;
            const share = shareBar(doc, fullUrl);

            article.append(heading, C.figure(doc.cover, true), C.body(doc), share);

            // Related news section
            const relatedSection = await buildRelatedSection(doc.slug, doc.category);
            if (relatedSection) article.append(relatedSection);

            article.append(link('← Volver a Noticias', '/noticias', 'lne-news-back'));
            root.append(article);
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