(function () {
    'use strict';
    const C = window.LNENewsContent, el = C.node, panel = document.getElementById('news-section');
    const state = {
        row: null,
        dirty: false,
        busy: false,
        page: 0,
        search: '',
        filter: '',
        listRevision: 0,
        previewActive: false,
        previewDevice: 'pc',
        activeTab: 'edit' // For mobile view: 'edit' | 'preview'
    };

    const can = key => window.LNEPermissionCatalog.allowed(window.LNEAdminAccess, key);
    const isOwner = () => Boolean(window.LNEAdminAccess?.owner);
    const formatDate = value => value ? new Intl.DateTimeFormat('es-PE', { dateStyle:'medium', timeStyle:'short', timeZone:'America/Lima' }).format(new Date(value)) : 'Sin publicar';

    function button(label, action, className = 'secondary-button') {
        const b = el('button', label, className);
        b.type = 'button';
        b.onclick = action;
        return b;
    }

    function message(text, error = false, target = panel) {
        const p = el('p', text, 'news-message' + (error ? ' error' : ''));
        p.setAttribute('role', error ? 'alert' : 'status');
        target.append(p);
        return p;
    }

    async function api(path, options = {}) {
        const session = await window.LNEAdminSession.client.auth.getSession();
        if (session.error || !session.data.session) throw Error('La sesión caducó. Vuelve a ingresar.');
        const response = await fetch('/api/news/admin' + path, {
            signal: AbortSignal.timeout(15000),
            ...options,
            credentials: 'same-origin',
            headers: {
                Authorization: `Bearer ${session.data.session.access_token}`,
                ...(options.raw ? {} : { 'Content-Type': 'application/json' }),
                ...options.headers
            },
            ...(options.body && !options.raw ? { body: JSON.stringify(options.body) } : {})
        });
        const result = await response.json();
        if (!response.ok) throw Error(result.error || 'No se pudo completar la operación.');
        return result;
    }

    function leave() {
        return !state.dirty || confirm('Hay cambios sin guardar. ¿Quieres descartarlos?');
    }

    function blank() {
        return {
            version: 1,
            title: '',
            slug: '',
            subtitle: '',
            summary: '',
            category: '',
            introduction: '',
            impact: '',
            author_name: '',
            content: [{ type: 'paragraph', runs: [{ text: '' }] }],
            cover: null,
            sources: []
        };
    }

    function badge(row) {
        const b = el('span', C.labels[row.state] || row.state, `news-badge news-badge-${row.state}`);
        b.dataset.state = row.state;
        return b;
    }

    function newsroom(...children) {
        const shell = el('div', '', 'news-room-shell');
        const sidebar = el('aside', '', 'news-room-sidebar');
        const nav = el('nav', '', 'news-room-links');
        nav.setAttribute('aria-label','Secciones de la mesa de redacción');
        const surface = el('div', '', 'news-room-surface');
        const collapsed = state.sidebarCollapsed ?? matchMedia('(max-width: 1180px)').matches;
        const toggle = button('Panel editorial', () => setCollapsed(!shell.classList.contains('is-collapsed')));
        toggle.setAttribute('aria-controls','news-room-links');
        nav.id = 'news-room-links';
        function setCollapsed(value) {
            state.sidebarCollapsed = value;
            shell.classList.toggle('is-collapsed', value);
            toggle.textContent = value ? 'Mostrar panel editorial' : 'Ocultar panel editorial';
            toggle.setAttribute('aria-expanded', String(!value));
            nav.hidden = value;
        }
        for (const [label, filter] of [['Mesa de redacción',''],['Borradores','borrador'],['En revisión','revision'],
            ['Publicados','publicado'],['Despublicadas','despublicado'],['Archivo administrativo','archivado'],['Papelera','papelera']]) {
            const item = button(label, () => {
                if (!leave()) return;
                Object.assign(state, { page:0, filter, search:'' });
                inbox();
            });
            if (state.filter === filter) item.setAttribute('aria-current','page');
            nav.append(item);
        }
        setCollapsed(collapsed);
        sidebar.append(toggle, nav);
        surface.append(...children);
        shell.append(sidebar, surface);
        panel.replaceChildren(shell);
        return surface;
    }

    function editorialHistory(row) {
        const history = el('details', '', 'news-history');
        history.append(el('summary','Historial de cambios'));
        const list = el('ol');
        const events = row.history?.length ? row.history : [{ revision:row.revision, state:row.state, at:row.updated_at }];
        for (const event of [...events].reverse()) {
            list.append(el('li', `Revisión ${event.revision} · ${C.labels[event.state] || event.state} · ${formatDate(event.at)}${event.action ? ' · ' + event.action : ''}`));
        }
        history.append(list);
        return history;
    }

    async function inbox(focusMetric) {
        state.inboxTitleObserver?.disconnect();
        state.captureDraft = null;
        if (state.recoveryKey) { try { sessionStorage.removeItem(state.recoveryKey); } catch (_) {} }
        state.previewController?.destroy();
        state.queueAutosave = null;
        const revision = ++state.listRevision;
        state.row = null;
        state.dirty = false;
        panel.replaceChildren();

        const heading = el('div', '', 'news-heading');
        const title = el('div');
        title.append(
            el('span', 'MESA DE REDACCIÓN', 'eyebrow'),
            el('h1', 'Noticias'),
            el('p', 'Redacta, gestiona el ciclo editorial y publica con calidad periodística.')
        );
        heading.append(title);
        if (can('news_create')) heading.append(button('Crear noticia', () => editor(null), 'primary-button'));

        const filters = el('div', '', 'news-filters');
        const search = el('input');
        search.type = 'search';
        search.placeholder = 'Buscar por título o materia…';
        search.setAttribute('aria-label', 'Buscar noticias');
        search.value = state.search;

        const select = el('select');
        select.id = 'news-filter-state';
        select.setAttribute('aria-label', 'Filtrar por estado editorial');
        const optionsList = [
            ['', 'Todos los estados'],
            ['borrador', 'Borradores'],
            ['revision', 'En revisión'],

            ['publicado', 'Publicados'],
            ['activas', 'Publicaciones activas'],
            ['despublicado', 'Despublicadas'],
            ['archivado', 'Archivados (privados)'],
            ['papelera', 'Papelera']
        ];
        for (const [val, lbl] of optionsList) {
            const opt = el('option', lbl);
            opt.value = val;
            if (val === state.filter) opt.selected = true;
            select.append(opt);
        }

        let debounce;
        search.oninput = () => {
            clearTimeout(debounce);
            debounce = setTimeout(() => { state.search = search.value; state.page = 0; inbox(); }, 300);
        };
        select.onchange = () => { state.filter = select.value; state.page = 0; inbox(); };

        filters.append(search, select, button('Actualizar', inbox));
        const stats = el('div', '', 'news-room-stats');
        stats.setAttribute('role','group');
        stats.setAttribute('aria-label','Filtrar por indicadores');
        const surface = newsroom(heading, stats, filters);
        const status = message('Consultando noticias…', false, surface);
        try {
            const [result, counts] = await Promise.all([
                api(`/articles?page=${state.page}&q=${encodeURIComponent(state.search)}&state=${state.filter}`),
                api('/stats')
            ]);
            if (revision !== state.listRevision || state.row) return;
            status.remove();
            const metrics = [
                ['total','Total de noticias',''], ['borrador','Borradores','borrador'],
                ['revision','En revisión','revision'], ['publicado','Publicaciones activas','activas']
            ];
            for (const [key,label,filter] of metrics) {
                const metric = button('', () => {
                    clearTimeout(debounce);
                    Object.assign(state,{ filter, page:0, search:'' });
                    inbox(key);
                }, 'news-stat-filter');
                metric.setAttribute('aria-pressed',String(state.filter === filter));
                metric.append(el('span',label),el('strong',String(counts[key])));
                stats.append(metric);
                if (focusMetric === key) metric.focus({ preventScroll:true });
            }

            const list = el('div', '', 'news-inbox');
            if (!result.articles.length) {
                message('No hay noticias para esta búsqueda o filtro. Puedes crear una nueva como borrador.', false, list);
            }

            const titleObserver = new ResizeObserver(entries => {
                for (const {target} of entries) {
                    const toggle = target.nextElementSibling;
                    toggle.hidden = toggle.getAttribute('aria-expanded') !== 'true' &&
                        target.scrollHeight <= target.clientHeight + 1;
                }
            });
            state.inboxTitleObserver = titleObserver;
            for (const row of result.articles) {
                const item = el('article', '', 'news-inbox-row');
                const doc = row.document;

                const thumb = el('div', '', 'news-inbox-thumb');
                if (doc.cover) {
                    const img = el('img');
                    img.src = C.media(doc.cover.path);
                    img.alt = doc.cover.alt || '';
                    thumb.append(img);
                }

                const detail = el('div', '', 'news-inbox-detail');
                const headline = el('h2',doc.title || 'Sin título');
                headline.id = 'news-title-' + row.id;
                const titleToggle = button('Ver título completo', () => {
                    const expanded = titleToggle.getAttribute('aria-expanded') !== 'true';
                    titleToggle.setAttribute('aria-expanded',String(expanded));
                    headline.classList.toggle('is-expanded',expanded);
                    titleToggle.textContent = expanded ? 'Contraer título' : 'Ver título completo';
                },'news-inbox-title-toggle');
                titleToggle.setAttribute('aria-expanded','false');
                titleToggle.setAttribute('aria-controls',headline.id);
                titleToggle.hidden = true;
                titleObserver.observe(headline);
                detail.append(
                    headline, titleToggle,
                    el('small', `${doc.category || 'Sin categoría'} · ${doc.author_name || 'Sin responsable'}`)
                );

                const dates = el('div', '', 'news-inbox-dates');
                dates.append(
                    badge(row),
                    el('small', `Creación: ${formatDate(row.created_at)}`),
                    el('small', `Publicación: ${formatDate(row.published_at)}`)
                );

                const actions = el('div', '', 'news-row-actions');
                actions.append(button('Abrir', () => open(row.id)));

                // Lifecycle Actions:
                if (row.state === 'publicado' && can('news_edit')) {
                    actions.append(button('Despublicar', async () => {
                        if (confirm('¿Retirar esta noticia del listado público? Podrás volver a publicarla.')) {
                            await api(`/articles/${row.id}/state`, { method:'POST', body:{ state:'despublicado', revision:row.revision } });
                            inbox();
                        }
                    }, 'btn-action-despublicar'));
                }

                if (row.state === 'despublicado' && can('news_publish')) {
                    actions.append(button('Volver a publicar', async () => {
                        try {
                            await api(`/articles/${row.id}/state`, { method:'POST', body:{ state:'publicado', revision:row.revision } });
                            inbox();
                        } catch (error) { message(error.message, true, actions); }
                    }));
                }
                if (C.transitions[row.state]?.includes('archivado') && can('news_approve')) {
                    actions.append(button('Archivar', async () => {
                        if (confirm('¿Archivar esta noticia internamente? No aparecerá en la web pública ni en el archivo público.')) {
                            await api(`/articles/${row.id}/state`, { method:'POST', body:{ state:'archivado', revision:row.revision } });
                            inbox();
                        }
                    }, 'btn-action-archivar'));
                }

                if (['archivado', 'papelera'].includes(row.state) && can('news_edit')) {
                    actions.append(button('Restaurar', async () => {
                        await api(`/articles/${row.id}/state`, { method:'POST', body:{ state:'borrador', revision:row.revision } });
                        inbox();
                    }, 'btn-action-restaurar'));
                }

                if (row.state !== 'papelera' && can('news_approve')) {
                    actions.append(button('Eliminar', async () => {
                        if (confirm('¿Mover esta noticia a la papelera? Podrá ser restaurada posteriormente.')) {
                            await api(`/articles/${row.id}/state`, { method:'POST', body:{ state:'papelera', revision:row.revision } });
                            inbox();
                        }
                    }, 'btn-action-papelera'));
                }

                if (row.state === 'papelera' && isOwner()) {
                    actions.append(button('Eliminar definitivamente', async () => {
                        if (confirm('¡ADVERTENCIA IRREVERSIBLE!\n¿Eliminar definitivamente esta noticia? Esta acción no se puede deshacer.')) {
                            await api(`/articles/${row.id}`, { method:'DELETE' });
                            inbox();
                        }
                    }, 'btn-action-danger'));
                }

                item.append(thumb, detail, dates, actions);
                list.append(item);
            }

            const nav = el('nav', '', 'news-pagination');
            nav.setAttribute('aria-label', 'Páginas de noticias administrativas');
            const prev = button('← Anterior', () => { state.page--; inbox(); });
            const next = button('Siguiente →', () => { state.page++; inbox(); });
            prev.disabled = !state.page;
            next.disabled = (state.page + 1) * 20 >= result.total;
            nav.append(prev, el('span', `${result.total} noticias · Página ${state.page + 1}`), next);
            surface.append(list, nav);
        } catch (error) {
            status.textContent = error.message;
            status.classList.add('error');
        }
    }

    async function open(id) {
        if (!leave()) return;
        try {
            const row = await api('/articles/' + id);
            editor(row);
        } catch (error) {
            message(error.message, true);
        }
    }

    function field(label, name, value = '', type = 'input', maxLength = 500) {
        const wrap = el('label', label, 'news-field');
        const input = el(type);
        input.name = name;
        input.value = value;
        input.maxLength = maxLength;
        if (type === 'input') input.type = 'text';
        input.oninput = () => markDirty();
        wrap.append(input);
        return { wrap, input };
    }

    function markDirty() {
        state.dirty = true;
        state.editVersion = (state.editVersion || 0) + 1;
        state.queueAutosave?.();
        const status = panel.querySelector('.news-editor-status');
        if (status) {
            status.textContent = 'Hay cambios sin guardar. Enviar a revisión o publicar guardará estos cambios.';
        }
    }

    function inlineRuns(parent, marks = {}) {
        const result = [];
        for (const n of parent.childNodes) {
            if (n.nodeType === 3) { if (n.textContent) result.push({ text:n.textContent, ...marks }); continue; }
            if (n.nodeType !== 1 || ['SCRIPT','STYLE','IFRAME','OBJECT','SVG','MATH','INPUT','BUTTON'].includes(n.tagName)) continue;
            if (n.matches('.dossier-key-kicker')) continue;
            if (n.tagName === 'BR') { result.push({ text:'\n', ...marks }); continue; }
            const next = { ...marks };
            const color = C.paletteKey(C.textColors, n.style.color || n.getAttribute('color'));
            const highlight = C.paletteKey(C.highlights, n.style.backgroundColor);
            if (color) next.color = color;
            if (highlight) next.highlight = highlight;
            if (['B','STRONG'].includes(n.tagName) || n.style.fontWeight === 'bold' || Number(n.style.fontWeight) >= 600) next.bold = true;
            if (['I','EM'].includes(n.tagName) || n.style.fontStyle === 'italic') next.italic = true;
            const fontSize = Number(n.dataset.newsSize || (n.tagName === 'FONT' && n.getAttribute('size')));
            if (Number.isInteger(fontSize) && fontSize >= 1 && fontSize <= 7) next.size = fontSize;
            const scale = Number(n.dataset.newsScale);
            if (Number.isInteger(scale) && scale >= 25 && scale <= 400) {
                next.scale = scale;
                delete next.size;
            }
            if (n.tagName === 'U' || /\bunderline\b/.test(n.style.textDecorationLine || n.style.textDecoration)) next.underline = true;
            if (n.tagName === 'A' && C.safeLink(n.getAttribute('href'))) next.href = C.safeLink(n.getAttribute('href'));
            result.push(...inlineRuns(n, next));
        }
        return result.length ? result : [{ text:'' }];
    }

    function parseBlocks(host) {
        const blocks = [];
        const blockSelector = 'p,div,h1,h2,h3,h4,h5,h6,ul,ol,figure.news-doc-image';
        function collect(parent, inherited = {}) {
            let pending = [];
            const flush = () => { if (pending.some(run => run.text)) blocks.push({ type:'paragraph', runs:pending }); pending = []; };
            for (const n of parent.childNodes) {
                if (n.nodeType === 3) { pending.push({ text:n.textContent, ...inherited }); continue; }
                if (n.nodeType !== 1 || ['SCRIPT','STYLE','IFRAME','OBJECT','SVG','MATH'].includes(n.tagName)) continue;
                if (n.matches('figure.news-doc-image')) {
                    flush();
                    if (C.assetPath(n.dataset.path)) blocks.push({ type:'image', image:readImage(n) });
                    continue;
                }
                if (n.matches('figure.dossier-quote') && n.querySelector(':scope > blockquote')) {
                    flush();
                    const attribution = n.querySelector('[data-quote-attribution]');
                    const affiliation = n.querySelector('[data-quote-affiliation]');
                    const role = n.querySelector('[data-quote-role]');
                    const label = n.querySelector('[data-quote-label]');
                    const source = n.querySelector('[data-quote-source]');
                    const footer = n.querySelector(':scope > figcaption');
                    blocks.push({
                        type:'quote', runs:inlineRuns(n.querySelector(':scope > blockquote'), inherited),
                        attribution:attribution ? attribution.value : footer?.querySelector('cite')?.textContent || '',
                        role:role?.value || '',
                        affiliation:affiliation ? affiliation.value : footer?.querySelector('.dossier-quote-affiliation')?.textContent || '',
                        label:label ? label.value : footer?.querySelector('.dossier-quote-label')?.textContent || '',
                        source:source ? source.value : footer?.querySelector('a')?.getAttribute('href') || ''
                    });
                    continue;
                }
                if (n.matches('section.dossier-keys')) {
                    flush();
                    const items = [...(n.querySelector(':scope > ul')?.children || [])].filter(item => item.tagName === 'LI');
                    blocks.push({ type:'keys', items:items.map(item => inlineRuns(item,inherited)),
                        icon:n.dataset.blockIcon, iconTone:n.dataset.iconTone, title:n.dataset.blockTitle, badge:n.dataset.blockBadge,
                        ...(n.dataset.configuredKickers ? { kickers:items.map(item => item.querySelector('.dossier-key-kicker')?.textContent || '') } : {}),
                        ...(n.dataset.configuredAccents ? { accents:items.map(item => item.dataset.accent) } : {}) });
                    continue;
                }
                if (n.matches('.news-editorial-separator')) {
                    flush();
                    blocks.push({ type:'separator' });
                    continue;
                }
                if (n.matches('.news-comparison')) {
                    flush();
                    const table = n.querySelector(':scope > table');
                    if (table?.tHead?.rows.length && table.tBodies[0]?.rows.length) {
                        const cells = row => [...row.cells].map(cell => inlineRuns(cell,inherited));
                        blocks.push({ type:'comparison', headers:cells(table.tHead.rows[0]), rows:[...table.tBodies[0].rows].map(cells) });
                    }
                    continue;
                }
                if (n.matches('.dossier-columns')) {
                    flush();
                    const items = [...n.querySelectorAll(':scope > .dossier-column')];
                    if ([2,3].includes(items.length)) blocks.push({ type:'columns', items:items.map(item => inlineRuns(item,inherited)) });
                    continue;
                }
                if (['UL','OL'].includes(n.tagName)) {
                    flush();
                    const items = [...n.children].filter(child => child.tagName === 'LI').map(child => inlineRuns(child,inherited));
                    blocks.push(n.hasAttribute('data-news-keys') ? { type:'keys', items } : { type:'list', kind:n.dataset.newsListKind, ordered:n.tagName === 'OL', items });
                    continue;
                }
                if (['H1','H2','H3','H4','H5','H6'].includes(n.tagName) && !n.querySelector('ul,ol')) {
                    flush();
                    blocks.push({ type:'heading', runs:inlineRuns(n,inherited), ...(n.tagName === 'H3' ? { level:3 } : {}) });
                    continue;
                }
                if (n.tagName === 'BLOCKQUOTE' || n.matches('aside[data-news-callout],aside[data-news-criterion]')) {
                    flush();
                    const type = n.tagName === 'BLOCKQUOTE' ? 'quote' : n.hasAttribute('data-news-criterion') ? 'criterion' : 'callout';
                    const copy = n.querySelector(':scope > p') || n;
                    blocks.push({ type, runs:inlineRuns(copy,inherited), ...(n.dataset.calloutKind ? { kind:n.dataset.calloutKind } : {}),
                        title:n.dataset.blockTitle, icon:n.dataset.blockIcon, iconTone:n.dataset.iconTone, accent:n.dataset.blockAccent });
                    continue;
                }
                if (n.querySelector(blockSelector)) {
                    flush();
                    const marks = {...inherited};
                    if (['B','STRONG'].includes(n.tagName)) marks.bold = true;
                    if (['EM','I'].includes(n.tagName)) marks.italic = true;
                    if (n.tagName === 'U' || /\bunderline\b/.test(n.style.textDecorationLine || n.style.textDecoration)) marks.underline = true;
                    if (n.tagName === 'A' && C.safeLink(n.getAttribute('href'))) marks.href = C.safeLink(n.getAttribute('href'));
                    collect(n,marks);
                    continue;
                }
                if (['P','DIV','BLOCKQUOTE','PRE'].includes(n.tagName)) {
                    flush();
                    blocks.push({ type:'paragraph', runs:inlineRuns(n,inherited) });
                } else {
                    pending.push(...inlineRuns({childNodes:[n]},inherited));
                }
            }
            flush();
        }
        collect(host);
        return blocks;
    }

    function readImage(figure) { return window.LNENewsImages.read(figure); }
    function imageBlock(info) { return window.LNENewsImages.create(info, host => { markDirty(); host?.dispatchEvent(new Event('input',{bubbles:true})); }); }

    function setupDragAndDrop(host, getBlock, moved) {
        host.addEventListener('dragover', e => {
            const dragging = getBlock() || window.__lneDraggingImage;
            if (dragging?.parentElement !== host) return;
            e.preventDefault();
            let target = e.target;
            while (target && target.parentElement !== host) target = target.parentElement;
            if (target?.parentElement === host && target !== dragging && !target.matches('.news-drop-guide')) {
                const rect = target.getBoundingClientRect();
                const after = e.clientY > rect.top + rect.height / 2;
                const guide = host.querySelector('.news-drop-guide') || el('div', '', 'news-drop-guide');
                guide.contentEditable = 'false';
                if (after) target.after(guide);
                else target.before(guide);
            }
        });

        host.addEventListener('dragleave', e => {
            if (!host.contains(e.relatedTarget)) {
                host.querySelector('.news-drop-guide')?.remove();
            }
        });

        host.addEventListener('drop', e => {
            const guide = host.querySelector('.news-drop-guide');
            const dragging = getBlock() || window.__lneDraggingImage;
            if (dragging?.parentElement === host && guide) {
                e.preventDefault();
                guide.replaceWith(dragging);
                moved(dragging);
            }
            guide?.remove();
        });
    }

    function editableBlock(block) {
        if (block.type === 'image') return imageBlock(block.image);
        const element = C.renderBlock(block);
        if (block.type === 'callout') {
            element.dataset.newsCallout = '';
            if (block.kind) element.dataset.calloutKind = block.kind;
        }
        if (block.type === 'criterion') element.dataset.newsCriterion = '';
        if (['keys','callout','criterion'].includes(block.type)) addBlockSettings(element, block);
        if (block.type === 'keys') {
            const list = element.querySelector('ul');
            list.dataset.newsKeys = '';
            [...list.children].forEach((item,index) => {
                const kicker = item.querySelector('.dossier-key-kicker');
                if (kicker) kicker.contentEditable = 'false';
                item.setAttribute('aria-label', `Clave ${index + 1}`);
                if (!item.querySelector(':scope > strong')) {
                    const title = el('strong');
                    title.append(el('br'));
                    const description = item.querySelector('.dossier-key-description');
                    description.before(title);
                    if (!description.hasChildNodes()) description.append(el('br'));
                }
                const title = item.querySelector('strong');
                const description = item.querySelector('.dossier-key-description');
                for (const [part,label] of [[title,'Título'],[description,'Descripción']]) {
                    if (!part) continue;
                    part.tabIndex = 0;
                    part.setAttribute('aria-label', `${label} de la clave ${index + 1}`);
                }
            });
        }
        if (block.type === 'quote') {
            const parts = C.quoteParts(block);
            const settings = el('details', '', 'news-quote-settings');
            settings.contentEditable = 'false';
            const attribution = field('Autor o atribución', 'quote-attribution', parts.attribution || '', 'input', 300);
            const role = field('Cargo profesional', 'quote-role', parts.role || '', 'input', 160);
            const affiliation = field('Institución', 'quote-affiliation', parts.affiliation || '', 'input', 300);
            const label = field('Etiqueta opcional', 'quote-label', element.querySelector('.dossier-quote-label')?.textContent || '', 'input', 80);
            const source = field('Fuente de la cita (URL)', 'quote-source', parts.source || '', 'input', 2048);
            attribution.input.dataset.quoteAttribution = '';
            affiliation.input.dataset.quoteAffiliation = '';
            role.input.dataset.quoteRole = '';
            label.input.dataset.quoteLabel = '';
            source.input.dataset.quoteSource = '';
            function refreshFooter() {
                const updated = C.renderBlock({ type:'quote', runs:[], attribution:attribution.input.value, role:role.input.value, affiliation:affiliation.input.value, label:label.input.value, source:C.safeLink(source.input.value) });
                element.querySelector(':scope > figcaption')?.remove();
                const footer = updated.querySelector('figcaption');
                if (footer) {
                    footer.contentEditable = 'false';
                    settings.before(footer);
                    const badge = footer.querySelector('.dossier-quote-label');
                    badge?.addEventListener('click', () => {
                        settings.open = true;
                        label.input.focus({preventScroll:true});
                    });
                }
            }
            for (const input of [attribution.input, role.input, affiliation.input, label.input, source.input]) {
                input.setAttribute('value', input.value);
                input.addEventListener('input', refreshFooter);
            }
            element.querySelector(':scope > .dossier-quote-ornament').contentEditable = 'false';
            settings.append(el('summary','Editar etiqueta, atribución y fuente'), label.wrap, attribution.wrap, role.wrap, affiliation.wrap, source.wrap);
            element.append(settings);
            refreshFooter();
        }
        const heading = element.querySelector(':scope > h2');
        if (heading) heading.contentEditable = 'false';
        if (block.type === 'columns') {
            [...element.children].forEach((cell,index) => {
                cell.setAttribute('aria-label', `Columna ${index + 1}`);
                cell.tabIndex = 0;
                if (!cell.hasChildNodes()) cell.append(el('br'));
            });
        }
        if (block.type === 'comparison') {
            const body = element.querySelector('tbody');
            const actions = el('div', '', 'news-comparison-actions');
            actions.contentEditable = 'false';
            const syncRows = () => {
                addRow.disabled = body.rows.length >= 20;
                removeRow.disabled = body.rows.length <= 1;
                for (const cell of element.querySelectorAll('th,td')) {
                    if (!cell.hasChildNodes()) cell.append(el('br'));
                }
            };
            const changed = () => {
                syncRows();
                element.dispatchEvent(new Event('input',{bubbles:true}));
            };
            const addRow = button('Añadir fila', () => {
                const row = body.insertRow();
                row.insertCell();
                row.insertCell();
                changed();
            });
            const removeRow = button('Quitar última fila', () => {
                body.deleteRow(-1);
                changed();
            });
            actions.append(addRow,removeRow);
            element.append(actions);
            syncRows();
        }
        if (['keys','quote','callout','criterion','columns','separator','comparison'].includes(block.type) || (block.type === 'list' && block.kind)) {
            const remove = button('Quitar bloque', null, 'news-remove-block');
            remove.contentEditable = 'false';
            element.append(remove);
        }
        return element;
    }

    function addBlockSettings(element, block) {
        const keys = block.type === 'keys';
        const settings = el('details', '', 'news-block-settings');
        settings.contentEditable = 'false';
        settings.append(el('summary', keys ? 'Configurar claves del caso' : 'Configurar recuadro'));
        function select(label, values, current, change) {
            const wrap = el('label', label, 'news-field');
            const control = el('select');
            control.setAttribute('aria-label',label);
            for (const [value, text] of Object.entries(values)) {
                const entry = el('option', text);
                entry.value = value;
                entry.selected = value === current;
                if (entry.selected) entry.setAttribute('selected','');
                control.append(entry);
            }
            control.addEventListener('input', () => change(control.value));
            wrap.append(control);
            settings.append(wrap);
        }
        if (block.icon) element.dataset.blockIcon = block.icon;
        if (block.iconTone) element.dataset.iconTone = block.iconTone;
        if (block.badge != null) element.dataset.blockBadge = block.badge;
        if (block.title) element.dataset.blockTitle = block.title;
        if (block.accent) element.dataset.blockAccent = block.accent;
        function refreshHeading() {
            const heading = C.blockHeading({ ...block, icon:element.dataset.blockIcon, iconTone:element.dataset.iconTone, title:element.dataset.blockTitle, badge:element.dataset.blockBadge });
            heading.contentEditable = 'false';
            element.querySelector(':scope > h2').replaceWith(heading);
        }
        element.addEventListener('click', event => {
            const heading = element.querySelector(':scope > h2');
            if (!heading?.contains(event.target)) return;
            settings.open = true;
            const name = event.target.closest('.dossier-keys-label') ? 'keys-badge' : keys ? 'keys-title' : 'callout-title';
            settings.querySelector('[name="' + name + '"]')?.focus({preventScroll:true});
        });
        select('Icono', C.iconLabels, block.icon || (keys ? 'book' : 'document'), icon => {
            element.dataset.blockIcon = icon;
            refreshHeading();
        });
        select('Color del icono', { '':'Dorado editorial', navy:'Azul tinta', wine:'Guinda', gold:'Ocre' }, block.iconTone || '', tone => {
            element.dataset.iconTone = tone;
            refreshHeading();
        });
        function setting(label, name, value, max, change) {
            const entry = field(label, name, value, 'input', max);
            entry.input.addEventListener('input', () => change(entry.input.value));
            settings.append(entry.wrap);
        }
        const palette = values => Object.fromEntries(values.map(value => [value,C.accentLabels[value]]));
        if (keys) {
            setting('Encabezado de claves', 'keys-title', block.title ?? 'Claves del caso', 160, value => {
                element.dataset.blockTitle = value;
                refreshHeading();
            });
            setting('Etiqueta del encabezado (opcional)', 'keys-badge', block.badge ?? 'Puntos principales', 80, value => {
                element.dataset.blockBadge = value;
                refreshHeading();
            });
            if (block.kickers) element.dataset.configuredKickers = '1';
            if (block.accents) element.dataset.configuredAccents = '1';
            [...element.querySelector('ul').children].forEach((item, i) => {
                setting('Rótulo de la clave ' + (i + 1), 'key-kicker-' + i, block.kickers?.[i] || '', 80, value => {
                    item.querySelector('.dossier-key-kicker')?.remove();
                    if (value) {
                        const kicker = el('span', value, 'dossier-key-kicker');
                        kicker.contentEditable = 'false';
                        item.prepend(kicker);
                    }
                    element.dataset.configuredKickers = '1';
                });
                select(`Color de la clave ${i + 1}`, palette(C.keyAccents), item.dataset.accent, accent => {
                    item.dataset.accent = accent;
                    element.dataset.configuredAccents = '1';
                });
            });
        } else {
            const title = field('Título del recuadro', 'callout-title', block.title ||
                (block.type === 'criterion' ? 'Criterio editorial de La Norma Express' : C.calloutLabels[block.kind] || C.calloutLabels.editorial), 'input', 160);
            title.input.setAttribute('value', title.input.value);
            title.input.addEventListener('input', () => {
                element.dataset.blockTitle = title.input.value;
                refreshHeading();
            });
            settings.append(title.wrap);
            select('Color de acento', palette(C.calloutAccents), element.dataset.accent, accent => {
                element.dataset.accent = accent;
                element.dataset.blockAccent = accent;
            });
        }
        element.append(settings);
    }

    function renderBlocks(host, blocks) {
        host.replaceChildren(...blocks.map(editableBlock));
        if (!host.children.length) host.append(el('p'));
    }

    async function uploadFile(file) {
        if (!file || !['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
            throw Error('Selecciona PNG, JPEG o WebP de hasta 5 MB.');
        }
        const bitmap = await createImageBitmap(file);
        try {
            if (bitmap.width * bitmap.height > 40000000) throw Error('La imagen supera los 40 megapíxeles.');
        } finally {
            bitmap.close();
        }
        return api('/images', { method:'POST', body:file, raw:true, headers:{ 'Content-Type':file.type } });
    }

    // The standalone preview also preserves the publication date of an existing record.
    function preview(doc, publishedAt) {
        try {const payload=JSON.stringify({ document:C.validate(doc), publishedAt });sessionStorage.setItem('lne_news_preview',payload);localStorage.setItem('lne_news_preview',payload);window.open('/noticias/preview','_blank','noopener');}
        catch(error){message(error.message,true);}
    }

    function editor(row, retainView = false, importedDocument = null, history = null) {
        state.inboxTitleObserver?.disconnect();
        state.previewController?.destroy();
        ++state.listRevision;
        state.row = row;
        state.dirty = Boolean(importedDocument);
        if (!retainView) { state.previewActive = false; state.previewDevice = 'pc'; state.activeTab = 'edit'; }

        const doc = structuredClone(importedDocument || row?.document || blank());
        const fields = {};

        const heading = el('div', '', 'news-heading');
        const title = el('div');
        title.append(
            el('span', 'MESA DE REDACCIÓN / NOTICIAS', 'eyebrow'),
            el('h1', row ? (row.state === 'publicado' ? 'Editar publicación vigente' : 'Editar noticia') : 'Nueva noticia'),
            el('p', row?.published_at
                ? 'Si hay una versión pública vigente, seguirá disponible mientras revisas el borrador.'
                : 'El contenido se hace visible cuando alguien autorizado lo publica.')
        );

        const headerActions = el('div', '', 'news-header-actions');
        const btnTogglePreview = button('Activar vista previa', () => toggleLivePreview(), 'btn-toggle-preview');
        btnTogglePreview.id = 'news-toggle-preview';
        headerActions.append(btnTogglePreview, button('← Bandeja', () => { if (leave()) inbox(); }));
        const wordStatus = el('p');
        wordStatus.setAttribute('role','status');
        if (!row && can('news_create')) {
            const wordFile = el('input');
            wordFile.type = 'file';
            wordFile.accept = '.docx';
            wordFile.hidden = true;
            const importWord = button('Importar Word (.docx)', () => { if (leave()) wordFile.click(); });
            wordFile.onchange = async () => {
                const file = wordFile.files[0];
                wordFile.value = '';
                if (!file) return;
                importWord.disabled = true;
                wordStatus.setAttribute('role','status');
                wordStatus.textContent = 'Leyendo el Word…';
                const version = state.editVersion;
                try {
                    if (!/\.docx$/i.test(file.name) || file.size > 2 * 1024 * 1024) {
                        throw Error('Selecciona un archivo .docx de hasta 2 MB.');
                    }
                    const result = await api('/import-docx', { method:'POST', raw:true, body:file,
                        headers:{ 'Content-Type':'application/vnd.openxmlformats-officedocument.wordprocessingml.document' } });
                    if (!heading.isConnected) return;
                    if (version !== state.editVersion) throw Error('La hoja cambió durante la importación. Vuelve a intentarlo.');
                    editor(null,true,result.document);
                } catch (error) {
                    if (!heading.isConnected) return;
                    wordStatus.setAttribute('role','alert');
                    wordStatus.textContent = error.message;
                } finally {
                    importWord.disabled = false;
                }
            };
            headerActions.prepend(importWord,wordFile);
        }
        if (importedDocument && !history) wordStatus.textContent = 'Puedes continuar editando la hoja, subir las imágenes y guardar el borrador.';
        title.append(wordStatus);
        heading.append(title, headerActions);

        // Mobile Tabs (Editar | Vista previa)
        const mobileTabs = el('div', '', 'news-mobile-tabs');
        const tabEdit = button('Editar', () => setMobileTab('edit'), 'news-tab active');
        const tabPrev = button('Vista previa', () => setMobileTab('preview'), 'news-tab');
        mobileTabs.append(tabEdit, tabPrev);

        const form = el('form', '', 'news-editor-form');
        const workspace = el('div', '', 'news-editor-workspace');
        workspace.id = 'news-workspace';

        // PANE 1: FORM PANE
        const formPane = el('div', '', 'news-editor-form-pane');
        const grid = el('div', '', 'news-editor-layout');
        const main = el('div', '', 'news-editor-main');
        const side = el('aside', '', 'news-editor-side');

        function add(target, label, name, value, type = 'input', max = 500) {
            const f = field(label, name, value, type, max);
            fields[name] = f.input;
            target.append(f.wrap);
            return f.input;
        }

        // Main fields
        const canvas = el('div', '', 'lne-news news-article-canvas');
        const article = el('article', '', 'lne-news-detail dossier-article');
        const hero = C.header(doc, { publishedAt:row?.published_at });
        const titleCard = hero.querySelector('.dossier-heading');
        let titleSize = doc.title_size || 0;
        const editable = can('news_edit') || (!row && can('news_create'));
        let subtitleSize = doc.subtitle_size || 0;
        let subtitleAlign = doc.subtitle_align || 'justify';
        function inlineField(target, label, name, value) {
            const input = target;
            input.setAttribute('name', name);
            input.setAttribute('role','textbox');
            input.dataset.placeholder = label;
            input.addEventListener('input', markDirty);
            input.contentEditable = String(editable);
            input.replaceChildren();
            C.appendRuns(input, doc[name + '_runs'] || [{ text:value || '' }]);
            input.addEventListener('keydown', event => { if (event.key === 'Enter' && name !== 'introduction') event.preventDefault(); });
            input.addEventListener('paste', event => {
                event.preventDefault();
                const pasted = event.clipboardData.getData('text/plain');
                document.execCommand('insertText',false,name === 'introduction' ? pasted : pasted.replace(/\s*\r?\n\s*/g,' '));
            });
            input.setAttribute('aria-label', label);
            fields[name] = input;
        }
        inlineField(titleCard.querySelector('h1'), 'Título de la noticia', 'title', doc.title);
        inlineField(titleCard.querySelector('.lne-news-lead'), 'Subtítulo o bajada editorial', 'subtitle', doc.subtitle);
        const intro = el('p', doc.introduction, 'lne-news-introduction');
        inlineField(intro, 'Párrafo de introducción', 'introduction', doc.introduction);
        intro.setAttribute('name', 'introduction');
        intro.setAttribute('aria-label', 'Párrafo de introducción');
        intro.setAttribute('role', 'textbox');
        intro.setAttribute('aria-multiline', 'true');
        fields.introduction = intro;
        const introFlow = el('div', '', 'lne-news-prose news-editor-intro');
        introFlow.append(intro);
        article.append(hero, introFlow);
        canvas.append(article);
        main.append(canvas);

        // Document toolbar
        const toolbar = el('div', '', 'news-editor-toolbar');
        toolbar.setAttribute('role', 'toolbar');
        toolbar.setAttribute('aria-label', 'Herramientas de formato del artículo');
        function showSymbol(control, symbol, label) {
            control.textContent = symbol;
            control.setAttribute('aria-label', label);
            control.title = label;
            control.classList.add('news-toolbar-icon');
            return control;
        }
        function toolMenu(label) {
            const menu = el('details', '', 'news-toolbar-menu');
            const summary = el('summary', label);
            const options = el('div', '', 'news-toolbar-options');
            menu.append(summary,options);
            menu.addEventListener('toggle', () => {
                if (!menu.open) return;
                for (const other of toolbar.querySelectorAll('details[open]')) {
                    if (other !== menu) other.open = false;
                }
            });
            return { menu, options };
        }
        const formatTools = toolMenu('Formato');
        const resourceTools = toolMenu('Recursos');

        const host = el('div', '', 'news-document lne-news-prose');
        host.id = 'news-document';
        host.contentEditable = String(editable);
        host.setAttribute('role', 'textbox');
        host.setAttribute('aria-label', 'Cuerpo y contenido de la noticia');
        host.setAttribute('aria-multiline', 'true');
        host.oninput = () => { markDirty(); schedulePreviewUpdate(); };
        host.addEventListener('click', event => { if (event.target.closest('a')) event.preventDefault(); });
        host.addEventListener('click',event=>{if(!event.target.closest('.news-doc-image,.news-image-settings-slot'))window.LNENewsImages.select(null);});
        form.addEventListener('input',schedulePreviewUpdate);form.addEventListener('change',schedulePreviewUpdate);

        let selection = null;
        let bodySelection = null;
        let selectedBlock = null;
        let draggingBlock = null;
        const bodyEditor = el('div', '', 'news-body-editor');
        const blockControls = el('div', '', 'news-block-controls');
        const dragHandle = showSymbol(button('Mover bloque'), '⠿', 'Arrastrar bloque');
        dragHandle.draggable = true;
        dragHandle.addEventListener('dragstart', event => {
            if (!selectedBlock) { event.preventDefault(); return; }
            recordEdit();
            draggingBlock = selectedBlock;
            event.dataTransfer.setData('text/plain','lne-editor-block');
            event.dataTransfer.effectAllowed = 'move';
        });
        dragHandle.addEventListener('dragend', () => {
            draggingBlock = null;
            host.querySelector('.news-drop-guide')?.remove();
        });
        const moveUp = showSymbol(button('Mover bloque arriba', () => moveSelected(-1)), '↑', 'Mover bloque arriba');
        const moveDown = showSymbol(button('Mover bloque abajo', () => moveSelected(1)), '↓', 'Mover bloque abajo');
        blockControls.append(dragHandle, moveUp, moveDown, showSymbol(button('Quitar bloque', removeBlock),'×','Quitar bloque seleccionado'));
        blockControls.hidden = true;
        bodyEditor.append(host,blockControls);

        function bodyBlock(node) {
            let block = node?.nodeType === 1 ? node : node?.parentElement;
            if (!block || block === host || !host.contains(block)) return null;
            while (block.parentElement !== host) block = block.parentElement;
            return block.matches('.news-drop-guide') ? null : block;
        }
        function selectBlock(node) {
            selectedBlock?.classList.remove('news-block-selected');
            selectedBlock = bodyBlock(node);
            selectedBlock?.classList.add('news-block-selected');
            blockControls.hidden = !editable || !selectedBlock;
            if (!blockControls.hidden) {
                blockControls.style.top = (selectedBlock.getBoundingClientRect().top - bodyEditor.getBoundingClientRect().top) + 'px';
                moveUp.disabled = !selectedBlock.previousElementSibling;
                moveDown.disabled = !selectedBlock.nextElementSibling;
            }
        }
        function moved(block) {
            host.dispatchEvent(new Event('input',{bubbles:true}));
            bodySelection = selection = null;
            selectBlock(block);
            recordEdit();
            block.scrollIntoView({block:'nearest'});
        }
        function moveSelected(direction) {
            const neighbor = direction < 0 ? selectedBlock?.previousElementSibling : selectedBlock?.nextElementSibling;
            if (!neighbor) return;
            recordEdit();
            if (direction < 0) neighbor.before(selectedBlock);
            else neighbor.after(selectedBlock);
            moved(selectedBlock);
        }
        setupDragAndDrop(host, () => draggingBlock, moved);
        function removeBlock() {
            if (!editable || selectedBlock?.parentElement !== host) return;
            selectedBlock.remove();
            selectBlock(null);
            selection = null;
            if (!host.childNodes.length) host.append(el('p'));
            bodySelection = null;
            host.focus({ preventScroll:true });
            host.dispatchEvent(new Event('input',{bubbles:true}));
        }
        host.addEventListener('click', event => {
            const action = event.target.closest('.news-remove-block');
            selectBlock(event.target);
            if (action) removeBlock();
        });
        host.addEventListener('focusin', event => {
            if (event.target !== host) selectBlock(event.target);
        });
        let activeText = host;
        const textEditors = [host,fields.title,fields.subtitle,fields.introduction];
        for (const target of textEditors) {
            target.addEventListener('focusin', event => {
                if (event.target.closest('input,textarea,select,button,[contenteditable="false"]')) return;
                if (activeText !== target) selection = null;
                if (target !== host) selectBlock(null);
                activeText = target;
            });
            target.addEventListener('keyup', remember);
            target.addEventListener('mouseup', remember);
            target.addEventListener('input', remember);
        }
        function remember() {
            const current = getSelection();
            if (current.rangeCount && activeText.contains(current.anchorNode) && activeText.contains(current.focusNode)) {
                selection = current.getRangeAt(0).cloneRange();
                if (document.activeElement !== sizeInput) sizeInput.value = selectionScale();
                if (activeText === host && !document.activeElement?.closest('button,input,select,textarea')) {
                    bodySelection = selection.cloneRange();
                    selectBlock(current.anchorNode);
                }
            }
        }
        function restore(target = activeText) {
            const saved = selection;
            target.focus({ preventScroll:true });
            if (saved && target.contains(saved.commonAncestorContainer)) {
                const current = getSelection();
                current.removeAllRanges();
                current.addRange(saved);
            }
        }

        const formatButtons = [
            ['Negrita', 'bold'],
            ['Cursiva', 'italic'],
            ['Subrayado', 'underline'],
            ['Subtítulo', 'formatBlock', 'h3'],
            ['Párrafo', 'formatBlock', 'p'],
            ['Título de sección', 'formatBlock', 'h2'],
            ['Viñetas', 'insertUnorderedList'],
            ['Numeración', 'insertOrderedList'],
            ['Quitar formato', 'removeFormat']
        ];
        const formatSymbols = { bold:'B', italic:'K', underline:'S', insertUnorderedList:'•≡', insertOrderedList:'1≡' };
        for (const [lbl, cmd, val] of formatButtons) {
            const b = button(lbl, () => {
                if (!editable || (activeText !== host && ['formatBlock','insertUnorderedList','insertOrderedList'].includes(cmd))) return;
                restore();
                document.execCommand(cmd, false, val || null);
                remember();
                markDirty();
                schedulePreviewUpdate();
            });
            b.onmousedown = e => e.preventDefault();
            if (formatSymbols[cmd]) {
                showSymbol(b,formatSymbols[cmd],lbl);
                b.dataset.format = cmd;
                toolbar.append(b);
            } else {
                formatTools.options.append(b);
            }
        }

        for (const [label,command,palette,names] of [
            ['Color de texto','foreColor',C.textColors,{ navy:'Azul tinta', wine:'Guinda', gold:'Ocre' }],
            ['Resaltador','hiliteColor',C.highlights,{ gold:'Dorado claro', rose:'Rosa', blue:'Azul claro' }]
        ]) {
            const picker = el('fieldset', '', 'news-color-palette');
            picker.append(el('legend', label));
            for (const [key,name] of Object.entries(names)) {
                const swatch = button('', () => {
                    if (!editable || !selection || selection.collapsed || !activeText.contains(selection.commonAncestorContainer)) return;
                    restore();
                    document.execCommand(command, false, palette[key]);
                    remember();
                    markDirty();
                    schedulePreviewUpdate();
                }, 'news-color-swatch');
                swatch.setAttribute('aria-label', label + ' · ' + name);
                swatch.title = name;
                swatch.style.setProperty('--swatch', palette[key]);
                swatch.onmousedown = event => event.preventDefault();
                picker.append(swatch);
            }
            formatTools.options.append(picker);
        }

        function insertResource(resource) {
            if (!editable) return;
            recordEdit();
            const range = bodySelection;
            const box = editableBlock(resource);
            const caretBlock = bodyBlock(range?.startContainer);
            const anchor = caretBlock || selectedBlock;
            if (anchor?.parentElement === host) {
                if (anchor.tagName === 'P' && range?.collapsed && caretBlock === anchor) {
                    const tail = range.cloneRange();
                    tail.setEnd(anchor, anchor.childNodes.length);
                    if (tail.toString().trim()) {
                        const remainder = anchor.cloneNode(false);
                        remainder.classList.remove('news-block-selected');
                        remainder.append(tail.extractContents());
                        anchor.after(remainder);
                    }
                }
                if (anchor.tagName === 'P' && !anchor.textContent.trim()) anchor.replaceWith(box);
                else anchor.after(box);
            } else {
                host.append(box);
            }
            const target = box.querySelector('blockquote,li strong,th,li,p');
            host.focus({preventScroll:true});
            const caret = document.createRange();
            if (target) {
                if (!target.hasChildNodes()) target.append(el('br'));
                caret.selectNodeContents(target);
                caret.collapse(false);
            } else {
                caret.setStartAfter(box);
                caret.collapse(true);
            }
            getSelection().removeAllRanges();
            getSelection().addRange(caret);
            remember();
            host.dispatchEvent(new Event('input',{bubbles:true}));
            selectBlock(box);
            recordEdit();
            closeToolMenus();
            box.scrollIntoView({block:'nearest'});
        }
        const resources = [
            ['Separador horizontal', () => ({ type:'separator' })],
            ['Cuadro comparativo', () => ({ type:'comparison', headers:[[{ text:'Primera posición' }],[{ text:'Segunda posición' }]], rows:[[[],[]]] })],
            ['Cronología', () => ({ type:'list', kind:'timeline', ordered:true, items:[[]] })],
            ['Lista de verificación', () => ({ type:'list', kind:'checklist', ordered:false, items:[[]] })],
            ['Cita', () => ({ type:'quote', label:'Cita jurisprudencial', runs:[] })],
            ['Claves del caso', () => ({ type:'keys', items:[[],[],[]] })],
            ['Criterio editorial', () => ({ type:'criterion', runs:[] })],
            ...[2,3].map((count,index) => [
                index === 0 ? 'Dos columnas' : 'Tres columnas',
                () => ({ type:'columns', items:Array.from({length:count},() => []) })
            ])
        ];
        function insertionPicker(label, choices) {
            const picker = el('select');
            picker.setAttribute('aria-label',label);
            const prompt = el('option',label);
            prompt.value = '';
            picker.append(prompt);
            for (const [index,[name]] of choices.entries()) {
                const option = el('option',name);
                option.value = String(index);
                picker.append(option);
            }
            picker.addEventListener('change', () => {
                if (picker.value === '') return;
                const [,create] = choices[Number(picker.value)];
                picker.value = '';
                insertResource(create());
            });
            resourceTools.options.append(picker);
        }
        insertionPicker('Insertar recurso', resources);
        insertionPicker('Insertar recuadro', Object.entries(C.calloutLabels).map(([kind,label]) =>
            [label, () => ({ type:'callout', kind, runs:[] })]
        ));

        const linkButton = button('Insertar enlace', () => {
            remember();
            const dialog = el('dialog', '', 'news-link-dialog');
            const f = field('Dirección HTTPS o ruta interna', 'link-url');
            dialog.append(
                el('h2', 'Insertar enlace en el texto'),
                f.wrap,
                button('Cancelar', () => dialog.close()),
                button('Aplicar enlace', () => {
                    const url = C.safeLink(f.input.value);
                    if (!url) {
                        f.input.setCustomValidity('Usa HTTPS o una ruta interna segura.');
                        f.input.reportValidity();
                        return;
                    }
                    dialog.close();
                    restore();
                    document.execCommand('createLink', false, url);
                    remember();
                    markDirty();
                    schedulePreviewUpdate();
                }, 'primary-button')
            );
            document.body.append(dialog);
            dialog.onclose = () => dialog.remove();
            dialog.showModal();
        });
        toolbar.append(showSymbol(linkButton,'🔗','Insertar enlace'));

        const inlineFile = el('input');
        inlineFile.id = 'news-inline-file';
        inlineFile.type = 'file';
        inlineFile.accept = 'image/png,image/jpeg,image/webp';
        inlineFile.hidden = true;
        let pendingImageAnchor = null;
        const addInterior = () => { pendingImageAnchor = selectedBlock; inlineFile.click(); };
        const interiorUploadStatus = el('span','','news-editor-help');
        interiorUploadStatus.setAttribute('role','status');
        toolbar.append(showSymbol(button('Subir imagen del desarrollo',addInterior),'▧','Subir imagen del desarrollo'),interiorUploadStatus);

        inlineFile.onchange = async () => {
            const anchor = pendingImageAnchor;
            const file = inlineFile.files[0];
            if (!file) return;
            try {
                status.textContent = 'Subiendo imagen del desarrollo…';
                interiorUploadStatus.textContent = status.textContent;
                const uploaded = await uploadFile(file);
                if (!form.isConnected) return;
                recordEdit();
                const newImg = imageBlock({ path: uploaded.path, alt: '', caption: '', size: 'full', fit:'natural', x: 50, y: 50 });
                if (anchor?.parentElement === host) anchor.after(newImg);
                else host.append(newImg);
                if (!newImg.nextElementSibling) newImg.after(el('p'));
                window.LNENewsImages.select(newImg);
                recordEdit();
                markDirty();
                schedulePreviewUpdate();
                status.textContent = 'Imagen agregada. Puedes arrastrarla entre párrafos.';
                interiorUploadStatus.textContent = '';
            } catch (error) {
                status.textContent = error.message;
                interiorUploadStatus.textContent = error.message;
            }
            inlineFile.value = '';
        };

        host.onpaste = event => {
            if (event.target.closest('input,textarea,select,[contenteditable="false"]')) return;
            event.preventDefault();
            const html = event.clipboardData.getData('text/html');
            const plain = event.clipboardData.getData('text/plain');
            const cursor = getSelection();
            const anchor = cursor.anchorNode;
            const anchorElement = anchor?.nodeType === 1 ? anchor : anchor?.parentElement;
            const box = anchorElement?.closest('.dossier-keys li, .lne-news-callout > p, .dossier-criterion > p');
            if (box?.contains(cursor.focusNode)) {
                document.execCommand('insertText', false, plain.replace(/\s*\r?\n\s*/g,' '));
            } else {
                const temp = html ? new DOMParser().parseFromString(html, 'text/html').body : document.createElement('div');
                if (!html) temp.textContent = plain;
                const clean = el('div');
                renderBlocks(clean, parseBlocks(temp));
                document.execCommand('insertHTML', false, clean.innerHTML);
            }
            remember();
            markDirty();
            schedulePreviewUpdate();
        };

        article.prepend(toolbar);
        const alignment = toolMenu('Alineación');
        const alignmentIcons = document.createElementNS('http://www.w3.org/2000/svg','svg');
        alignmentIcons.setAttribute('viewBox','0 0 20 20');
        alignmentIcons.setAttribute('aria-hidden','true');
        alignmentIcons.innerHTML = '<path d="M3 4h14M3 8h9M3 12h14M3 16h9"/>';
        const alignToggle = alignment.menu.querySelector('summary');
        alignToggle.replaceChildren(alignmentIcons);
        alignToggle.title = 'Alineación de la bajada';
        alignToggle.setAttribute('aria-label','Alineación de la bajada');
        for (const [value,label,lines] of [
            ['start','Izquierda','M3 4h14M3 8h9M3 12h14M3 16h9'],
            ['center','Centrada','M3 4h14M6 8h8M3 12h14M6 16h8'],
            ['end','Derecha','M3 4h14M8 8h9M3 12h14M8 16h9'],
            ['justify','Justificada','M3 4h14M3 8h14M3 12h14M3 16h14']
        ]) {
            const control = showSymbol(button(label, () => {
                subtitleAlign = value;
                C.styleSubtitle(fields.subtitle,{ subtitle_size:subtitleSize, subtitle_align:subtitleAlign });
                for (const item of alignment.options.querySelectorAll('button')) item.setAttribute('aria-pressed',String(item === control));
                markDirty();
                schedulePreviewUpdate();
            }),'',label);
            const icon = alignmentIcons.cloneNode(true);
            icon.firstElementChild.setAttribute('d',lines);
            control.append(icon);
            control.setAttribute('aria-pressed',String(subtitleAlign === value));
            control.onmousedown = event => event.preventDefault();
            alignment.options.append(control);
        }
        const underline = toolbar.querySelector('[data-format="underline"]');
        underline.after(alignment.menu);
        toolbar.append(formatTools.menu,resourceTools.menu);
        toolbar.querySelectorAll('button,select').forEach(control => control.disabled = !editable);
        renderBlocks(host, doc.content);
        const renderedSources = el('div', '', 'lne-news-prose news-editor-sources');
        renderedSources.addEventListener('click', event => { if (event.target.closest('a')) event.preventDefault(); });
        article.append(
            bodyEditor,
            renderedSources,
            inlineFile,
            ...(editable ? [button('Subir imagen al desarrollo',addInterior)] : []),
            el('p', 'Selecciona un bloque para moverlo o quitarlo.', 'news-editor-help')
        );


        // Fuentes de información
        const sources = el('div', '', 'news-sources-section');
        sources.append(el('h2', 'Fuentes de información consultadas'));
        function addSource(source = { label:'', url:'' }) {
            const entry = el('div', '', 'news-source');
            const label = field('Nombre de la fuente', 'source-label', source.label, 'input', 250);
            const url = field('Enlace oficial o referencia', 'source-url', source.url, 'input', 2048);
            label.input.oninput = () => { markDirty(); schedulePreviewUpdate(); };
            url.input.oninput = () => { markDirty(); schedulePreviewUpdate(); };
            entry.append(label.wrap, url.wrap, button('Quitar fuente', () => { entry.remove(); markDirty(); schedulePreviewUpdate(); }));
            sources.append(entry);
        }
        doc.sources.forEach(addSource);
        main.append(sources, button('Añadir fuente', () => { addSource(); markDirty(); schedulePreviewUpdate(); }));

        // Side panel: Metadatos
        add(side, 'Slug / URL pública', 'slug', doc.slug, 'input', 140);
        if (importedDocument && doc.slug && doc.slug !== C.suggestSlug(doc.title)) fields.slug.dataset.custom = '1';
        if (row?.published_at) side.append(el('p', 'Usa «Publicar cambios» para actualizar el enlace. La dirección anterior seguirá funcionando.', 'news-field-help'));
        fields.title.addEventListener('input', () => {
            if (!row && !fields.slug.dataset.custom) fields.slug.value = C.suggestSlug(fields.title.innerText);
            schedulePreviewUpdate();
        });
        fields.slug.oninput = () => { fields.slug.dataset.custom = '1'; markDirty(); schedulePreviewUpdate(); };
        fields.subtitle.addEventListener('input', schedulePreviewUpdate);
        fields.introduction.addEventListener('input', schedulePreviewUpdate);

        const categoryLabel = el('label','Materia o categoría jurídica','news-field');
        const categorySelect = el('select');
        categorySelect.name = 'category';
        for (const [value,label] of [['','Selecciona una categoría'], ...C.categories.map(name => [name,name])]) {
            const option = el('option',label);
            option.value = value;
            categorySelect.append(option);
        }
        const categoryMatch = C.categories.find(name => name.toLowerCase() === doc.category?.toLowerCase());
        if (row && doc.category && !categoryMatch) {
            const previous = el('option',doc.category + ' (categoría anterior)');
            previous.value = doc.category;
            categorySelect.append(previous);
        }
        categorySelect.value = categoryMatch || (row ? doc.category : '') || '';
        categorySelect.onchange = markDirty;
        fields.category = categorySelect;
        categoryLabel.append(categorySelect);
        side.append(categoryLabel);
        if (!row && doc.category && !categoryMatch) {
            side.append(el('p','Categoría en el Word: ' + doc.category + '. Elige una de las categorías disponibles.','news-editor-help'));
        }
        const publicationDate = add(side, 'Fecha editorial de publicación (opcional)', 'publication_date', doc.publication_date || '');
        publicationDate.type = 'date';
        publicationDate.value = doc.publication_date || '';
        const readingMinutes = add(side, 'Minutos de lectura (opcional)', 'reading_minutes', doc.reading_minutes ?? '');
        const readingEstimate = el('p', '', 'news-editor-help');
        side.append(readingEstimate);
        const sizeControls = el('fieldset', '', 'news-title-size');
        sizeControls.setAttribute('aria-label','Tamaño de selección');
        const sizeInput = el('input');
        sizeInput.type = 'number';
        sizeInput.min = 25;
        sizeInput.max = 400;
        sizeInput.value = 100;
        sizeInput.disabled = !editable;
        sizeInput.setAttribute('aria-label','Tamaño del texto en porcentaje');
        const legacyScale = [100,70,85,100,115,135,160,190];
        const sizeMark = '[data-news-scale],[data-news-size],font[size]';
        function selectionScale() {
            const start = selection?.startContainer;
            const mark = (start?.nodeType === 1 ? start : start?.parentElement)?.closest(sizeMark);
            return Number(mark?.dataset.newsScale) || legacyScale[Number(mark?.dataset.newsSize || mark?.getAttribute('size'))] || 100;
        }
        function changeSelectionSize(requested) {
            const value = Math.max(25, Math.min(400, Math.round(requested)));
            if (!editable || !selection || selection.collapsed || !activeText.contains(selection.commonAncestorContainer)) {
                status.textContent = 'Selecciona primero el texto cuyo tamaño quieres cambiar.';
                sizeInput.value = selectionScale();
                return;
            }
            const {startContainer,endContainer,startOffset,endOffset} = selection;
            const walker = document.createTreeWalker(activeText, NodeFilter.SHOW_TEXT);
            const pieces = [];
            while (walker.nextNode()) {
                const text = walker.currentNode;
                if (!selection.intersectsNode(text) || text.parentElement.closest('[contenteditable="false"]')) continue;
                const from = text === startContainer ? startOffset : 0;
                const to = text === endContainer ? endOffset : text.length;
                if (from < to) pieces.push({text,from,to});
            }
            if (!pieces.length) return;
            recordEdit();
            restore();
            const spans = pieces.map(({text,from,to}) => {
                const parent = text.parentElement;
                let base = parent;
                for (let mark = parent.closest(sizeMark); mark && activeText.contains(mark); mark = base.closest(sizeMark)) base = mark.parentElement;
                const ratio = parseFloat(getComputedStyle(base).fontSize) / parseFloat(getComputedStyle(parent).fontSize);
                if (to < text.length) text.splitText(to);
                const part = from ? text.splitText(from) : text;
                const span = el('span');
                span.dataset.newsScale = value;
                span.style.fontSize = (value * ratio) + '%';
                part.before(span);
                span.append(part);
                return span;
            });
            const range = document.createRange();
            range.setStart(spans[0].firstChild,0);
            range.setEnd(spans.at(-1).firstChild,spans.at(-1).firstChild.length);
            getSelection().removeAllRanges();
            getSelection().addRange(range);
            remember();
            sizeInput.value = value;
            markDirty();
            schedulePreviewUpdate();
        }
        sizeInput.onchange = () => changeSelectionSize(sizeInput.valueAsNumber || selectionScale());
        sizeInput.onkeydown = event => {
            if (event.key === 'Enter') { event.preventDefault(); sizeInput.blur(); }
        };
        const smaller = button('A−', () => changeSelectionSize(selectionScale() - 1));
        const larger = button('A+', () => changeSelectionSize(selectionScale() + 1));
        smaller.onmousedown = larger.onmousedown = event => event.preventDefault();
        showSymbol(smaller,'A−','Disminuir tamaño del texto seleccionado');
        showSymbol(larger,'A+','Aumentar tamaño del texto seleccionado');
        smaller.disabled = larger.disabled = !editable;
        sizeControls.append(smaller,sizeInput,el('span','%'),larger);
        toolbar.prepend(sizeControls);
        hero.style.setProperty('--dossier-title-step', titleSize);
        readingMinutes.type = 'number';
        readingMinutes.min = 1;
        readingMinutes.max = 999;
        readingMinutes.step = 1;
        side.append(el('p', 'Deja el campo vacío para usar el cálculo automático. Sin fecha editorial se muestra la de publicación.', 'news-editor-help'));

        const summaryInput = add(side, 'Resumen de portada', 'summary', doc.summary, 'textarea', C.coverSummaryLimit);
        summaryInput.rows = 5;
        const summaryCount = el('p', '', 'news-editor-help');
        side.append(summaryCount);
        summaryInput.setAttribute('aria-describedby','news-summary-count');
        summaryCount.id = 'news-summary-count';
        function updateSummaryCount() {
            summaryCount.textContent = `${summaryInput.value.length} / ${C.coverSummaryLimit} caracteres` +
                (summaryInput.value.length > C.coverSummaryLimit ? ' · Solo se muestra un extracto en portada.' : '');
        }
        updateSummaryCount();
        summaryInput.addEventListener('input',updateSummaryCount);
        summaryInput.addEventListener('input',schedulePreviewUpdate);

        add(side, 'Autor o responsable editorial', 'author_name', doc.author_name, 'input', 160);
        add(side, 'Cargo del autor', 'author_role', doc.author_role || '', 'input', 160);
        fields.author_name.addEventListener('input', schedulePreviewUpdate);

        // Portada
        const coverFile = el('input');
        coverFile.type = 'file';
        coverFile.accept = 'image/png,image/jpeg,image/webp';
        coverFile.id = 'news-cover-file';
        const fileLabel = el('label', 'Imagen de portada (horizontal recomendada)', 'news-field');
        fileLabel.append(coverFile);
        side.append(fileLabel);

        const coverSettings = el('section', '', 'news-cover-settings news-photo-panel');
        coverSettings.hidden = true;
        coverSettings.setAttribute('aria-label','Ajustes de portada');
        const coverSummary = el('h2','Ajustar portada');
        coverSummary.tabIndex = -1;
        const coverControls = el('div','','news-cover-controls');
        const coverDimensions = el('p','','news-editor-help');
        coverSettings.append(coverSummary,coverDimensions,coverControls);
        side.prepend(coverSettings);
        const coverMode = el('select');
        coverMode.setAttribute('aria-label','Encuadre de portada');
        for (const [value,label] of [['full','Imagen completa · sin recorte'],['panorama','Recorte panorámico · 16:5 en escritorio']]) {
            const option = el('option',label);
            option.value = value;
            coverMode.append(option);
        }
        coverMode.value = doc.cover?.coverMode === 'full' || !doc.cover ? 'full' : 'panorama';
        coverMode.onchange = () => { updateCover(); markDirty(); schedulePreviewUpdate(); };
        coverControls.append(coverMode);
        function showCoverSettings(show) {
            coverSettings.hidden = !show;
            hero.querySelector('.news-cover-trigger')?.setAttribute('aria-expanded',String(show));
            if (show) window.LNENewsImages.select(null);
        }
        state.closeOutsidePhoto = event => {
            if (!form.isConnected) return;
            if (!toolbar.contains(event.target)) closeToolMenus();
            if (!event.target.closest('.news-cover-preview,.news-cover-settings')) showCoverSettings(false);
            if (!event.target.closest('.news-doc-image,.news-image-settings-slot')) window.LNENewsImages.select(null);
            if (event.target.closest('.news-doc-image')) showCoverSettings(false);
        };
        add(coverControls, 'Texto alternativo de portada', 'cover_alt', doc.cover?.alt || '', 'input', 300);
        fields.cover_alt.addEventListener('input', schedulePreviewUpdate);

        add(coverControls, 'Rótulo de portada (opcional)', 'cover_label', doc.cover?.label || '', 'input', 160);
        add(coverControls, 'Pie de foto de portada', 'cover_caption', doc.cover?.caption || '', 'textarea', 1000);
        add(coverControls, 'Crédito fotográfico de portada', 'cover_credit', doc.cover?.credit || '', 'input', 300);
        add(coverControls, 'Fuente de portada (URL opcional)', 'cover_source', doc.cover?.source || '', 'input', 2048);
        for (const key of ['cover_alt','cover_label','cover_caption','cover_credit','cover_source']) fields[key].addEventListener('input', updateCover);
        fields.cover_caption.addEventListener('input', schedulePreviewUpdate);

        const coverCreditPresets = el('div', '', 'news-credit-presets');
        for (const [chipLabel, chipText] of [
            ['IA', 'Ilustración generada con IA | La Norma Express'],
            ['Composición LNE', 'Composición gráfica: La Norma Express']
        ]) {
            const chip = button(chipLabel, () => {
                const cur = fields.cover_caption.value.trim();
                fields.cover_caption.value = cur ? `${cur}\n${chipText}` : chipText;
                updateCover();
                markDirty();
                schedulePreviewUpdate();
            }, 'news-credit-chip');
            coverCreditPresets.append(chip);
        }
        coverControls.append(coverCreditPresets);

        for (const axis of ['x','y']) {
            const input = add(coverControls, axis === 'x' ? 'Encuadre horizontal (%)' : 'Encuadre vertical (%)', 'cover_' + axis, doc.cover?.[axis] ?? 50);
            input.type = 'range';
            input.min = 0;
            input.max = 100;
            input.oninput = () => { updateCover(); markDirty(); schedulePreviewUpdate(); };
        }

        coverControls.append(el('small', 'Imagen completa: 1920 × 1080 px. Recorte panorámico: 1920 × 600 px en escritorio.'));
        let coverPath = doc.cover?.path || null;
        function resetCoverDetails() {
            for (const key of ['alt','label','caption','credit','source']) fields['cover_' + key].value = '';
            fields.cover_x.value = fields.cover_y.value = '50';
        }
        function removeCover() {
            coverPath = null;
            showCoverSettings(false);
            resetCoverDetails();
            updateCover();
            markDirty();
            schedulePreviewUpdate();
            coverFile.focus({preventScroll:true});
        }
        const deleteCover = button('Eliminar portada', removeCover);
        const replaceCover = button('Reemplazar portada', () => coverFile.click());
        coverControls.append(replaceCover, deleteCover,
            button('Cerrar ajustes', () => {
                showCoverSettings(false);
                hero.querySelector('.news-cover-trigger')?.focus();
            }));
        function updateCover() {
            hero.querySelector('.lne-news-detail-cover')?.remove();
            titleCard.querySelector('.dossier-cover-credit')?.remove();
            const updated = C.header({ ...doc, cover:coverValue() });
            const cover = updated.querySelector('.lne-news-detail-cover');
            const credit = updated.querySelector('.dossier-cover-credit');
            hero.classList.toggle('has-cover', Boolean(cover));
            if (cover) {
                cover.classList.add('news-cover-preview');
                const image = cover.querySelector('img');
                const showDimensions = () => {
                    if (image.naturalWidth) coverDimensions.textContent = image.naturalWidth + ' × ' + image.naturalHeight + ' px · archivo cargado';
                };
                image.addEventListener('load',showDimensions,{ once:true });
                showDimensions();
                const trigger = button('', () => {
                    if (!editable) return;
                    showCoverSettings(coverSettings.hidden);
                    if (!coverSettings.hidden) coverSummary.focus();
                },'news-cover-trigger');
                trigger.setAttribute('aria-label','Editar imagen de portada');
                trigger.setAttribute('aria-expanded',String(!coverSettings.hidden));
                image.replaceWith(trigger);
                trigger.append(image);
                hero.prepend(cover);
            }
            if (credit) titleCard.append(credit);
            fields.cover_x.disabled = fields.cover_y.disabled = coverMode.value === 'full' || !editable;
            deleteCover.hidden = !coverPath;
            replaceCover.disabled = deleteCover.disabled = coverFile.disabled = !editable;
        }

        coverFile.onchange = async () => {
            if (!coverFile.files[0]) return;
            try {
                status.textContent = 'Subiendo imagen de portada…';
                const uploaded = await uploadFile(coverFile.files[0]);
                if (!form.isConnected) return;
                resetCoverDetails();
                coverPath = uploaded.path;
                coverMode.value = 'full';
                updateCover();
                showCoverSettings(true);
                markDirty();
                schedulePreviewUpdate();
            } catch (error) {
                status.textContent = error.message;
            }
            coverFile.value = '';
        };
        updateCover();

        grid.append(main, side);
        formPane.append(grid);

        // PANE 2: LIVE PREVIEW PANE (Split Screen)
        const previewPane = el('div', '', 'news-live-preview-pane');
        const previewHeader = el('div', '', 'news-live-preview-header');

        const deviceBar = el('div', '', 'news-device-bar');
        const btnPc = button('PC', () => setPreviewDevice('pc'), 'device-btn active');
        const btnTablet = button('Tablet', () => setPreviewDevice('tablet'), 'device-btn');
        const btnMobile = button('Celular', () => setPreviewDevice('mobile'), 'device-btn');
        deviceBar.append(btnPc, btnTablet, btnMobile);

        const previewStatus = el('span', 'Vista previa en tiempo real', 'news-live-badge');
        const btnClosePreview = button('Ocultar vista previa', () => toggleLivePreview(false), 'btn-close-preview');
        previewHeader.append(deviceBar, previewStatus, btnClosePreview);

        const viewportWrap = el('div', '', 'news-preview-viewport-wrap');
        const viewport = el('div', '', 'news-preview-viewport device-pc');
        viewportWrap.append(viewport);
        previewPane.append(previewHeader, viewportWrap);

        workspace.append(formPane, previewPane);
        const previewController=window.LNENewsPreview.create(viewport,viewportWrap,previewStatus);state.previewController=previewController;
        const zoomButton=button('Ver a 100%',()=>{zoomButton.textContent=previewController.zoom()?'Ajustar al panel':'Ver a 100%';});previewHeader.append(zoomButton);
        const fullscreen = button('Pantalla completa', async () => {
            try {
                if (document.fullscreenElement === previewPane) await document.exitFullscreen();
                else await previewPane.requestFullscreen();
            } catch (error) {
                status.textContent = 'El navegador no pudo abrir la pantalla completa.';
            }
        });
        previewPane.addEventListener('fullscreenchange', () => {
            fullscreen.textContent = document.fullscreenElement === previewPane ? 'Salir de pantalla completa' : 'Pantalla completa';
            previewController.resize();
        });
        previewHeader.append(fullscreen);
        previewHeader.append(button('Abrir en otra pestaña',()=>{try{preview(value(),state.row?.published_at);}catch(error){status.textContent=error.message;}}));

        // Status & Action Bar
        const isPublished = Boolean(row?.published_at);
        const status = el('p', row
            ? `Estado: ${C.labels[row.state] || row.state} · Revisión ${row.revision}${row.state === 'publicado' ? ' · Versión publicada activa' : isPublished ? ' · Publicada anteriormente' : ''}`
            : 'Nueva noticia · Sin guardar', 'news-editor-status');
        status.setAttribute('role', 'status');

        const actions = el('div', '', 'news-action-bar');
        const autosave = el('input');
        autosave.type = 'checkbox';
        autosave.checked = Boolean(state.autosave);
        const autosaveLabel = el('label', '', 'news-autosave');
        autosaveLabel.append(autosave, el('span','Guardar borrador automáticamente'));
        let autosaveTimer;
        state.queueAutosave = () => {
            clearTimeout(autosaveTimer);
            if (!autosave.checked || state.row?.state !== 'borrador' || !can('news_edit')) return;
            autosaveTimer = setTimeout(async () => {
                if (!form.isConnected || !state.dirty || state.row?.state !== 'borrador') return;
                if (state.busy) { state.queueAutosave?.(); return; }
                const version = state.editVersion;
                const id = state.row.id;
                await action(async () => {
                    const saved = await api('/articles/' + id, {
                        method:'PATCH', body:{ document:value(), revision:state.row.revision }
                    });
                    if (!form.isConnected) return;
                    state.row = saved;
                    state.dirty = state.editVersion !== version;
                    if (!state.dirty) {
                        status.setAttribute('role','status');
                        status.textContent = `Borrador guardado automáticamente · Revisión ${saved.revision}`;
                    }
                    if (historyPanel) {
                        const nextHistory = editorialHistory(saved);
                        nextHistory.open = historyPanel.open;
                        historyPanel.replaceWith(nextHistory);
                        historyPanel = nextHistory;
                    }
                });
            }, 1800);
        };
        autosave.onchange = () => {
            state.autosave = autosave.checked;
            state.queueAutosave();
        };

        function coverValue() {
            return coverPath ? {
                path:coverPath,
                source:fields.cover_source.value.trim(),
                alt:fields.cover_alt.value,
                label:fields.cover_label.value,
                caption:fields.cover_caption.value,
                size:'full', fit:'wide', coverMode:coverMode.value, credit:fields.cover_credit.value,
                x:Number(fields.cover_x.value),
                y:Number(fields.cover_y.value)
            } : null;
        }

        function draftDocument() {
            const introduction = fields.introduction.innerText.trim();
            return {
                version: 1,
                title: fields.title.innerText.trim(),
                title_runs: inlineRuns(fields.title),
                title_size:titleSize,
                subtitle: fields.subtitle.innerText.trim(),
                subtitle_runs: inlineRuns(fields.subtitle),
                subtitle_size:subtitleSize, subtitle_align:subtitleAlign,
                slug: fields.slug.value,
                summary: fields.summary.value.trim(),
                category: fields.category.value,
                author_name: fields.author_name.value,
                author_role: fields.author_role.value,
                introduction,
                introduction_runs: inlineRuns(fields.introduction),
                publication_date:publicationDate.value,
                reading_minutes:readingMinutes.value,
                impact: doc.impact,
                cover: coverValue(),
                content: parseBlocks(host),
                sources: [...sources.querySelectorAll('.news-source')].map(entry => ({
                    label: entry.querySelector('[name="source-label"]').value,
                    url: entry.querySelector('[name="source-url"]').value
                })).filter(source => source.label.trim() || source.url.trim())
            };
        }
        function value() { return C.validate(draftDocument()); }

        async function action(task) {
            if (state.busy) return;
            state.busy = true;
            actions.querySelectorAll('button').forEach(b => b.disabled = true);
            try {
                await task();
            } catch (error) {
                status.textContent = error.message;
                status.setAttribute('role', 'alert');
            } finally {
                state.busy = false;
                if (panel.contains(actions)) syncActions();
            }
        }

        async function saveDocument(next, document) {
            const current = state.row;
            return api('/articles' + (current ? '/' + current.id : ''), {
                method: current ? 'PATCH' : 'POST',
                body: { ...(document ? { document } : {}), revision:current?.revision, ...(next ? { state:next } : {}) }
            });
        }
        function finish(saved) {
            state.dirty = false;
            editor(saved,true);
        }
        async function save() { finish(await saveDocument(undefined,value())); }
        const saveButton = button(['revision','aprobado'].includes(row?.state) ? 'Guardar cambios' : 'Guardar borrador',
            () => action(save), 'primary-button');
        saveButton.id = 'news-save';
        const reviewButton = button('Enviar a revisión', () => action(async () => {
            finish(await saveDocument('revision',value()));
        }), 'primary-button');
        const publishButton = button(row?.published_at ? 'Publicar cambios' : 'Publicar noticia', () => action(async () => {
            const doc = C.validate(draftDocument(),true);
            const missing = [];
            if (!doc.introduction.trim()) missing.push('introducción');
            if (!doc.content.some(block => block.type === 'image' || (block.runs || []).some(run => run.text.trim()) ||
                (block.items || block.headers || []).flat().some(run => run.text?.trim()))) missing.push('contenido');
            if (!doc.sources.length) missing.push('fuentes');
            if (missing.length && !confirm('La noticia no incluye: ' + missing.join(', ') + '. ¿Publicar de todos modos?')) return;
            finish(await saveDocument('publicado',!state.row || state.dirty ? doc : undefined));
        }), 'primary-button');
        actions.append(saveButton,reviewButton,publishButton,
            button('Previsualizar',()=>{toggleLivePreview(true);if(innerWidth<1000)setMobileTab('preview');}));

        for (const [next, label, permission] of [
            ['despublicado','Despublicar','news_publish'],
            ['borrador','Volver a borrador','news_edit']
        ]) {
            const b = button(label, () => action(async () => {
                if (next === 'despublicado' && !confirm('¿Retirar esta noticia del listado público?')) return;
                finish(await saveDocument(next,state.dirty ? value() : undefined));
            }));
            b.dataset.transition = next;
            b.dataset.permission = permission;
            actions.append(b);
        }

        function syncActions() {
            const current = state.row;
            const stateName = current?.state;
            const inactive = ['archivado','papelera'].includes(stateName);
            const write = can(current ? 'news_edit' : 'news_create');
            const canPublish = !inactive && can('news_publish') && (current || write);
            saveButton.hidden = inactive || !write;
            saveButton.disabled = saveButton.hidden;
            publishButton.hidden = !canPublish;
            publishButton.disabled = publishButton.hidden;
            reviewButton.hidden = canPublish || inactive || !write || !can('news_submit') || (current && stateName !== 'borrador');
            reviewButton.disabled = reviewButton.hidden;
            autosaveLabel.hidden = stateName !== 'borrador' || !can('news_edit');
            actions.querySelectorAll('[data-transition]').forEach(b => {
                const available = C.transitions[stateName]?.includes(b.dataset.transition);
                b.hidden = !can(b.dataset.permission) || !available;
                b.disabled = b.hidden;
            });
            actions.querySelectorAll('button:not([hidden])').forEach(b => {
                if (b !== saveButton && b !== reviewButton && b !== publishButton && !b.dataset.transition) b.disabled = false;
            });
        }

        function toggleLivePreview(force) {
            state.previewActive = typeof force === 'boolean' ? force : !state.previewActive;
            if (!state.previewActive && document.fullscreenElement === previewPane) document.exitFullscreen().catch(() => {});
            workspace.classList.toggle('has-live-preview', state.previewActive);
            btnTogglePreview.textContent = state.previewActive ? 'Ocultar vista previa' : 'Activar vista previa';
            btnTogglePreview.classList.toggle('active', state.previewActive);
            btnTogglePreview.setAttribute('aria-expanded',String(state.previewActive));
            if(innerWidth<1000){state.activeTab=state.previewActive?'preview':'edit';workspace.classList.toggle('show-mobile-preview',state.previewActive);tabEdit.classList.toggle('active',!state.previewActive);tabPrev.classList.toggle('active',state.previewActive);}
            if (state.previewActive) { updateLivePreview(); previewController.resize(); }
        }

        function setPreviewDevice(device) {
            state.previewDevice = device;
            viewport.className = `news-preview-viewport device-${device}`;
            previewController.device(device);
            [btnPc, btnTablet, btnMobile].forEach(b => b.classList.remove('active'));
            if (device === 'pc') btnPc.classList.add('active');
            if (device === 'tablet') btnTablet.classList.add('active');
            if (device === 'mobile') btnMobile.classList.add('active');
        }

        function setMobileTab(tab) {
            state.activeTab = tab;
            tabEdit.classList.toggle('active', tab === 'edit');
            tabPrev.classList.toggle('active', tab === 'preview');
            workspace.classList.toggle('show-mobile-preview', tab === 'preview');
            state.previewActive=tab==='preview';workspace.classList.toggle('has-live-preview',state.previewActive);if(tab==='preview')updateLivePreview();
            btnTogglePreview.textContent=state.previewActive?'Ocultar vista previa':'Activar vista previa';btnTogglePreview.setAttribute('aria-expanded',String(state.previewActive));
        }

        const edits = history || { undo:[], redo:[], current:null };
        function recordEdit() {
            if (!form.isConnected || !editable) return;
            const snapshot = JSON.stringify(draftDocument());
            if (snapshot === edits.current) return;
            if (edits.current !== null) edits.undo.push(edits.current);
            if (edits.undo.length > 60) edits.undo.shift();
            edits.current = snapshot;
            edits.redo.length = 0;
        }
        function restoreEdit(redo) {
            if (state.busy) return;
            recordEdit();
            const from = redo ? edits.redo : edits.undo;
            const to = redo ? edits.undo : edits.redo;
            if (!from.length) return;
            to.push(edits.current);
            edits.current = from.pop();
            const position = window.scrollY;
            editor(state.row,true,JSON.parse(edits.current),edits);
            panel.querySelector('.news-document')?.focus({ preventScroll:true });
            window.scrollTo(0,position);
        }
        const undo = button('Deshacer', () => restoreEdit(false));
        const redo = button('Rehacer', () => restoreEdit(true));
        undo.disabled = redo.disabled = !editable;
        toolbar.prepend(showSymbol(undo,'↶','Deshacer'),showSymbol(redo,'↷','Rehacer'));
        function closeToolMenus() {
            for (const menu of toolbar.querySelectorAll('details[open]')) menu.open = false;
        }
        toolbar.addEventListener('click', event => {
            if (event.target.closest('.news-toolbar-options button')) closeToolMenus();
        });
        form.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                closeToolMenus();
                showCoverSettings(false);
                window.LNENewsImages.select(null);
                return;
            }
            if (!editable || !(event.ctrlKey || event.metaKey) || event.altKey || !['z','y'].includes(event.key.toLowerCase())) return;
            event.preventDefault();
            restoreEdit(event.key.toLowerCase() === 'y' || event.shiftKey);
        });
        let previewDebounce;
        function schedulePreviewUpdate() {
            if (form.isConnected) state.captureDraft?.();
            clearTimeout(previewDebounce);
            previewDebounce = setTimeout(() => { recordEdit(); updateLivePreview(); }, 280);
        }

        function updateLivePreview() {
            if (!form.isConnected) return;
            const currentDoc = draftDocument();
            const minutes = C.estimateReadingMinutes(currentDoc);
            readingMinutes.placeholder = String(minutes);
            readingEstimate.textContent = `Estimación automática: ${minutes} min · ${C.readingWordsPerMinute} palabras por minuto.`;
            const publishedAt = state.row?.published_at;
            titleCard.querySelector('.lne-news-meta').replaceWith(C.articleMeta(currentDoc, publishedAt));
            const deck = titleCard.querySelector('.dossier-deck');
            deck.querySelector('.lne-news-byline')?.remove();
            const author = C.articleAuthor(currentDoc);
            if (author) deck.append(author);
            const sourceList = C.renderSources(currentDoc.sources);
            renderedSources.replaceChildren(...(sourceList ? [sourceList] : []));
            if (state.previewActive) previewController.update(currentDoc, { publishedAt });
        }

        let historyPanel = row ? editorialHistory(row) : null;
        syncActions();
        form.append(actions, status, workspace, autosaveLabel);
        form.onsubmit = e => { e.preventDefault(); action(save); };
        if (historyPanel) form.append(historyPanel);
        newsroom(heading, mobileTabs, form);
        updateLivePreview();
        edits.current = JSON.stringify(draftDocument());
        state.captureDraft = () => {
            if (!form.isConnected || !state.recoveryKey || !editable) return;
            try {
                sessionStorage.setItem(state.recoveryKey,JSON.stringify({
                    id:state.row?.id || null, revision:state.row?.revision, document:draftDocument(),
                    dirty:state.dirty, scroll:window.scrollY,
                    previewActive:state.previewActive, previewDevice:state.previewDevice, activeTab:state.activeTab
                }));
            } catch (_) {
                status.textContent = 'El navegador no pudo guardar la recuperación local. Usa Guardar borrador antes de recargar.';
            }
        };
        state.captureDraft();
        updateLivePreview();
        setPreviewDevice(state.previewDevice);
        if(state.previewActive)toggleLivePreview(true);
    }

    window.addEventListener('pagehide', () => state.captureDraft?.());
    window.addEventListener('beforeunload', () => state.captureDraft?.());
    document.addEventListener('pointerdown', event => state.closeOutsidePhoto?.(event));

    window.LNEAdminNews = {
        async mount() {
            if (!can('news_access') || panel.childElementCount || state.mountPending) return;
            state.mountPending = true;
            try {
                const session = await window.LNEAdminSession.client.auth.getSession();
                const user = session.data?.session?.user;
                if (!user) return;
                state.recoveryKey = 'lne_news_editor_v1:' + user.id;
                let recovered;
                try { recovered = JSON.parse(sessionStorage.getItem(state.recoveryKey)); } catch (_) {}
                if (recovered?.document) {
                    const document = recovered.document;
                    const validated = C.validate({ ...document,title:document.title || 'Borrador',slug:document.slug || 'borrador', sources:[] });
                    validated.sources = Array.isArray(document.sources) ? document.sources.map(source => ({ label:String(source.label || ''),url:String(source.url || '') })) : [];
                    validated.title = document.title || '';
                    validated.slug = document.slug || '';
                    const row = recovered.id ? await api('/articles/' + recovered.id) : null;
                    const changedElsewhere = row && row.revision !== recovered.revision;
                    Object.assign(state,{ previewActive:Boolean(recovered.previewActive),previewDevice:recovered.previewDevice,activeTab:recovered.activeTab });
                    editor(row,true,changedElsewhere ? null : validated);
                    state.dirty = changedElsewhere ? false : Boolean(recovered.dirty);
                    if (changedElsewhere) message('Se abrió una revisión más reciente de la noticia.',false);
                    const scroll = () => window.scrollTo(0,Number(recovered.scroll) || 0);
                    requestAnimationFrame(scroll);
                    Promise.all([...panel.querySelectorAll('.news-article-canvas img')].map(img => img.decode().catch(() => {})))
                        .then(() => { if (!state.dirty || Boolean(recovered.dirty) === state.dirty) requestAnimationFrame(scroll); });
                } else await inbox();
            } catch (error) {
                message('No se pudo recuperar la hoja: ' + error.message,true);
                panel.append(button('Abrir bandeja',inbox));
            } finally { state.mountPending = false; }
        },
        get dirty() { return state.dirty; }
    };

    document.addEventListener('lne-admin-session-ready', event => {
        if (!event.detail.authenticated) {
            state.captureDraft?.();
            state.captureDraft = null;
            panel.replaceChildren();
            state.row = null;
            state.dirty = false;
        }
    });

    document.addEventListener('DOMContentLoaded', async () => {
        if (!window.LNENewsLocalAuth) return;
        try {
            const response = await fetch('/api/news/health');
            const data = await response.json();
            if (!response.ok) {
                const copy = document.querySelector('.login-copy');
                if (copy) copy.textContent = 'Entorno de Noticias: ' + data.error;
            }
        } catch (_) {}
    });
})();
