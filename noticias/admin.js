(function () {
    'use strict';
    const C = window.LNENewsContent, el = C.node, panel = document.getElementById('news-section');
    const state = { row:null, dirty:false, busy:false, page:0, search:'', filter:'', listRevision:0 };
    const can = key => window.LNEPermissionCatalog.allowed(window.LNEAdminAccess, key);
    const formatDate = value => value ? new Intl.DateTimeFormat('es-PE', { dateStyle:'medium', timeStyle:'short', timeZone:'America/Lima' }).format(new Date(value)) : 'Sin publicar';
    function button(label, action, className = 'secondary-button') { const b = el('button', label, className); b.type = 'button'; b.onclick = action; return b; }
    function message(text, error = false, target = panel) { const p = el('p', text, 'news-message' + (error ? ' error' : '')); p.setAttribute('role', error ? 'alert' : 'status'); target.append(p); return p; }
    async function api(path, options = {}) {
        const session = await window.LNEAdminSession.client.auth.getSession();
        if (session.error || !session.data.session) throw Error('La sesión caducó. Vuelve a ingresar.');
        const response = await fetch('/api/news/admin' + path, { signal:AbortSignal.timeout(15000), ...options, credentials:'same-origin', headers:{ Authorization:`Bearer ${session.data.session.access_token}`, ...(options.raw ? {} : { 'Content-Type':'application/json' }), ...options.headers }, ...(options.body && !options.raw ? { body:JSON.stringify(options.body) } : {}) });
        const result = await response.json();
        if (!response.ok) throw Error(result.error || 'No se pudo completar la operación.');
        return result;
    }
    function leave() { return !state.dirty || confirm('Hay cambios sin guardar. ¿Quieres descartarlos?'); }
    function blank() { return { version:1, title:'', slug:'', subtitle:'', summary:'', category:'', introduction:'', impact:'', author_name:'', content:[{ type:'paragraph', runs:[{ text:'' }] }], cover:null, sources:[] }; }
    function badge(row) { const b = el('span', C.labels[row.state], 'news-badge'); b.dataset.state = row.state; return b; }
    async function inbox() {
        const revision = ++state.listRevision; state.row = null; state.dirty = false;
        panel.replaceChildren();
        const heading = el('div', '', 'news-heading'), title = el('div'); title.append(el('span', 'MESA DE REDACCIÓN', 'eyebrow'), el('h1', 'Noticias'), el('p', 'Redacta, revisa y publica desde un mismo espacio.'));
        heading.append(title); if (can('news_create')) heading.append(button('Crear noticia', () => editor(null), 'primary-button'));
        const filters = el('div', '', 'news-filters'), search = el('input'), select = el('select'); search.type = 'search'; search.placeholder = 'Buscar por título'; search.setAttribute('aria-label', 'Buscar noticias'); search.value = state.search;
        for (const value of ['', ...C.states]) { const option = el('option', value ? C.labels[value] : 'Todos los estados'); option.value = value; select.append(option); } select.value = state.filter; select.setAttribute('aria-label', 'Estado editorial');
        let debounce; search.oninput = () => { clearTimeout(debounce); debounce = setTimeout(() => { state.search = search.value; state.page = 0; inbox(); }, 350); };
        select.onchange = () => { state.filter = select.value; state.page = 0; inbox(); };
        filters.append(search, select, button('Actualizar', inbox)); panel.append(heading, filters);
        const status = message('Consultando noticias…');
        try {
            const result = await api(`/articles?page=${state.page}&q=${encodeURIComponent(state.search)}&state=${state.filter}`);
            if (revision !== state.listRevision || state.row) return; status.remove();
            const list = el('div', '', 'news-inbox');
            if (!result.articles.length) message('No hay noticias para esta búsqueda. Puedes crear una como borrador.', false, list);
            for (const row of result.articles) {
                const item = el('article', '', 'news-inbox-row'), doc = row.document;
                const thumb = el('div'); if (doc.cover) { const img = el('img'); img.src = C.media(doc.cover.path); img.alt = doc.cover.alt; thumb.append(img); }
                const detail = el('div'); detail.append(el('h2', doc.title), el('small', `${doc.category || 'Sin categoría'} · ${doc.author_name || 'Sin responsable'}`));
                const dates = el('div'); dates.append(badge(row), el('small', `Creación: ${formatDate(row.created_at)}`), el('small', `Publicación: ${formatDate(row.published_at)}`));
                const actions = el('div', '', 'news-row-actions'); actions.append(button('Abrir', () => open(row.id)), button('Previsualizar', () => preview(row.document)));
                item.append(thumb, detail, dates, actions); list.append(item);
            }
            const nav = el('nav', '', 'news-pagination'); nav.setAttribute('aria-label', 'Páginas de noticias administrativas');
            const prev = button('← Anterior', () => { state.page--; inbox(); }), next = button('Siguiente →', () => { state.page++; inbox(); }); prev.disabled = !state.page; next.disabled = (state.page + 1) * 20 >= result.total;
            nav.append(prev, el('span', `${result.total} noticias · Página ${state.page + 1}`), next); panel.append(list, nav);
        } catch (error) { status.textContent = error.message; status.classList.add('error'); }
    }
    async function open(id) {
        if (!leave()) return;
        try { const row = await api('/articles/' + id); editor(row); } catch (error) { message(error.message, true); }
    }
    function field(label, name, value = '', type = 'input', maxLength = 500) {
        const wrap = el('label', label, 'news-field'), input = el(type); input.name = name; input.value = value; input.maxLength = maxLength;
        if (type === 'input') input.type = 'text'; input.oninput = () => markDirty(); wrap.append(input); return { wrap, input };
    }
    function markDirty() { state.dirty = true; const status = panel.querySelector('.news-editor-status'); if (status) status.textContent = 'Hay cambios sin guardar. Guardarlos creará un borrador; la versión pública anterior se conserva.'; panel.querySelectorAll('[data-transition]').forEach(b => b.disabled = true); }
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
        // Browsers may nest lists inside paragraphs or inline formatting wrappers.
        // Split block boundaries recursively instead of flattening them into text.
        const blockSelector = 'p,div,h1,h2,h3,h4,h5,h6,ul,ol,figure.news-doc-image';
        function collect(parent, inherited = {}) {
            let pending = [];
            const flush = () => { if (pending.some(run => run.text)) blocks.push({ type:'paragraph', runs:pending }); pending = []; };
            for (const n of parent.childNodes) {
                if (n.nodeType === 3) { pending.push({ text:n.textContent, ...inherited }); continue; }
                if (n.nodeType !== 1 || ['SCRIPT','STYLE','IFRAME','OBJECT','SVG','MATH'].includes(n.tagName)) continue;
                if (n.matches('figure.news-doc-image')) {
                    flush(); if (C.assetPath(n.dataset.path) && ['image-alt','image-caption','image-x','image-y'].every(name => n.querySelector(`[name="${name}"]`))) blocks.push({ type:'image', image:readImage(n) }); continue;
                }
                if (['UL','OL'].includes(n.tagName)) { flush(); blocks.push({ type:'list', ordered:n.tagName === 'OL', items:[...n.children].filter(child => child.tagName === 'LI').map(child => inlineRuns(child,inherited)) }); continue; }
                if (['H1','H2','H3','H4','H5','H6'].includes(n.tagName) && !n.querySelector('ul,ol')) { flush(); blocks.push({ type:'heading', runs:inlineRuns(n,inherited) }); continue; }
                if (n.querySelector(blockSelector)) {
                    flush(); const marks = {...inherited}; if (['B','STRONG'].includes(n.tagName)) marks.bold = true; if (['EM','I'].includes(n.tagName)) marks.italic = true; if (n.tagName === 'A' && C.safeLink(n.getAttribute('href'))) marks.href = C.safeLink(n.getAttribute('href')); collect(n,marks); continue;
                }
                if (['P','DIV','BLOCKQUOTE','PRE'].includes(n.tagName)) { flush(); blocks.push({ type:'paragraph', runs:inlineRuns(n,inherited) }); }
                else pending.push(...inlineRuns({childNodes:[n]},inherited));
            }
            flush();
        }
        collect(host); return blocks;
    }
    function readImage(figure) { return { path:figure.dataset.path, alt:figure.querySelector('[name="image-alt"]').value, caption:figure.querySelector('[name="image-caption"]').value, x:Number(figure.querySelector('[name="image-x"]').value), y:Number(figure.querySelector('[name="image-y"]').value) }; }
    function imageBlock(info) {
        const figure = el('figure', '', 'news-doc-image'); figure.contentEditable = 'false'; figure.dataset.path = info.path;
        const img = el('img'); img.src = C.media(info.path); img.alt = info.alt || ''; figure.append(img);
        const controls = el('div', '', 'news-image-controls');
        for (const [label,name,value,type] of [['Texto alternativo','image-alt',info.alt || '','text'],['Pie de foto','image-caption',info.caption || '','text'],['Encuadre horizontal','image-x',info.x ?? 50,'range'],['Encuadre vertical','image-y',info.y ?? 50,'range']]) {
            const f = field(label,name,value); f.input.type = type; if (type === 'range') { f.input.min = 0; f.input.max = 100; }
            f.input.oninput = () => { const current = readImage(figure); img.style.objectPosition = `${current.x}% ${current.y}%`; img.alt = current.alt; markDirty(); }; controls.append(f.wrap);
        }
        controls.append(button('Subir', () => { if (figure.previousElementSibling) { figure.parentNode.insertBefore(figure, figure.previousElementSibling); markDirty(); } }), button('Bajar', () => { if (figure.nextElementSibling) { figure.parentNode.insertBefore(figure.nextElementSibling, figure); markDirty(); } }), button('Quitar imagen', () => { figure.remove(); markDirty(); }));
        figure.append(controls); img.style.objectPosition = `${info.x ?? 50}% ${info.y ?? 50}%`; return figure;
    }
    function renderBlocks(host, blocks) {
        host.replaceChildren();
        for (const block of blocks) {
            if (block.type === 'image') { host.append(imageBlock(block.image)); continue; }
            const node = el(block.type === 'heading' ? 'h2' : block.type === 'list' ? block.ordered ? 'ol' : 'ul' : 'p');
            if (block.type === 'list') for (const runs of block.items) { const li = el('li'); renderRuns(li, runs); node.append(li); }
            else renderRuns(node, block.runs);
            host.append(node);
        }
        if (!host.children.length) host.append(el('p'));
    }
    async function uploadFile(file) {
        if (!file || !['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) throw Error('Selecciona PNG, JPEG o WebP de hasta 5 MB.');
        const bitmap = await createImageBitmap(file);
        try { if (bitmap.width * bitmap.height > 40000000) throw Error('La imagen supera los 40 megapíxeles.'); }
        finally { bitmap.close(); }
        return api('/images', { method:'POST', body:file, raw:true, headers:{ 'Content-Type':file.type } });
    }
    function preview(doc) {
        let validated; try { validated = C.validate(doc); } catch (error) { alert(error.message); return; }
        try {
            sessionStorage.setItem('lne_news_preview', JSON.stringify(validated));
            localStorage.setItem('lne_news_preview', JSON.stringify(validated));
        } catch (_) {}
        try { window.open('/noticias/preview', '_blank'); } catch (_) {}
        const dialog = el('dialog', '', 'news-preview-dialog'), bar = el('div', '', 'news-preview-controls');
        bar.append(el('strong', 'Vista previa — Sin publicar', 'news-preview-badge'), button('Cerrar', () => dialog.close()));
        const page = el('div', '', 'lne-news'), article = el('article', '', 'lne-news-detail'), heading = el('div', '', 'lne-news-article-heading');
        heading.append(el('p', validated.category, 'lne-news-eyebrow'), el('h1', validated.title), el('p', validated.subtitle || validated.summary, 'lne-news-lead'), el('p', `Por ${validated.author_name || 'Redacción editorial'} · La Norma Express`, 'lne-news-byline'));
        article.append(heading, C.figure(validated.cover, true), C.body(validated)); page.append(article); dialog.append(bar,page); document.body.append(dialog); dialog.onclose = () => dialog.remove(); dialog.showModal();
    }
    function editor(row) {
        ++state.listRevision; state.row = row; state.dirty = false;
        const doc = structuredClone(row?.document || blank()), fields = {}, heading = el('div', '', 'news-heading'), title = el('div');
        title.append(el('span', 'NOTICIAS / EDICIÓN', 'eyebrow'), el('h1', row ? 'Editar noticia' : 'Nueva noticia'), el('p', row?.published_at ? 'La última versión publicada seguirá visible mientras editas este borrador.' : 'El contenido solo será público después de su aprobación y publicación.'));
        heading.append(title, button('← Bandeja', () => { if (leave()) inbox(); }));
        const form = el('form'), grid = el('div', '', 'news-editor-layout'), main = el('div', '', 'news-editor-main'), side = el('aside', '', 'news-editor-side');
        function add(target, label, name, value, type = 'input', max = 500) { const f = field(label,name,value,type,max); fields[name] = f.input; target.append(f.wrap); return f.input; }
        add(main, 'Título', 'title', doc.title, 'input', 240).className = 'news-title-input';
        add(main, 'Subtítulo', 'subtitle', doc.subtitle, 'textarea');
        add(main, 'Introducción', 'introduction', doc.introduction, 'textarea', 4000);
        const toolbar = el('div', '', 'news-editor-toolbar'); toolbar.setAttribute('role','toolbar'); toolbar.setAttribute('aria-label','Formato del artículo');
        const host = el('div', '', 'news-document'); host.id = 'news-document'; host.contentEditable = can('news_edit') || !row && can('news_create') ? 'true' : 'false'; host.setAttribute('role','textbox'); host.setAttribute('aria-label','Contenido de la noticia'); host.setAttribute('aria-multiline','true'); host.oninput = markDirty;
        let selection = null;
        host.addEventListener('keyup', remember); host.addEventListener('mouseup', remember);
        function remember() { const current = getSelection(); if (current.rangeCount && host.contains(current.anchorNode)) selection = current.getRangeAt(0).cloneRange(); }
        function restore() { host.focus(); if (selection && host.contains(selection.commonAncestorContainer)) { const current = getSelection(); current.removeAllRanges(); current.addRange(selection); } }
        for (const [label,command,value] of [['Negrita','bold'],['Cursiva','italic'],['Subtítulo','formatBlock','h2'],['Párrafo','formatBlock','p'],['Viñetas','insertUnorderedList'],['Numeración','insertOrderedList'],['Deshacer','undo'],['Rehacer','redo'],['Quitar formato','removeFormat']]) {
            const b = button(label, () => { restore(); document.execCommand(command,false,value || null); remember(); markDirty(); }); b.onmousedown = e => e.preventDefault(); toolbar.append(b);
        }
        toolbar.append(button('Insertar enlace', () => {
            remember(); const dialog = el('dialog', '', 'news-link-dialog'), f = field('Dirección HTTPS o ruta interna','link-url');
            dialog.append(el('h2','Insertar enlace'), f.wrap, button('Cancelar', () => dialog.close()), button('Aplicar enlace', () => {
                const url = C.safeLink(f.input.value); if (!url) { f.input.setCustomValidity('Usa HTTPS o una ruta interna.'); f.input.reportValidity(); return; }
                dialog.close(); restore(); document.execCommand('createLink',false,url); remember(); markDirty();
            },'primary-button')); document.body.append(dialog); dialog.onclose = () => dialog.remove(); dialog.showModal();
        }));
        const inlineFile = el('input'); inlineFile.id='news-inline-file'; inlineFile.type='file'; inlineFile.accept='image/png,image/jpeg,image/webp'; inlineFile.hidden=true;
        toolbar.append(button('Imagen en texto', () => inlineFile.click()));
        inlineFile.onchange = async () => { try { const uploaded = await uploadFile(inlineFile.files[0]); host.append(imageBlock({ path:uploaded.path, alt:'', caption:'', x:50,y:50 }),el('p')); markDirty(); } catch (error) { status.textContent = error.message; } inlineFile.value=''; };
        host.onpaste = event => { event.preventDefault(); const html = event.clipboardData.getData('text/html'), plain = event.clipboardData.getData('text/plain'); const temp = html ? new DOMParser().parseFromString(html,'text/html').body : document.createElement('div'); if (!html) temp.textContent = plain; const clean = el('div'); renderBlocks(clean,parseBlocks(temp)); restore(); document.execCommand('insertHTML',false,clean.innerHTML); remember(); markDirty(); };
        renderBlocks(host,doc.content); main.append(toolbar,host,inlineFile,el('p','Selecciona texto para aplicar formato. Las imágenes del artículo pueden moverse arriba o abajo y ajustar su encuadre.','news-editor-help'));
        add(main,'¿Qué significa esto para ti?','impact',doc.impact,'textarea',4000);
        const sources = el('div'); sources.append(el('h2','Fuentes de información'));
        function addSource(source = { label:'', url:'' }) {
            const entry = el('div','','news-source'), label = field('Nombre de la fuente','source-label',source.label,'input',250), url = field('Enlace de la fuente','source-url',source.url,'input',2048);
            entry.append(label.wrap,url.wrap,button('Quitar fuente', () => { entry.remove(); markDirty(); })); sources.append(entry);
        }
        doc.sources.forEach(addSource); main.append(sources,button('Añadir fuente', () => { addSource(); markDirty(); }));
        add(side,'Slug / URL permanente','slug',doc.slug,'input',140).readOnly = Boolean(row?.published_at);
        fields.title.addEventListener('input', () => { if (!row && !fields.slug.dataset.custom) fields.slug.value = C.slugify(fields.title.value); });
        fields.slug.oninput = () => { fields.slug.dataset.custom='1'; markDirty(); };
        add(side,'Categoría','category',doc.category,'input',100);
        add(side,'Resumen para el listado','summary',doc.summary,'textarea',700);
        add(side,'Autor o responsable visible','author_name',doc.author_name,'input',160);
        const coverBox = el('div','','news-cover-preview'), coverFile = el('input'); coverFile.type='file'; coverFile.accept='image/png,image/jpeg,image/webp'; coverFile.id='news-cover-file';
        const fileLabel = el('label','Imagen de portada','news-field'); fileLabel.append(coverFile); side.append(fileLabel,coverBox);
        add(side,'Texto alternativo de portada','cover_alt',doc.cover?.alt || '', 'input',300);
        add(side,'Pie de foto','cover_caption',doc.cover?.caption || '');
        for (const axis of ['x','y']) { const input = add(side,axis === 'x' ? 'Encuadre horizontal' : 'Encuadre vertical','cover_'+axis,doc.cover?.[axis] ?? 50); input.type='range'; input.min=0;input.max=100; input.oninput = () => { updateCover(); markDirty(); }; }
        let coverPath = doc.cover?.path || null;
        function updateCover() { coverBox.replaceChildren(); if (!coverPath) return; const img = el('img'); img.src=C.media(coverPath); img.alt=fields.cover_alt.value; img.style.objectPosition=`${fields.cover_x.value}% ${fields.cover_y.value}%`; coverBox.append(img); }
        coverFile.onchange = async () => { try { status.textContent='Subiendo imagen al Storage local…'; const uploaded=await uploadFile(coverFile.files[0]); coverPath=uploaded.path; updateCover(); markDirty(); } catch(error) {status.textContent=error.message;} coverFile.value=''; }; updateCover();
        const status=el('p',row ? `Estado: ${C.labels[row.state]} · Revisión ${row.revision}` : 'Nueva noticia · Sin guardar','news-editor-status'); status.setAttribute('role','status');
        const actions=el('div','','news-action-bar');
        function value() { return C.validate({version:1,title:fields.title.value,subtitle:fields.subtitle.value,slug:fields.slug.value,summary:fields.summary.value,category:fields.category.value,author_name:fields.author_name.value,introduction:fields.introduction.value,impact:fields.impact.value,cover:coverPath?{path:coverPath,alt:fields.cover_alt.value,caption:fields.cover_caption.value,x:Number(fields.cover_x.value),y:Number(fields.cover_y.value)}:null,content:parseBlocks(host),sources:[...sources.querySelectorAll('.news-source')].map(entry=>({label:entry.querySelector('[name="source-label"]').value,url:entry.querySelector('[name="source-url"]').value}))}); }
        async function action(task) { if(state.busy)return;state.busy=true;actions.querySelectorAll('button').forEach(b=>b.disabled=true);try{await task();}catch(error){status.textContent=error.message;status.setAttribute('role','alert');}finally{state.busy=false;if(panel.contains(actions))syncActions();} }
        async function save() { const saved=await api('/articles'+(state.row?'/'+state.row.id:''),{method:state.row?'PATCH':'POST',body:{document:value(),revision:state.row?.revision}});state.dirty=false;editor(saved); }
        const saveButton=button('Guardar borrador',()=>action(save),'primary-button'); saveButton.id='news-save';
        saveButton.disabled=!can(row?'news_edit':'news_create');actions.append(saveButton,button('Previsualizar',()=>{try{preview(value());}catch(error){status.textContent=error.message;}}));
        for(const [next,label,permission] of [['revision','Enviar a revisión','news_submit'],['aprobado','Aprobar','news_approve'],['publicado','Publicar versión','news_publish'],['borrador','Volver a borrador','news_edit']]) {
            const b=button(label,()=>action(async()=>{const saved=await api(`/articles/${state.row.id}/state`,{method:'POST',body:{state:next,revision:state.row.revision}});state.dirty=false;editor(saved);}));b.dataset.transition=next;b.dataset.permission=permission;actions.append(b);
        }
        function syncActions(){saveButton.disabled=!can(state.row?'news_edit':'news_create');const allowed={borrador:['revision'],revision:['borrador','aprobado'],aprobado:['borrador','publicado'],publicado:['borrador']};actions.querySelectorAll('[data-transition]').forEach(b=>{b.hidden=!can(b.dataset.permission);b.disabled=state.dirty||!state.row||!allowed[state.row.state]?.includes(b.dataset.transition);});}
        syncActions();grid.append(main,side);form.append(grid,status,actions);form.onsubmit=e=>{e.preventDefault();action(save);};panel.replaceChildren(heading,form);
    }
    window.LNEAdminNews = { mount(){ if (!can('news_access')) return; if (!panel.childElementCount) inbox(); }, get dirty(){ return state.dirty; } };
    document.addEventListener('lne-admin-session-ready',event=>{if(!event.detail.authenticated){panel.replaceChildren();state.row=null;state.dirty=false;}});
    document.addEventListener('DOMContentLoaded',async()=>{
        if(!window.LNENewsLocalAuth)return;
        // Configuration status uses no credentials and does not create a test session.
        try{const response=await fetch('/api/news/health');const data=await response.json();if(!response.ok){const copy=document.querySelector('.login-copy');if(copy)copy.textContent='Entorno de Noticias: '+data.error;}}catch(_){}
    });
})();
