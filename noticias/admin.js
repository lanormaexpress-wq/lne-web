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

    async function inbox() {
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
            ['aprobado', 'Aprobados'],
            ['publicado', 'Publicados'],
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
        panel.append(heading, filters);

        const status = message('Consultando noticias…');
        try {
            const result = await api(`/articles?page=${state.page}&q=${encodeURIComponent(state.search)}&state=${state.filter}`);
            if (revision !== state.listRevision || state.row) return;
            status.remove();

            const list = el('div', '', 'news-inbox');
            if (!result.articles.length) {
                message('No hay noticias para esta búsqueda o filtro. Puedes crear una nueva como borrador.', false, list);
            }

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
                detail.append(
                    el('h2', doc.title || 'Sin título'),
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
                        if (confirm('¿Retirar esta noticia de la web pública? Pasará a borrador y no será visible para los lectores.')) {
                            await api(`/articles/${row.id}/state`, { method:'POST', body:{ state:'borrador', revision:row.revision } });
                            inbox();
                        }
                    }, 'btn-action-despublicar'));
                }

                if (['borrador', 'revision', 'aprobado', 'publicado'].includes(row.state) && can('news_approve')) {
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
            panel.append(list, nav);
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
        const status = panel.querySelector('.news-editor-status');
        if (status) {
            status.textContent = 'Hay cambios sin guardar. Guardar actualizará tu borrador sin alterar la versión pública previa.';
        }
        panel.querySelectorAll('[data-transition]').forEach(b => b.disabled = true);
    }

    function renderRuns(parent, runs) { C.appendRuns(parent, runs); }

    function inlineRuns(parent, marks = {}) {
        const result = [];
        for (const n of parent.childNodes) {
            if (n.nodeType === 3) { if (n.textContent) result.push({ text:n.textContent, ...marks }); continue; }
            if (n.nodeType !== 1 || ['SCRIPT','STYLE','IFRAME','OBJECT','SVG','MATH','INPUT','BUTTON'].includes(n.tagName)) continue;
            if (n.tagName === 'BR') { result.push({ text:'\n', ...marks }); continue; }
            const next = { ...marks };
            if (['B','STRONG'].includes(n.tagName) || n.style.fontWeight === 'bold' || Number(n.style.fontWeight) >= 600) next.bold = true;
            if (['I','EM'].includes(n.tagName) || n.style.fontStyle === 'italic') next.italic = true;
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
                if (['UL','OL'].includes(n.tagName)) {
                    flush();
                    blocks.push({ type:'list', ordered:n.tagName === 'OL', items:[...n.children].filter(child => child.tagName === 'LI').map(child => inlineRuns(child,inherited)) });
                    continue;
                }
                if (['H1','H2','H3','H4','H5','H6'].includes(n.tagName) && !n.querySelector('ul,ol')) {
                    flush();
                    blocks.push({ type:'heading', runs:inlineRuns(n,inherited) });
                    continue;
                }
                if (n.querySelector(blockSelector)) {
                    flush();
                    const marks = {...inherited};
                    if (['B','STRONG'].includes(n.tagName)) marks.bold = true;
                    if (['EM','I'].includes(n.tagName)) marks.italic = true;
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

    function readImage(figure) {
        return {
            path: figure.dataset.path,
            alt: figure.querySelector('[name="image-alt"]')?.value || '',
            caption: figure.querySelector('[name="image-caption"]')?.value || '',
            size: figure.querySelector('[name="image-size"]')?.value || 'full',
            x: Number(figure.querySelector('[name="image-x"]')?.value ?? 50),
            y: Number(figure.querySelector('[name="image-y"]')?.value ?? 50)
        };
    }

    function imageBlock(info) {
        const figure = el('figure', '', `news-doc-image news-doc-image-${info.size || 'full'}`);
        figure.contentEditable = 'false';
        figure.dataset.path = info.path;
        figure.draggable = true;

        const img = el('img');
        img.src = C.media(info.path);
        img.alt = info.alt || '';
        img.style.objectPosition = `${info.x ?? 50}% ${info.y ?? 50}%`;
        figure.append(img);

        const controls = el('div', '', 'news-image-controls');

        // Tamaño de visualización
        const sizeField = el('label', 'Tamaño en el artículo', 'news-field news-field-inline');
        const sizeSelect = el('select');
        sizeSelect.name = 'image-size';
        for (const [val, lbl] of [['full', 'Ancho completo'], ['medium', 'Mediano centrado'], ['small', 'Reducido']]) {
            const opt = el('option', lbl);
            opt.value = val;
            if (val === (info.size || 'full')) opt.selected = true;
            sizeSelect.append(opt);
        }
        sizeSelect.onchange = () => {
            figure.className = `news-doc-image news-doc-image-${sizeSelect.value}`;
            markDirty();
        };
        sizeField.append(sizeSelect);
        controls.append(sizeField);

        // Texto alternativo
        const altField = field('Texto alternativo (accesibilidad)', 'image-alt', info.alt || '', 'input', 300);
        altField.input.placeholder = 'Describe lo que muestra la imagen para lectores de pantalla';
        altField.input.oninput = () => { img.alt = altField.input.value; markDirty(); };
        controls.append(altField.wrap);

        // Pie de foto multilínea y créditos
        const capField = field('Pie de foto y créditos fotográficos', 'image-caption', info.caption || '', 'textarea', 2000);
        capField.input.placeholder = 'Pie informativo y créditos (admite saltos de línea)';
        capField.input.rows = 2;
        capField.input.oninput = () => markDirty();

        // Botones de presets para créditos comunes
        const creditPresets = el('div', '', 'news-credit-presets');
        creditPresets.append(el('span', 'Crédito rápido: ', 'news-preset-label'));
        for (const [chipLabel, chipText] of [
            ['IA', 'Ilustración generada con IA | La Norma Express'],
            ['Composición LNE', 'Composición gráfica: La Norma Express'],
            ['Fotografía', 'Fotografía: archivo autorizado']
        ]) {
            const chip = button(chipLabel, () => {
                const current = capField.input.value.trim();
                capField.input.value = current ? `${current}\n${chipText}` : chipText;
                markDirty();
            }, 'news-credit-chip');
            creditPresets.append(chip);
        }
        capField.wrap.append(creditPresets);
        controls.append(capField.wrap);

        // Encuadre horizontal y vertical
        const framingWrap = el('div', '', 'news-framing-sliders');
        for (const [lbl, nm, val] of [['Encuadre H', 'image-x', info.x ?? 50], ['Encuadre V', 'image-y', info.y ?? 50]]) {
            const f = field(lbl, nm, val, 'input');
            f.input.type = 'range';
            f.input.min = 0;
            f.input.max = 100;
            f.input.oninput = () => {
                const cur = readImage(figure);
                img.style.objectPosition = `${cur.x}% ${cur.y}%`;
                markDirty();
            };
            framingWrap.append(f.wrap);
        }
        controls.append(framingWrap);

        // Botones de movimiento y eliminación
        const buttonBar = el('div', '', 'news-image-button-bar');
        buttonBar.append(
            button('Subir', () => {
                if (figure.previousElementSibling) {
                    figure.parentNode.insertBefore(figure, figure.previousElementSibling);
                    markDirty();
                }
            }),
            button('Bajar', () => {
                if (figure.nextElementSibling) {
                    figure.parentNode.insertBefore(figure.nextElementSibling, figure);
                    markDirty();
                }
            }),
            button('Quitar imagen', () => {
                figure.remove();
                markDirty();
            }, 'btn-remove-image')
        );
        controls.append(buttonBar);

        // Drag and drop events on figure
        figure.addEventListener('dragstart', e => {
            e.dataTransfer.setData('text/plain', 'lne-image-drag');
            figure.classList.add('is-dragging');
            window.__lneDraggingImage = figure;
        });
        figure.addEventListener('dragend', () => {
            figure.classList.remove('is-dragging');
            window.__lneDraggingImage = null;
        });

        figure.append(controls);
        return figure;
    }

    function setupDragAndDrop(host) {
        host.addEventListener('dragover', e => {
            if (!window.__lneDraggingImage) return;
            e.preventDefault();
            const target = e.target.closest('p, h2, ul, ol, figure.news-doc-image');
            if (target && target !== window.__lneDraggingImage && host.contains(target)) {
                const rect = target.getBoundingClientRect();
                const after = e.clientY > rect.top + rect.height / 2;
                document.querySelectorAll('.news-drop-guide').forEach(el => el.remove());
                const guide = el('div', '', 'news-drop-guide');
                if (after) target.after(guide);
                else target.before(guide);
            }
        });

        host.addEventListener('dragleave', e => {
            if (!host.contains(e.relatedTarget)) {
                document.querySelectorAll('.news-drop-guide').forEach(el => el.remove());
            }
        });

        host.addEventListener('drop', e => {
            const guide = host.querySelector('.news-drop-guide');
            if (window.__lneDraggingImage && guide) {
                e.preventDefault();
                guide.replaceWith(window.__lneDraggingImage);
                markDirty();
            }
            document.querySelectorAll('.news-drop-guide').forEach(el => el.remove());
        });
    }

    function renderBlocks(host, blocks) {
        host.replaceChildren();
        for (const block of blocks) {
            if (block.type === 'image') { host.append(imageBlock(block.image)); continue; }
            const node = el(block.type === 'heading' ? 'h2' : block.type === 'list' ? block.ordered ? 'ol' : 'ul' : 'p');
            if (block.type === 'list') {
                for (const runs of block.items) {
                    const li = el('li');
                    renderRuns(li, runs);
                    node.append(li);
                }
            } else {
                renderRuns(node, block.runs);
            }
            host.append(node);
        }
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

    // Modal preview for full inspection and backwards compatibility
    function preview(doc) {
        let validated;
        try { validated = C.validate(doc); } catch (error) { alert(error.message); return; }
        try {
            sessionStorage.setItem('lne_news_preview', JSON.stringify(validated));
            localStorage.setItem('lne_news_preview', JSON.stringify(validated));
        } catch (_) {}

        const dialog = el('dialog', '', 'news-preview-dialog');
        const bar = el('div', '', 'news-preview-controls');
        bar.append(
            el('strong', 'Vista previa — Sin publicar', 'news-preview-badge'),
            button('Cerrar', () => dialog.close())
        );
        const page = el('div', '', 'lne-news'), article = el('article', '', 'lne-news-detail'), heading = el('div', '', 'lne-news-article-heading');
        heading.append(
            el('p', validated.category || 'Materia jurídica', 'lne-news-eyebrow'),
            el('h1', validated.title),
            el('p', validated.subtitle || validated.summary, 'lne-news-lead'),
            el('p', `Por ${validated.author_name || 'Redacción editorial'} · La Norma Express`, 'lne-news-byline')
        );
        article.append(heading, C.figure(validated.cover, true), C.body(validated));
        page.append(article);
        dialog.append(bar, page);
        document.body.append(dialog);
        dialog.onclose = () => dialog.remove();
        dialog.showModal();
    }

    function editor(row) {
        ++state.listRevision;
        state.row = row;
        state.dirty = false;
        state.previewActive = false;
        state.previewDevice = 'pc';
        state.activeTab = 'edit';

        const doc = structuredClone(row?.document || blank());
        const fields = {};

        const heading = el('div', '', 'news-heading');
        const title = el('div');
        title.append(
            el('span', 'MESA DE REDACCIÓN / NOTICIAS', 'eyebrow'),
            el('h1', row ? (row.published_at ? 'Editar publicación vigente' : 'Editar noticia') : 'Nueva noticia'),
            el('p', row?.published_at
                ? 'La versión pública actual se mantendrá visible para los lectores hasta que apruebes y actualices este borrador.'
                : 'El contenido solo será visible públicamente tras su aprobación y publicación final.')
        );

        const headerActions = el('div', '', 'news-header-actions');
        const btnTogglePreview = button('Activar vista previa', () => toggleLivePreview(), 'btn-toggle-preview');
        btnTogglePreview.id = 'news-toggle-preview';
        headerActions.append(btnTogglePreview, button('← Bandeja', () => { if (leave()) inbox(); }));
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
        add(main, 'Título de la noticia', 'title', doc.title, 'input', 240).className = 'news-title-input';
        add(main, 'Subtítulo o bajada editorial', 'subtitle', doc.subtitle, 'textarea');
        add(main, 'Párrafo de introducción', 'introduction', doc.introduction, 'textarea', 4000);

        // Document toolbar
        const toolbar = el('div', '', 'news-editor-toolbar');
        toolbar.setAttribute('role', 'toolbar');
        toolbar.setAttribute('aria-label', 'Herramientas de formato del artículo');

        const host = el('div', '', 'news-document');
        host.id = 'news-document';
        host.contentEditable = can('news_edit') || (!row && can('news_create')) ? 'true' : 'false';
        host.setAttribute('role', 'textbox');
        host.setAttribute('aria-label', 'Cuerpo y contenido de la noticia');
        host.setAttribute('aria-multiline', 'true');
        host.oninput = () => { markDirty(); schedulePreviewUpdate(); };

        setupDragAndDrop(host);

        let selection = null;
        host.addEventListener('keyup', remember);
        host.addEventListener('mouseup', remember);
        function remember() {
            const current = getSelection();
            if (current.rangeCount && host.contains(current.anchorNode)) selection = current.getRangeAt(0).cloneRange();
        }
        function restore() {
            host.focus();
            if (selection && host.contains(selection.commonAncestorContainer)) {
                const current = getSelection();
                current.removeAllRanges();
                current.addRange(selection);
            }
        }

        const formatButtons = [
            ['Negrita', 'bold'],
            ['Cursiva', 'italic'],
            ['Subtítulo', 'formatBlock', 'h2'],
            ['Párrafo', 'formatBlock', 'p'],
            ['Viñetas', 'insertUnorderedList'],
            ['Numeración', 'insertOrderedList'],
            ['Deshacer', 'undo'],
            ['Rehacer', 'redo'],
            ['Quitar formato', 'removeFormat']
        ];
        for (const [lbl, cmd, val] of formatButtons) {
            const b = button(lbl, () => {
                restore();
                document.execCommand(cmd, false, val || null);
                remember();
                markDirty();
                schedulePreviewUpdate();
            });
            b.onmousedown = e => e.preventDefault();
            toolbar.append(b);
        }

        toolbar.append(button('Insertar enlace', () => {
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
        }));

        const inlineFile = el('input');
        inlineFile.id = 'news-inline-file';
        inlineFile.type = 'file';
        inlineFile.accept = 'image/png,image/jpeg,image/webp';
        inlineFile.hidden = true;
        toolbar.append(button('Insertar imagen', () => inlineFile.click()));

        inlineFile.onchange = async () => {
            try {
                status.textContent = 'Subiendo imagen horizontal…';
                const uploaded = await uploadFile(inlineFile.files[0]);
                const newImg = imageBlock({ path: uploaded.path, alt: '', caption: '', size: 'full', x: 50, y: 50 });
                host.append(newImg, el('p'));
                markDirty();
                schedulePreviewUpdate();
                status.textContent = 'Imagen agregada. Puedes arrastrarla entre párrafos.';
            } catch (error) {
                status.textContent = error.message;
            }
            inlineFile.value = '';
        };

        host.onpaste = event => {
            event.preventDefault();
            const html = event.clipboardData.getData('text/html');
            const plain = event.clipboardData.getData('text/plain');
            const temp = html ? new DOMParser().parseFromString(html, 'text/html').body : document.createElement('div');
            if (!html) temp.textContent = plain;
            const clean = el('div');
            renderBlocks(clean, parseBlocks(temp));
            restore();
            document.execCommand('insertHTML', false, clean.innerHTML);
            remember();
            markDirty();
            schedulePreviewUpdate();
        };

        renderBlocks(host, doc.content);
        main.append(
            toolbar,
            host,
            inlineFile,
            el('p', 'Consejo: Puedes arrastrar y soltar las imágenes entre párrafos o usar los botones de Subir/Bajar.', 'news-editor-help')
        );

        add(main, '¿Qué significa esto para ti? (Impacto práctico)', 'impact', doc.impact, 'textarea', 4000);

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
        add(side, 'Slug / URL permanente', 'slug', doc.slug, 'input', 140).readOnly = Boolean(row?.published_at);
        fields.title.addEventListener('input', () => {
            if (!row && !fields.slug.dataset.custom) fields.slug.value = C.slugify(fields.title.value);
            schedulePreviewUpdate();
        });
        fields.slug.oninput = () => { fields.slug.dataset.custom = '1'; markDirty(); schedulePreviewUpdate(); };
        fields.subtitle.addEventListener('input', schedulePreviewUpdate);
        fields.introduction.addEventListener('input', schedulePreviewUpdate);
        fields.impact.addEventListener('input', schedulePreviewUpdate);

        add(side, 'Materia o categoría jurídica', 'category', doc.category, 'input', 100);
        fields.category.addEventListener('input', schedulePreviewUpdate);

        add(side, 'Resumen para portadas y listados', 'summary', doc.summary, 'textarea', 700);
        fields.summary.addEventListener('input', schedulePreviewUpdate);

        add(side, 'Autor o responsable editorial', 'author_name', doc.author_name, 'input', 160);
        fields.author_name.addEventListener('input', schedulePreviewUpdate);

        // Portada
        const coverBox = el('div', '', 'news-cover-preview');
        const coverFile = el('input');
        coverFile.type = 'file';
        coverFile.accept = 'image/png,image/jpeg,image/webp';
        coverFile.id = 'news-cover-file';
        const fileLabel = el('label', 'Imagen de portada (horizontal recomendada)', 'news-field');
        fileLabel.append(coverFile);
        side.append(fileLabel, coverBox);

        add(side, 'Texto alternativo de portada', 'cover_alt', doc.cover?.alt || '', 'input', 300);
        fields.cover_alt.addEventListener('input', schedulePreviewUpdate);

        add(side, 'Pie de foto y crédito de portada', 'cover_caption', doc.cover?.caption || '', 'textarea', 1000);
        fields.cover_caption.addEventListener('input', schedulePreviewUpdate);

        const coverCreditPresets = el('div', '', 'news-credit-presets');
        for (const [chipLabel, chipText] of [
            ['IA', 'Ilustración generada con IA | La Norma Express'],
            ['Composición LNE', 'Composición gráfica: La Norma Express'],
            ['Fotografía', 'Fotografía: archivo autorizado']
        ]) {
            const chip = button(chipLabel, () => {
                const cur = fields.cover_caption.value.trim();
                fields.cover_caption.value = cur ? `${cur}\n${chipText}` : chipText;
                markDirty();
                schedulePreviewUpdate();
            }, 'news-credit-chip');
            coverCreditPresets.append(chip);
        }
        side.append(coverCreditPresets);

        for (const axis of ['x','y']) {
            const input = add(side, axis === 'x' ? 'Encuadre horizontal (%)' : 'Encuadre vertical (%)', 'cover_' + axis, doc.cover?.[axis] ?? 50);
            input.type = 'range';
            input.min = 0;
            input.max = 100;
            input.oninput = () => { updateCover(); markDirty(); schedulePreviewUpdate(); };
        }

        let coverPath = doc.cover?.path || null;
        function updateCover() {
            coverBox.replaceChildren();
            if (!coverPath) return;
            const img = el('img');
            img.src = C.media(coverPath);
            img.alt = fields.cover_alt.value || '';
            img.style.objectPosition = `${fields.cover_x.value}% ${fields.cover_y.value}%`;
            coverBox.append(img);
        }

        coverFile.onchange = async () => {
            try {
                status.textContent = 'Subiendo imagen de portada…';
                const uploaded = await uploadFile(coverFile.files[0]);
                coverPath = uploaded.path;
                updateCover();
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

        // Status & Action Bar
        const isPublished = Boolean(row?.published_at);
        const status = el('p', row
            ? `Estado: ${C.labels[row.state] || row.state} · Revisión ${row.revision}${isPublished ? ' · Versión publicada activa' : ''}`
            : 'Nueva noticia · Sin guardar', 'news-editor-status');
        status.setAttribute('role', 'status');

        const actions = el('div', '', 'news-action-bar');

        function value() {
            return C.validate({
                version: 1,
                title: fields.title.value,
                subtitle: fields.subtitle.value,
                slug: fields.slug.value,
                summary: fields.summary.value,
                category: fields.category.value,
                author_name: fields.author_name.value,
                introduction: fields.introduction.value,
                impact: fields.impact.value,
                cover: coverPath ? {
                    path: coverPath,
                    alt: fields.cover_alt.value,
                    caption: fields.cover_caption.value,
                    x: Number(fields.cover_x.value),
                    y: Number(fields.cover_y.value)
                } : null,
                content: parseBlocks(host),
                sources: [...sources.querySelectorAll('.news-source')].map(entry => ({
                    label: entry.querySelector('[name="source-label"]').value,
                    url: entry.querySelector('[name="source-url"]').value
                }))
            });
        }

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

        async function save() {
            const saved = await api('/articles' + (state.row ? '/' + state.row.id : ''), {
                method: state.row ? 'PATCH' : 'POST',
                body: { document: value(), revision: state.row?.revision }
            });
            state.dirty = false;
            editor(saved);
        }

        const saveButton = button('Guardar borrador', () => action(save), 'primary-button');
        saveButton.id = 'news-save';
        saveButton.disabled = !can(row ? 'news_edit' : 'news_create');

        // Retain modal preview button for compatibility
        const modalPreviewButton = button('Previsualizar', () => {
            try { preview(value()); } catch (error) { status.textContent = error.message; }
        });

        actions.append(saveButton, modalPreviewButton);

        // State transition buttons
        const transitions = [
            ['revision', 'Enviar a revisión', 'news_submit'],
            ['aprobado', 'Aprobar', 'news_approve'],
            ['publicado', isPublished ? 'Actualizar publicación' : 'Publicar versión', 'news_publish'],
            ['borrador', 'Volver a borrador', 'news_edit']
        ];

        for (const [next, label, permission] of transitions) {
            const b = button(label, () => action(async () => {
                const saved = await api(`/articles/${state.row.id}/state`, {
                    method: 'POST',
                    body: { state: next, revision: state.row.revision }
                });
                state.dirty = false;
                editor(saved);
            }));
            b.dataset.transition = next;
            b.dataset.permission = permission;
            actions.append(b);
        }

        function syncActions() {
            saveButton.disabled = !can(state.row ? 'news_edit' : 'news_create');
            const allowed = {
                borrador: ['revision', 'archivado', 'papelera'],
                revision: ['borrador', 'aprobado', 'archivado', 'papelera'],
                aprobado: ['borrador', 'publicado', 'archivado', 'papelera'],
                publicado: ['borrador', 'archivado', 'papelera'],
                archivado: ['borrador', 'papelera'],
                papelera: ['borrador']
            };
            actions.querySelectorAll('[data-transition]').forEach(b => {
                b.hidden = !can(b.dataset.permission);
                b.disabled = state.dirty || !state.row || !allowed[state.row.state]?.includes(b.dataset.transition);
            });
        }

        function toggleLivePreview(force) {
            state.previewActive = typeof force === 'boolean' ? force : !state.previewActive;
            workspace.classList.toggle('has-live-preview', state.previewActive);
            btnTogglePreview.textContent = state.previewActive ? 'Ocultar vista previa' : 'Activar vista previa';
            btnTogglePreview.classList.toggle('active', state.previewActive);
            if (state.previewActive) {
                updateLivePreview();
            }
        }

        function setPreviewDevice(device) {
            state.previewDevice = device;
            viewport.className = `news-preview-viewport device-${device}`;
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
            if (tab === 'preview') updateLivePreview();
        }

        let previewDebounce;
        function schedulePreviewUpdate() {
            if (!state.previewActive && state.activeTab !== 'preview') return;
            clearTimeout(previewDebounce);
            previewDebounce = setTimeout(updateLivePreview, 180);
        }

        function updateLivePreview() {
            try {
                let currentDoc;
                try {
                    currentDoc = value();
                } catch (_) {
                    // In-progress incomplete document fallback
                    currentDoc = {
                        version: 1,
                        title: fields.title?.value || 'Título de la noticia',
                        subtitle: fields.subtitle?.value || '',
                        slug: fields.slug?.value || '',
                        summary: fields.summary?.value || '',
                        category: fields.category?.value || 'Materia jurídica',
                        author_name: fields.author_name?.value || 'Redacción editorial',
                        introduction: fields.introduction?.value || '',
                        impact: fields.impact?.value || '',
                        cover: coverPath ? {
                            path: coverPath,
                            alt: fields.cover_alt?.value || '',
                            caption: fields.cover_caption?.value || '',
                            x: Number(fields.cover_x?.value || 50),
                            y: Number(fields.cover_y?.value || 50)
                        } : null,
                        content: parseBlocks(host),
                        sources: [...sources.querySelectorAll('.news-source')].map(entry => ({
                            label: entry.querySelector('[name="source-label"]')?.value || '',
                            url: entry.querySelector('[name="source-url"]')?.value || ''
                        }))
                    };
                }

                viewport.replaceChildren();

                const previewWrapper = el('div', '', 'lne-news');
                const article = el('article', '', 'lne-news-detail');

                const breadcrumbs = el('nav', '', 'lne-news-breadcrumbs');
                breadcrumbs.append(
                    el('span', 'Inicio / Noticias / '),
                    el('span', currentDoc.category || 'Materia jurídica')
                );

                const heading = el('div', '', 'lne-news-article-heading');
                const meta = el('div', '', 'lne-news-meta');
                meta.append(
                    el('span', currentDoc.category || 'Actualidad jurídica', 'lne-news-category'),
                    el('time', 'Edición en borrador')
                );
                heading.append(
                    meta,
                    el('h1', currentDoc.title || 'Título del artículo'),
                    el('p', currentDoc.subtitle || currentDoc.summary, 'lne-news-lead'),
                    el('p', `Por ${currentDoc.author_name || 'Redacción La Norma Express'} · La Norma Express`, 'lne-news-byline')
                );

                article.append(breadcrumbs, heading);
                if (currentDoc.cover?.path) {
                    article.append(C.figure(currentDoc.cover, true));
                }
                article.append(C.body(currentDoc));

                previewWrapper.append(article);
                viewport.append(previewWrapper);
            } catch (err) {
                console.error('Error actualizando previsualización:', err);
            }
        }

        syncActions();
        form.append(workspace, status, actions);
        form.onsubmit = e => { e.preventDefault(); action(save); };
        panel.replaceChildren(heading, mobileTabs, form);
    }

    window.LNEAdminNews = {
        mount() {
            if (!can('news_access')) return;
            if (!panel.childElementCount) inbox();
        },
        get dirty() { return state.dirty; }
    };

    document.addEventListener('lne-admin-session-ready', event => {
        if (!event.detail.authenticated) {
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