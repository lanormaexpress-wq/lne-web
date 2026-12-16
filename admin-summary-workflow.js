(function () {
    'use strict';
    const frame = document.getElementById('summary-editor-frame');
    let notice, publishButton;
    let current = null, destination = null, pendingId = null, boundId = null, timer, saving = null;
    let loading = false, dirty = false, canPublish = false, sequence = 0, bindingError = null;
    let saveAction = null, queuedSubmit = null, preparing = false, publishing = false, uncertain = false, reviewing = false;
    let changeVersion = 0, lastAttempt = null;
    const clone = value => JSON.parse(JSON.stringify(value));
    const model = () => frame.contentWindow?.LNEState;
    const setNotice = (text, detail = text) => {
        if (notice) { notice.textContent = text; notice.title = detail; }
    };
    function rememberDocument(id) {
        window.LNESummaryStorage.documentLink(model()?.state.documentoId, { summaryId: id });
        if (location.pathname !== '/admin/resumenes/editor') return;
        const url = new URL(location.href); url.searchParams.set('resumen', id);
        history.replaceState(null, '', url);
    }
    async function api(path = '', options = {}) {
        const controller = new AbortController(); let timeout;
        try {
            return await Promise.race([(async () => {
                const response = await fetch(path.startsWith('/api/') ? path : '/admin/resumenes/documents' + path, {
                    ...options, signal: controller.signal, headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin'
                });
                const raw = response.status === 204 ? '' : await response.text();
                let data; try { data = raw.trim() ? JSON.parse(raw) : null; } catch (_) { throw new Error('No se pudo leer la respuesta del servidor.'); }
                if (!response.ok) throw Object.assign(new Error(data?.error || 'No se pudo guardar el resumen.'), { status: response.status });
                return data;
            })(), new Promise((_, reject) => { timeout = setTimeout(() => {
                reject(new Error('La operación excedió 45 segundos. Tus cambios siguen en el editor. Antes de reintentar se comprobará el mismo documento.'));
                controller.abort();
            }, 45000); })]);
        } catch (error) {
            if (options.method && !['GET', 'HEAD'].includes(options.method)) uncertain = true;
            throw error;
        } finally { clearTimeout(timeout); }
    }
    const canonical = value => JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
        ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
    const matchesContent = (remote, payload) => payload && ['title','content_lne','area_id','course_id','template_id',
        ...(payload.preview_html === undefined ? [] : ['preview_html'])].every(key => canonical(remote[key]) === canonical(payload[key]));
    async function writeDocument(body, expected) {
        const id = current.id, version = current.updated_at;
        const status = body.action === 'submit' ? 'EN_REVISION' : body.action === 'publish' || body.action === 'update-publication' ? 'PUBLICADO' : current.status;
        try {
            const result = await api('/' + id, { method: 'PATCH', body: JSON.stringify(body) });
            const document = result?.document || (result?.id ? result : null);
            if (!document || document.id !== id || !document.updated_at ||
                (document.status && document.status !== status) || (body.action !== 'save' && !document.status) ||
                (body.action !== 'update-publication' && document.updated_at === version)) throw new Error('Respuesta de guardado sin versión confirmada.');
            uncertain = false; return { ...result, document };
        } catch (error) {
            uncertain = true;
            if (error.status >= 400 && error.status < 500 && error.status !== 409) throw error;
            // A success with no body, a lost response or a timeout is not a failed write.
            // Verify the same ID before permitting any retry or editorial transition.
            const result = await api('/' + id), remote = result?.document;
            if (!remote || remote.id !== id || remote.status !== status || !matchesContent(remote, expected) ||
                (body.action !== 'update-publication' && remote.updated_at === version)) throw error;
            if (body.action === 'update-publication') {
                const publication = await api('/api/formation/summaries/' + id);
                if (publication?.preview_html !== expected.preview_html) throw error;
            }
            uncertain = false; return result;
        }
    }
    async function createDocument(payload, id) {
        try {
            const result = await api('', { method: 'POST', body: JSON.stringify({ ...payload, id }) });
            if (!result?.document?.id || !result.document.updated_at) throw new Error('Primer guardado sin versión confirmada.');
            return result;
        } catch (error) {
            uncertain = true;
            if (error.status >= 400 && error.status < 500 && error.status !== 409) throw error;
            const result = await api('/resolve/' + encodeURIComponent(payload.content_lne.documentoId));
            if (!result?.document || !matchesContent(result.document, payload)) throw error;
            uncertain = false; return result;
        }
    }
    async function reconcile(payload) {
        if (!uncertain || !current) return false;
        const result = await api('/' + current.id), remote = result.document;
        if (remote.updated_at !== current.updated_at) {
            const matches = candidate => candidate && ['title', 'content_lne', 'area_id', 'course_id', 'template_id'].every(key => canonical(remote[key]) === canonical(candidate[key]));
            const latestSaved = matches(payload);
            if (!latestSaved && !matches(lastAttempt)) {
                throw new Error('El servidor tiene otra versión. No se sobrescribió nada: conserva la exportación y compara las versiones antes de continuar.');
            }
            current = remote; canPublish = result.canPublish; updateActions(); uncertain = false;
            return latestSaved;
        }
        uncertain = false; return false;
    }
    function updateActions() {
        if (publishButton) {
            publishButton.hidden = !current || !['EN_REVISION', 'PUBLICADO'].includes(current.status) || !canPublish;
            publishButton.textContent = current?.status === 'PUBLICADO' ? 'ACTUALIZAR PUBLICACIÓN' : 'PUBLICACIÓN FINAL';
            publishButton.style.display = publishButton.hidden ? 'none' : '';
            publishButton.disabled = preparing || publishing;
        }
        document.dispatchEvent(new CustomEvent('lne-summary-workflow-change'));
    }
    function clearBinding() {
        clearTimeout(timer); current = null; destination = null; pendingId = null; dirty = false; bindingError = null; uncertain = false; lastAttempt = null;
        boundId = model()?.state.documentoId; sequence++; updateActions(); setNotice('');
    }
    function hasContent() { return Boolean(model()?.state.bloques?.length); }
    function capture(withPreview = false) {
        if (!hasContent()) throw new Error('Añade contenido al resumen antes de guardarlo.');
        const state = clone(model().state);
        const title = String(state.metadata?.titulo || '').trim();
        if (!title) throw new Error('Escribe el título del resumen en el editor.');
        // Reuse the real read-only canvas renderer and its original CSS, never a second renderer.
        return { title, content_lne: state, area_id: destination?.areaId || null,
            course_id: destination?.courseId || null, template_id: destination?.templateId || null,
            ...(withPreview ? { preview_html: frame.contentWindow.LNERenderer.compileToDocument(state) } : {}) };
    }
    // Transport references only: the database keeps the exact original image bytes.
    // No image upload, recompression or stored-document migration is involved.
    function compactPayload(payload) {
        const wire = clone(payload), previous = new Map((current?.content_lne?.bloques || []).map(b => [b.id, b]));
        wire.compact_save = true; wire.reuse_images = [];
        wire.content_lne.bloques.forEach((block, index) => {
            const src = block.propiedades?.src;
            if (typeof src !== 'string' || src.length < 4096 || src !== previous.get(block.id)?.propiedades?.src) return;
            const token = '__LNE_REUSE_IMAGE_' + index + '__';
            block.propiedades.src = token; wire.reuse_images.push({ id: block.id, token });
            if (wire.preview_html) wire.preview_html = wire.preview_html.split(src).join(token);
        });
        return wire;
    }
    function save(action = 'save') {
        if (publishing) return action === 'save' ? Promise.resolve() : Promise.reject(new Error('Hay una publicación en curso. No se envió otra solicitud.'));
        if (action === 'submit' && preparing) return Promise.reject(new Error('Hay una operación en curso. No se envió otra solicitud.'));
        if (queuedSubmit) return queuedSubmit;
        if (action === 'submit') {
            reviewing = true; clearTimeout(timer); frame.inert = true;
            queuedSubmit = (async () => { if (saving) await saving; return performSave('submit'); })()
                .finally(() => { reviewing = false; frame.inert = false; queuedSubmit = null; if (dirty) schedule(); });
            return queuedSubmit;
        }
        if (saving) {
            if (action === saveAction || action === 'save') return saving;
            queuedSubmit = saving.then(() => performSave(action)).finally(() => { queuedSubmit = null; if (dirty) schedule(); });
            return queuedSubmit;
        }
        return performSave(action);
    }
    async function performSave(action = 'save') {
        clearTimeout(timer);
        if (bindingError) throw bindingError;
        if (loading) throw new Error('Espera a que termine de abrirse el resumen central.');
        if (action === 'submit' && current?.status === 'EN_REVISION' && !dirty && !uncertain) return;
        if (current?.status === 'PUBLICADO' && !canPublish) throw new Error('No tienes permiso para editar un publicado.');
        const epoch = sequence, version = changeVersion, payload = capture(action !== 'save');
        if (action === 'save' && current && !dirty && !uncertain && matchesContent(current, payload)) return Promise.resolve();
        const editorId = model().state.documentoId;
        saveAction = action; setNotice('Guardando…');
        const work = (async () => {
            const recovered = await reconcile(payload);
            if (recovered && action === 'submit' && current.status === 'EN_REVISION') { dirty = changeVersion !== version; setNotice('Guardado ✓', current.status); return; }
            let created = false;
            if (!current) {
                pendingId ||= crypto.randomUUID();
                // Persist before the first request: a reload/retry must reuse this identity.
                window.LNESummaryStorage.documentLink(editorId, { summaryId: pendingId, pending: true });
                lastAttempt = payload;
                const first = await createDocument(payload, pendingId);
                if (epoch !== sequence) return;
                current = first.document; canPublish = first.canPublish; boundId = editorId;
                rememberDocument(current.id);
                created = ['title', 'content_lne', 'area_id', 'course_id', 'template_id'].every(key => canonical(current[key]) === canonical(payload[key]));
                // POST is idempotent; a retry may have found a previously saved version.
            }
            if (epoch !== sequence) return;
            if (!created && (!recovered || (payload.preview_html !== undefined && payload.preview_html !== current.preview_html))) {
                lastAttempt = payload;
                const result = await writeDocument({ ...compactPayload(payload), action: 'save', updated_at: current.updated_at }, payload);
                if (epoch !== sequence) return;
                current = { ...current, ...payload, ...result.document }; canPublish = result.canPublish ?? canPublish;
            }
            if (action === 'submit' && current.status !== 'EN_REVISION') {
                if (changeVersion !== version) throw new Error('Llegaron cambios mientras se guardaba. Se conservaron; vuelve a enviar cuando termine el guardado pendiente.');
                const result = await writeDocument({ action: 'submit', transition_only: true, updated_at: current.updated_at }, payload);
                if (epoch !== sequence) return;
                current = { ...current, ...result.document }; canPublish = result.canPublish ?? canPublish;
            }
            dirty = changeVersion !== version;
            updateActions(); setNotice('Guardado ✓', action === 'submit' ? 'Resumen enviado a revisión.' : current.status);
        })();
        let succeeded = false;
        const completed = work.then(() => { succeeded = true; }, error => {
            if (sequence === epoch) { dirty = true; setNotice('Error al guardar', error.message); } throw error;
        }).finally(() => {
            // Every caller awaits this complete operation, including its cleanup.
            // An older completion must never clear a newer save's ownership.
            if (saving !== completed) return;
            saving = null; saveAction = null;
            if (succeeded && sequence === epoch) {
                setNotice(dirty ? 'Cambios pendientes…' : 'Guardado ✓', current?.status || '');
                if (dirty && current) schedule();
            }
        });
        saving = completed; return completed;
    }
    function schedule() {
        clearTimeout(timer);
        if (window.LNEAdminAccess && !window.LNEPermissionCatalog.allowed(window.LNEAdminAccess, 'summary_save')) return;
        if ((current?.status === 'PUBLICADO' && !canPublish) || !hasContent() || loading || bindingError || publishing || reviewing || queuedSubmit) return;
        timer = setTimeout(() => { if (dirty) save().catch(error => setNotice('Error al guardar', error.message)); }, 5000);
    }
    function attach() {
        const manager = model(); if (!manager || manager.__centralWorkflowAttached) return;
        const doc = frame.contentDocument, next = doc.getElementById('lne-summary-continue');
        if (!next) return;
        const summaries = doc.createElement('button'); summaries.id = 'lne-summary-list';
        summaries.type = 'button'; summaries.className = 'btn-top'; summaries.textContent = 'RESÚMENES';
        summaries.addEventListener('click', openList); next.before(summaries);
        publishButton = doc.createElement('button'); publishButton.id = 'lne-summary-publish';
        publishButton.type = 'button'; publishButton.className = 'btn-top btn-top-primary';
        publishButton.textContent = 'PUBLICACIÓN FINAL'; publishButton.hidden = true;
        publishButton.addEventListener('click', confirmPublication); next.after(publishButton);
        notice = doc.createElement('small'); notice.id = 'lne-summary-save-status'; notice.setAttribute('role', 'status');
        notice.style.cssText = 'font:inherit;font-size:.7rem;max-width:150px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
        doc.querySelector('.doc-meta-section').appendChild(notice);
        manager.__centralWorkflowAttached = true;
        clearBinding();
        const link = window.LNESummaryStorage.documentLink(manager.state.documentoId);
        const requested = new URLSearchParams(location.search).get('resumen') || link?.summaryId;
        if (requested) {
            // A selected document is loaded AFTER the editor is ready, never on a blank startup.
            loading = true;
            const restore = /^[a-f0-9-]{36}$/i.test(requested) ? openDocument(requested) : Promise.reject(new Error('Identidad central inválida. Abre el documento desde RESÚMENES.'));
            restore.catch(error => {
                if (error.status === 404 && link?.pending && link.summaryId === requested) {
                    pendingId = requested; dirty = hasContent();
                    setNotice('Guardado pendiente', 'Se reintentará con la misma identidad.');
                } else { bindingError = error; setNotice('No se pudo recuperar el resumen', error.message); }
            }).finally(() => { loading = false; if (dirty) schedule(); });
        }
        manager.subscribe((_state, type) => {
            if (loading) return;
            if (boundId !== manager.state.documentoId) {
                clearBinding();
                const url = new URL(location.href); url.searchParams.delete('resumen'); history.replaceState(null, '', url);
                dirty = hasContent(); schedule();
                return;
            }
            if (['select', 'select-block', 'select-blocks', 'preview', 'toggle-preview'].includes(type)) return;
            changeVersion++; dirty = true; schedule();
        });
        // Inline typing deliberately does not notify state subscribers (avoids rebuilding the canvas).
        // Observe native events AFTER the editor's own handlers; do not wrap or change its methods.
        const inlineChanged = () => {
            if (loading || (current?.status === 'PUBLICADO' && !canPublish)) return;
            changeVersion++; dirty = true; schedule();
        };
        doc.addEventListener('input', inlineChanged);
        doc.addEventListener('change', inlineChanged);
    }
    frame.addEventListener('load', attach); attach();
    const list = document.createElement('dialog'); list.className = 'summary-selection-dialog';
    list.innerHTML = `<header><h2>RESÚMENES</h2><button type="button" data-close aria-label="Cerrar">×</button></header>
      <nav><button data-filter="BORRADOR">BORRADORES</button> <button data-filter="EN_REVISION">EN REVISIÓN</button> <button data-filter="PUBLICADO">PUBLICADOS</button></nav>
      <nav data-authors aria-label="Autores en revisión" hidden></nav>
      <nav data-courses aria-label="Cursos con resúmenes publicados" hidden></nav>
      <label data-review-order hidden>Ordenar por
        <select><option value="recent">Última modificación (más reciente)</option>
        <option value="oldest">Última modificación (más antigua)</option>
        <option value="topic">Número de tema (menor a mayor)</option></select>
      </label>
      <p data-list-status role="status"></p><div data-documents></div><button data-more hidden>Ver más</button>`;
    document.body.appendChild(list);
    list.querySelector('[data-close]').onclick = () => list.close();
    const withdrawal = document.createElement('dialog'); withdrawal.className = 'summary-selection-dialog';
    withdrawal.innerHTML = '<h2>¿Eliminar esta publicación?</h2><p>Se retirará de la web y el documento volverá a BORRADOR. La cartilla y su imagen se conservarán.</p><p data-withdraw-status role="status"></p><button data-withdraw-cancel>Cancelar</button> <button data-withdraw-confirm>Eliminar</button>';
    document.body.appendChild(withdrawal);
    let withdrawalId = null;
    withdrawal.querySelector('[data-withdraw-cancel]').onclick = () => withdrawal.close();
    withdrawal.querySelector('[data-withdraw-confirm]').onclick = async event => {
        const id = withdrawalId; if (!id) return;
        event.target.disabled = true;
        try {
            await api('/' + id + '/publication', { method: 'DELETE' });
            if (current?.id === id) clearBinding();
            withdrawal.close(); await loadList('PUBLICADO');
            list.querySelector('[data-list-status]').textContent = 'Publicación retirada. El documento permanece como BORRADOR; cartilla e imagen conservadas.';
        } catch (error) { withdrawal.querySelector('[data-withdraw-status]').textContent = error.message; }
        finally { event.target.disabled = false; }
    };
    let listStatus = 'BORRADOR', nextOffset = null, listGeneration = 0, listAuthor = '';
    let selectedCourse = null, publishedList = null;
    const permanent = document.createElement('dialog'); permanent.className = 'summary-selection-dialog';
    permanent.innerHTML = '<h2>¿Eliminar definitivamente este resumen?</h2><p data-delete-detail></p><p data-delete-result role="status"></p><button data-delete-cancel>Cancelar</button> <button data-delete-confirm>ELIMINAR DEFINITIVAMENTE</button>';
    document.body.appendChild(permanent);
    let deleting = null;
    permanent.querySelector('[data-delete-cancel]').onclick = () => permanent.close();
    const cleanup = document.createElement('button'); cleanup.type = 'button'; cleanup.hidden = true;
    cleanup.textContent = 'REINTENTAR LIMPIEZA DE IMÁGENES'; list.appendChild(cleanup);
    cleanup.onclick = async () => {
        cleanup.disabled = true;
        try {
            const result = await api('/cleanup', { method: 'POST', body: '{}' });
            cleanup.hidden = !result.cleanupPending;
            list.querySelector('[data-list-status]').textContent = result.warning || 'Limpieza completada correctamente.';
        } catch (error) { list.querySelector('[data-list-status]').textContent = error.message; }
        finally { cleanup.disabled = false; }
    };
    permanent.addEventListener('cancel', event => { if (permanent.querySelector('[data-delete-confirm]').disabled) event.preventDefault(); });
    permanent.querySelector('[data-delete-confirm]').onclick = async event => {
        const row = deleting; if (!row) return;
        event.target.disabled = true; permanent.querySelector('[data-delete-cancel]').disabled = true;
        clearTimeout(timer); frame.inert = true;
        try {
            if (saving) await saving;
            const result = await api('/' + row.id, { method: 'DELETE', body: JSON.stringify({ confirm: true, updated_at: row.updated_at }) });
            const activeLink = window.LNESummaryStorage.documentLink(model()?.state.documentoId);
            if (current?.id === row.id || activeLink?.summaryId === row.id || new URLSearchParams(location.search).get('resumen') === row.id) {
                // Reuse the existing reset API. A deleted active document must not
                // be resurrected by a pending autosave, undo or the next F5.
                loading = true; sequence++; clearBinding(); model()?.resetDocument();
                const url = new URL(location.href); url.searchParams.delete('resumen'); history.replaceState(null, '', url);
                loading = false; dirty = false;
            }
            deleting = null; permanent.close(); await loadList(listStatus);
            cleanup.hidden = !result.cleanupPending;
            list.querySelector('[data-list-status]').textContent = result.warning || 'Resumen eliminado definitivamente. Recursos compartidos conservados.';
        } catch (error) {
            permanent.querySelector('[data-delete-result]').textContent = error.message;
            if (dirty) schedule();
        } finally { loading = false; frame.inert = false; event.target.disabled = false; permanent.querySelector('[data-delete-cancel]').disabled = false; }
    };
    const nameOf = (collection, id) => window.LNEFormacion?.[collection]?.find(item => item.id === id)?.name || id || 'Sin seleccionar';
    const titleKey = value => String(value || '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('es-PE');
    const reviewOrder = list.querySelector('[data-review-order]');
    const orderSelect = reviewOrder.querySelector('select');
    orderSelect.onchange = () => loadList('EN_REVISION');
    async function loadList(status, offset = 0, reusePublished = false) {
        const generation = ++listGeneration;
        listStatus = status;
        list.querySelectorAll('[data-filter]').forEach(button => {
            const selected = button.dataset.filter === status;
            button.setAttribute('aria-pressed', String(selected));
            button.style.cssText = selected ? 'background:#17324f;color:#fff;border:2px solid #17324f;font-weight:700;padding:7px 12px;border-radius:5px' : 'padding:7px 12px;border:2px solid #d8dee6;border-radius:5px;background:#fff;color:#17324f';
        });
        const folders = list.querySelector('[data-authors]');
        folders.hidden = status !== 'EN_REVISION';
        reviewOrder.hidden = status !== 'EN_REVISION';
        folders.style.display = status === 'EN_REVISION' ? 'flex' : 'none';
        const courseFolders = list.querySelector('[data-courses]');
        courseFolders.hidden = true;
        const more = list.querySelector('[data-more]');
        more.hidden = true;
        const message = list.querySelector('[data-list-status]'), rows = list.querySelector('[data-documents]');
        message.textContent = 'Consultando resúmenes…';
        if (!offset) rows.replaceChildren();
        try {
            let data;
            if (status === 'PUBLICADO') {
                if (!reusePublished || !publishedList) {
                    const first = await api('?status=PUBLICADO&offset=0');
                    if (generation !== listGeneration) return;
                    const grouped = new Map();
                    let page = first;
                    while (true) {
                        for (const item of page.documents) {
                            const id = item.course_id || '';
                            if (!grouped.has(id)) grouped.set(id, []);
                            grouped.get(id).push(item);
                        }
                        if (page.nextOffset === null) break;
                        page = await api(`?status=PUBLICADO&offset=${page.nextOffset}`);
                        if (generation !== listGeneration) return;
                    }
                    publishedList = { ...first, grouped };
                }
                const { grouped } = publishedList;
                if (selectedCourse !== null && !grouped.has(selectedCourse)) selectedCourse = null;
                const courseName = id => id ? nameOf('courses', id) : 'Sin curso asignado';
                courseFolders.hidden = false;
                if (!offset) {
                    courseFolders.replaceChildren();
                    if (selectedCourse === null) {
                        const ids = [...grouped.keys()].sort((a,b) => courseName(a).localeCompare(courseName(b),'es'));
                        for (const id of ids) {
                            const count = grouped.get(id).length;
                            const folder = document.createElement('button');
                            folder.type = 'button';
                            folder.textContent = `📁 ${courseName(id)} (${count})`;
                            folder.onclick = () => { selectedCourse = id; loadList('PUBLICADO',0,true); };
                            courseFolders.append(folder);
                        }
                    } else {
                        const back = document.createElement('button');
                        back.type = 'button';
                        back.textContent = '← Volver a cursos';
                        back.onclick = () => { selectedCourse = null; loadList('PUBLICADO',0,true); };
                        const title = document.createElement('h3');
                        title.textContent = courseName(selectedCourse);
                        courseFolders.append(back,title);
                    }
                    if (reusePublished) courseFolders.querySelector('button')?.focus();
                }
                const documents = grouped.get(selectedCourse) || [];
                data = { ...publishedList, documents:documents.slice(offset,offset+50),
                    nextOffset:offset+50 < documents.length ? offset+50 : null };
                if (selectedCourse === null) message.textContent = grouped.size ? '' : 'No hay resúmenes publicados.';
            } else {
                const query = new URLSearchParams({ status, offset });
                if (status === 'EN_REVISION') {
                    query.set('order', orderSelect.value);
                    if (listAuthor) query.set('author_id', listAuthor);
                }
                data = await api('?' + query);
            }
            if (generation !== listGeneration) return;
            canPublish = data.canPublish;
            if (status === 'EN_REVISION') {
                folders.replaceChildren();
                folders.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin:14px 0';
                for (const author of [{ id: '', name: 'Todos' }, ...(data.authors || [])]) {
                    const folder = document.createElement('button');
                    folder.type = 'button';
                    folder.textContent = '📁 ' + author.name;
                    folder.setAttribute('aria-pressed', String(listAuthor === author.id));
                    folder.style.cssText = 'padding:7px 12px;border-radius:6px;border:1px solid #c5cfdc;' + (listAuthor === author.id ? 'background:#17324f;color:white;font-weight:700' : 'background:#f3f6fa;color:#17324f');
                    folder.onclick = () => { listAuthor = author.id; loadList('EN_REVISION'); };
                    folders.appendChild(folder);
                }
            }
            nextOffset = data.nextOffset; more.hidden = nextOffset === null;
            cleanup.hidden = true;
            if (data.canDeleteDocument) api('/cleanup').then(result => {
                if (generation === listGeneration) cleanup.hidden = !result.cleanupPending;
            }).catch(() => {});
            for (const item of data.documents) {
                const article = document.createElement('article'); article.className = 'summary-workflow-row';
                const heading = document.createElement('strong'); heading.textContent = item.title;
                const detail = document.createElement('p');
                if (status === 'EN_REVISION') {
                    const card = item.summary_templates?.name;
                    const theme = item.topic_number != null ? `Tema ${item.topic_number}` : 'Tema sin número';
                    const author = data.authors?.find(entry => entry.id === item.author_id)?.name || item.author_label || 'Sin identificar';
                    detail.textContent = [nameOf('courses', item.course_id),
                        card && titleKey(card) !== titleKey(item.title) ? `${theme} · ${card}` : theme,
                        `Enviado por ${author}`].join(' · ');
                } else {
                    detail.textContent = `${nameOf('areas', item.area_id)} · ${nameOf('courses', item.course_id)} · ${item.summary_templates?.name || 'Sin cartilla'} · Autor: ${item.author_label}`;
                }
                const date = document.createElement('p');
                date.style.cssText = 'margin:8px 0;color:#46576b;font-weight:600';
                date.textContent = 'Última modificación · ' + new Date(item.updated_at).toLocaleString('es-PE');
                if (item.status === 'PUBLICADO') detail.textContent += ` · Publicado por: ${item.published_by_label || (item.published_by === item.author_id ? item.author_label : item.published_by)} · Publicación: ${new Date(item.published_at).toLocaleString('es-PE')}`;
                const open = document.createElement('button'); open.type = 'button'; open.textContent = item.status === 'PUBLICADO' && !data.canPublish ? 'VER PUBLICADO' : 'ABRIR / EDITAR';
                open.onclick = () => openDocument(item.id).then(() => list.close()).catch(error => { message.textContent = error.message; });
                article.append(heading, detail, date, open);
                if (data.canDeleteDocument) {
                    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'ELIMINAR DEFINITIVAMENTE';
                    remove.onclick = () => {
                        deleting = item;
                        permanent.querySelector('[data-delete-detail]').textContent = `${item.title}. Esta acción eliminará el documento y, si corresponde, su publicación, cartilla e imagen exclusivas. Los recursos compartidos se conservarán.${item.status === 'PUBLICADO' ? ' Desaparecerá de la web pública.' : ''} No se puede deshacer.`;
                        permanent.querySelector('[data-delete-result]').textContent = ''; permanent.showModal();
                    };
                    article.append(remove);
                }
                if (item.status === 'PUBLICADO' && data.canDeletePublication) {
                    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'ELIMINAR PUBLICACIÓN';
                    remove.onclick = () => { withdrawalId = item.id; withdrawal.querySelector('[data-withdraw-status]').textContent = ''; withdrawal.showModal(); };
                    article.append(remove);
                }
                if (canPublish && item.status === 'EN_REVISION') {
                    const publish = document.createElement('button'); publish.textContent = 'PUBLICACIÓN FINAL'; publish.type = 'button';
                    publish.onclick = () => openDocument(item.id).then(() => { list.close(); confirmPublication(); }).catch(error => { message.textContent = error.message; });
                    article.appendChild(publish);
                }
                rows.appendChild(article);
            }
            if (status !== 'PUBLICADO' || selectedCourse !== null) {
                message.textContent = data.documents.length ? '' : 'No hay resúmenes en este estado.';
            }
        } catch (error) { if (generation === listGeneration) message.textContent = error.message; }
    }
    list.querySelectorAll('[data-filter]').forEach(button => { button.onclick = () => { listAuthor = ''; selectedCourse = null; loadList(button.dataset.filter); }; });
    list.querySelector('[data-more]').onclick = () => loadList(listStatus, nextOffset, true);
    async function openList() {
        try {
            if (saving) await saving;
            if (dirty && hasContent() && (current?.status !== 'PUBLICADO' || canPublish)) await save();
            list.showModal(); loadList('BORRADOR');
        } catch (error) { setNotice('Error al guardar', error.message); }
    }
    async function openDocument(id) {
        if (saving) await saving;
        if (dirty && hasContent() && !confirm('Hay cambios sin guardar. ¿Deseas abrir otro resumen?')) return;
        clearTimeout(timer); loading = true; frame.inert = true; setNotice('Abriendo resumen…');
        try {
            const data = await api('/' + id), row = data.document;
            if (row.status !== 'PUBLICADO' && data.canEdit !== true) throw new Error('No tienes permiso para editar este resumen.');
            if (row.status === 'PUBLICADO' && data.canEdit !== true) {
                current = row; dirty = false; canPublish = data.canPublish; clearTimeout(timer);
                rememberDocument(row.id); updateActions(); setNotice('PUBLICADO · Solo lectura');
                return showPublished(row);
            }
            const manager = model(); if (!manager) throw new Error('Primero abre el editor de resúmenes.');
            manager.clearDocumentSession();
            manager.state = clone(row.content_lne);
            manager.state.selectedBlockId ??= null;
            manager.notify('load-central');
            boundId = manager.state.documentoId;
            frame.contentDocument.getElementById('doc-title-input').value = manager.state.metadata.titulo;
            current = row; pendingId = row.id; canPublish = data.canPublish; bindingError = null;
            rememberDocument(row.id);
            destination = row.template_id ? { areaId: row.area_id, courseId: row.course_id, templateId: row.template_id, templateName: row.summary_templates?.name } : null;
            dirty = false; sequence++; updateActions(); setNotice('Guardado ✓', 'Recuperado · ' + row.status);
        } finally { loading = false; frame.inert = false; }
    }
    const confirmation = document.createElement('dialog'); confirmation.className = 'summary-selection-dialog';
    confirmation.innerHTML = '<h2>PUBLICAR RESUMEN</h2><pre data-destination></pre><p data-result role="status"></p><button data-cancel>Cancelar</button> <button data-confirm>PUBLICAR</button>';
    document.body.appendChild(confirmation);
    confirmation.querySelector('[data-cancel]').onclick = () => confirmation.close();
    async function confirmPublication() {
        if (preparing || publishing || queuedSubmit || saveAction === 'submit') return;
        preparing = true; updateActions();
        try {
            if (saving) await saving;
            if (uncertain && current) await reconcile(capture());
            if (!current || !['EN_REVISION', 'PUBLICADO'].includes(current.status) || !canPublish) throw new Error('Publicación final no disponible.');
            const updating = current.status === 'PUBLICADO';
            confirmation.querySelector('h2').textContent = updating ? 'ACTUALIZAR PUBLICACIÓN' : 'PUBLICAR RESUMEN';
            confirmation.querySelector('[data-confirm]').textContent = updating ? 'ACTUALIZAR PUBLICACIÓN' : 'PUBLICAR';
            confirmation.querySelector('[data-destination]').textContent = `Título: ${current.title}\nÁrea: ${nameOf('areas', current.area_id)}\nCurso: ${nameOf('courses', current.course_id)}\nCartilla: ${destination?.templateName || current.template_id}\nAutor: ${current.author_label}`;
            confirmation.querySelector('[data-result]').textContent = ''; confirmation.showModal();
        } catch (error) { setNotice(error.message); }
        finally { preparing = false; updateActions(); }
    }
    confirmation.querySelector('[data-confirm]').onclick = async event => {
        if (publishing || queuedSubmit || saveAction === 'submit') return;
        publishing = true; clearTimeout(timer); updateActions();
        event.target.disabled = true;
        frame.inert = true;
        try {
            if (saving) await saving;
            if (uncertain && current) await reconcile(capture());
            // Generate the unchanged public renderer output only at the explicit final step.
            await performSave('sync');
            if (dirty) throw new Error('Llegaron cambios mientras se guardaba. Se conservaron; revisa el resumen antes de publicar.');
            const updating = current.status === 'PUBLICADO';
            const result = await writeDocument({ action: updating ? 'update-publication' : 'publish', updated_at: current.updated_at },
                { title: current.title, content_lne: current.content_lne, preview_html: current.preview_html, area_id: current.area_id, course_id: current.course_id, template_id: current.template_id });
            current = { ...current, ...result.document }; clearTimeout(timer); dirty = false; updateActions();
            confirmation.close(); setNotice(updating ? 'Publicación actualizada ✓' : 'Publicado ✓', 'El contenido público se guardó correctamente.');
            showPublished(current);
        } catch (error) { confirmation.querySelector('[data-result]').textContent = error.message; }
        finally { publishing = false; event.target.disabled = false; frame.inert = false; updateActions(); if (dirty) schedule(); }
    };
    function showPublished(row) {
        const dialog = document.createElement('dialog'); dialog.className = 'summary-selection-dialog';
        dialog.addEventListener('close', () => dialog.remove(), { once: true });
        const close = document.createElement('button'); close.textContent = 'Cerrar'; close.onclick = () => { dialog.close(); dialog.remove(); };
        const iframe = document.createElement('iframe'); iframe.title = row.title; iframe.setAttribute('sandbox', '');
        iframe.style.cssText = 'width:100%;height:70vh;border:0'; iframe.srcdoc = safePreview(row.preview_html);
        dialog.append(close, iframe); document.body.appendChild(dialog); dialog.showModal();
    }
    function safePreview(html) {
        return `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data:; style-src 'self' 'unsafe-inline' https:; font-src https: data:;">` + html;
    }
    document.addEventListener('lne-admin-session-ready', event => { if (!event.detail.authenticated) { clearBinding(); list.close(); confirmation.close(); withdrawal.close(); permanent.close(); withdrawalId = null; deleting = null; } });
    window.addEventListener('beforeunload', event => { if (saving || (dirty && hasContent() && (current?.status !== 'PUBLICADO' || canPublish))) { event.preventDefault(); event.returnValue = ''; } });
    window.LNESummaryWorkflow = Object.freeze({ save, hasContent, getDestination: () => destination,
        selectDestination(value) {
            if (publishing) throw new Error('Hay una publicación en curso. Espera su resultado.');
            if (['areaId', 'courseId', 'templateId', 'templateName'].every(key => destination?.[key] === value?.[key])) return;
            destination = value; changeVersion++; dirty = true; schedule();
        }, getDocument: () => current });
})();
