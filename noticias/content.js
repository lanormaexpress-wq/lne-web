(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.LNENewsContent = api;
})(globalThis, function () {
    'use strict';
    const categories = Object.freeze([
        'Penal', 'Laboral', 'Constitucional y derechos humanos', 'Civil y familia',
        'Empresarial y consumidor', 'Administrativo y gestión pública', 'Tecnología y protección de datos'
    ]);
    const states = ['borrador', 'revision', 'aprobado', 'publicado', 'despublicado', 'archivado', 'papelera'];
    const labels = { borrador:'Borrador', revision:'En revisión', aprobado:'En revisión', publicado:'Publicado', despublicado:'Despublicada', archivado:'Archivado (privado)', papelera:'Papelera' };
    const calloutLabels = { editorial:'Recuadro editorial', dictamen:'Dictamen crítico de La Norma Express', ideas:'Ideas principales', warning:'Advertencia jurídica', reference:'Referencia normativa', definition:'Concepto clave', example:'Ejemplo práctico', question:'Pregunta y respuesta' };
    const iconLabels = { book:'Libro', document:'Documento', scale:'Balanza', info:'Información', checklist:'Cuaderno con lista', gavel:'Martillo judicial' };
    const accentLabels = { wine:'Vino', gold:'Dorado', navy:'Azul marino', blue:'Azul institucional' };
    const keyAccents = ['wine','gold','navy'];
    const calloutAccents = ['navy','blue'];
    const textColors = Object.freeze({ navy:'#14243a', wine:'#7b263a', gold:'#81571f' });
    const highlights = Object.freeze({ gold:'#f8e5b8', rose:'#f6dce5', blue:'#dceaf6' });
    const coverSummaryLimit = 240;
    function paletteKey(palette, value) {
        if (Object.hasOwn(palette, value)) return value;
        const rgb = /^rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\s*\)$/.exec(value || '');
        const hex = rgb ? '#' + rgb.slice(1).map(part => Number(part).toString(16).padStart(2,'0')).join('') : value?.toLowerCase();
        return Object.keys(palette).find(key => palette[key] === hex);
    }
    function option(value, choices) {
        return typeof value === 'string' && choices.includes(value) ? value : '';
    }
    function titleSize(value) {
        return Number.isInteger(value) && value >= -2 && value <= 2 ? value : 0;
    }
    const transitions = {
        borrador:['revision','publicado','archivado','papelera'],
        revision:['borrador','publicado','archivado','papelera'],
        aprobado:['borrador','publicado','archivado','papelera'],
        publicado:['despublicado','archivado','papelera'],
        despublicado:['publicado','archivado','papelera'],
        archivado:['borrador','papelera'],
        papelera:['borrador']
    };
    const slugify = text => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 140);
    function suggestSlug(title) {
        const words = slugify(title.split(/[:!?—]/u)[0]).split('-').filter(Boolean);
        const fillers = new Set(['el','la','los','las','un','una','de','del','al','a','en','y','que','para','por','con','se','su','sus']);
        const useful = words.filter(word => !fillers.has(word));
        const slug = (useful.length ? useful : words).slice(0,6).join('-');
        return slug.length > 60 ? slug.slice(0,60).replace(/-[^-]*$/, '') || slug.slice(0,60) : slug;
    }
    function todayInLima() {
        return new Intl.DateTimeFormat('sv-SE', { timeZone:'America/Lima', year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date());
    }
    function text(value, max, required = false) {
        if (typeof value !== 'string' || value.length > max || required && !value.trim()) throw Error(`Texto inválido (máximo ${max} caracteres).`);
        return value.trim();
    }
    function safeLink(url) {
        if (typeof url !== 'string' || url.length > 2048 || /[\s\\\u0000-\u001f]/.test(url)) return '';
        if (/^\/(?!\/)/.test(url)) return url;
        try { const parsed = new URL(url); return parsed.protocol === 'https:' && !parsed.username && !parsed.password ? parsed.href : ''; } catch (_) { return ''; }
    }
    function assetPath(value) {
        return typeof value === 'string' && /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(?:png|jpg|webp)$/.test(value) ? value : '';
    }
    function media(path, web = false) {
        if (assetPath(path)) {
            const admin = typeof location !== 'undefined' && location.pathname.startsWith('/admin');
            return `${admin ? '/admin/api/news' : '/api/news'}/media/${path}${web && !admin ? '?web=1' : ''}`;
        }
        if (typeof path === 'string' && /^\/(?:noticias|assets)\/.*\.(?:svg|png|jpg|webp)$/i.test(path)) return path;
        return '';
    }
    function image(value) {
        if (!value) return null;
        const path = assetPath(value.path);
        if (!path) throw Error('La imagen debe pertenecer al Storage local de Noticias.');
        const x = Number(value.x ?? 50), y = Number(value.y ?? 50);
        if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 100 || y < 0 || y > 100) throw Error('Encuadre de imagen inválido.');
        const size = ['full', 'medium', 'small'].includes(value.size) ? value.size : 'full';
        const fit = ['natural','wide','square','portrait'].includes(value.fit) ? value.fit : 'natural';
        const label = text(value.label || '', 160);
        const coverMode = value.coverMode === 'full' ? 'full' : undefined;
        const credit = text(value.credit || '', 300);
        const source = safeLink(value.source);
        if (value.source && !source) throw Error('La fuente de imagen debe ser un enlace HTTPS o interno.');
        return { path, alt:text(value.alt || '', 300), caption:text(value.caption || '', 2000), x, y, size, fit, ...(coverMode ? { coverMode } : {}), ...(label ? { label } : {}), ...(credit ? { credit } : {}), ...(source ? { source } : {}) };
    }
    function runs(value) {
        if (!Array.isArray(value) || value.length > 500) throw Error('Formato de párrafo inválido.');
        return value.map(run => {
            text(run.text, 20000);
            const result = { text:run.text };
            if (run.bold === true) result.bold = true;
            if (run.italic === true) result.italic = true;
            if (run.underline === true) result.underline = true;
            if (Number.isInteger(run.size) && run.size >= 1 && run.size <= 7) result.size = run.size;
            if (Number.isInteger(run.scale) && run.scale >= 25 && run.scale <= 400) result.scale = run.scale;
            for (const [mark,palette] of [['color',textColors],['highlight',highlights]]) {
                if (Object.hasOwn(palette,run[mark])) result[mark] = run[mark];
            }
            if (run.href) { result.href = safeLink(run.href); if (!result.href) throw Error('Enlace inválido. Usa HTTPS o una ruta interna.'); }
            return result;
        });
    }
    function validate(input, publishing = false) {
        if (!input || input.version !== 1 || !Array.isArray(input.content) || input.content.length > 250) throw Error('Documento de Noticias inválido.');
        const doc = {
            version:1, title:text(input.title, 240, true), subtitle:text(input.subtitle || '', 500),
            slug:text(input.slug, 140, true), summary:text(input.summary || '', 700), category:text(input.category || '', 100),
            introduction:text(input.introduction || '', 4000), impact:text(input.impact || '', 4000),
            author_name:text(input.author_name || '', 160), cover:image(input.cover),
            content:input.content.map(block => {
                if (block.type === 'quote') {
                    const attribution = text(block.attribution || '', 300);
                    const affiliation = text(block.affiliation || '', 300);
                    const role = text(block.role || '', 160);
                    const label = text(block.label || '', 80);
                    const source = safeLink(block.source);
                    if (block.source && !source) throw Error('La fuente de la cita debe ser HTTPS o una ruta interna.');
                    return { type:'quote', runs:runs(block.runs), ...(attribution ? { attribution } : {}), ...(role ? { role } : {}), ...(affiliation ? { affiliation } : {}), ...(block.label != null ? { label } : {}), ...(source ? { source } : {}) };
                }
                if (block.type === 'callout' || block.type === 'criterion') {
                    if (block.kind && !Object.hasOwn(calloutLabels, block.kind)) throw Error('Tipo de recuadro inválido.');
                    const title = text(block.title || '', 160);
                    const icon = option(block.icon, Object.keys(iconLabels));
                    const accent = option(block.accent, calloutAccents);
                    return { type:block.type, runs:runs(block.runs), ...(block.kind ? { kind:block.kind } : {}), ...(title ? { title } : {}), ...(icon ? { icon } : {}), ...(accent ? { accent } : {}), ...(Object.hasOwn(textColors,block.iconTone) ? { iconTone:block.iconTone } : {}) };
                }
                if (block.type === 'heading') return { type:'heading', runs:runs(block.runs), ...(block.level === 3 ? { level:3 } : {}) };
                if (block.type === 'paragraph') return { type:block.type, runs:runs(block.runs) };
                if (block.type === 'keys' && Array.isArray(block.items) && block.items.length <= 12) {
                    const icon = option(block.icon, Object.keys(iconLabels));
                    const accents = Array.isArray(block.accents) ? block.items.map((_,i) => option(block.accents[i], keyAccents) || keyAccents[i % 3]) : null;
                    return { type:'keys', items:block.items.map(runs), ...(icon ? { icon } : {}), ...(accents ? { accents } : {}),
                        ...(Object.hasOwn(textColors,block.iconTone) ? { iconTone:block.iconTone } : {}),
                        ...(block.title != null ? { title:text(block.title,160) } : {}),
                        ...(block.badge != null ? { badge:text(block.badge,80) } : {}),
                        ...(Array.isArray(block.kickers) ? { kickers:block.items.map((_,i) => text(block.kickers[i] || '',80)) } : {}) };
                }
                if (block.type === 'separator') return { type:'separator' };
                if (block.type === 'comparison') {
                    if (!Array.isArray(block.headers) || block.headers.length !== 2 ||
                        !Array.isArray(block.rows) || !block.rows.length || block.rows.length > 20 ||
                        block.rows.some(row => !Array.isArray(row) || row.length !== 2)) {
                        throw Error('El cuadro comparativo requiere dos encabezados y entre una y veinte filas.');
                    }
                    return { type:'comparison', headers:block.headers.map(runs), rows:block.rows.map(row => row.map(runs)) };
                }
                if (block.type === 'list' && Array.isArray(block.items) && block.items.length <= 100) {
                    const kind = option(block.kind, ['timeline','checklist']);
                    return { type:'list', ordered:kind === 'timeline' || (!kind && block.ordered === true),
                        items:block.items.map(runs), ...(kind ? { kind } : {}) };
                }
                if (block.type === 'columns' && Array.isArray(block.items) && [2,3].includes(block.items.length)) return { type:'columns', items:block.items.map(runs) };
                if (block.type === 'image') return { type:'image', image:image(block.image) };
                throw Error('Tipo de bloque no permitido.');
            }), sources:[]
        };
        const authorRole = text(input.author_role || '', 160);
        if (authorRole) doc.author_role = authorRole;
        for (const key of ['title','subtitle','introduction']) {
            if (!input[key + '_runs']) continue;
            const formatted = runs(input[key + '_runs']);
            if (formatted.map(run => run.text).join('').trim() === doc[key].trim()) doc[key + '_runs'] = formatted;
        }
        if (titleSize(input.subtitle_size)) doc.subtitle_size = input.subtitle_size;
        if (['start','center','justify','end'].includes(input.subtitle_align)) doc.subtitle_align = input.subtitle_align;
        if (titleSize(input.title_size)) doc.title_size = input.title_size;
        if (input.publication_date) {
            if (!validPublicationDate(input.publication_date)) throw Error('La fecha editorial no es válida.');
            doc.publication_date = input.publication_date;
        }
        if (input.reading_minutes !== '' && input.reading_minutes != null) {
            const minutes = Number(input.reading_minutes);
            if (!Number.isInteger(minutes) || minutes < 1 || minutes > 999) throw Error('Los minutos de lectura deben ser un entero entre 1 y 999.');
            doc.reading_minutes = minutes;
        }
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(doc.slug) || doc.slug === 'archivo') throw Error('El slug debe contener letras minúsculas, números y guiones; «archivo» está reservado.');
        if (!Array.isArray(input.sources) || input.sources.length > 30) throw Error('Fuentes inválidas.');
        doc.sources = input.sources.map(source => { const url = safeLink(source.url); if (!url) throw Error('Enlace de fuente inválido.'); return { label:text(source.label, 250, true), url }; });
        if (JSON.stringify(doc).length > 300000) throw Error('El artículo supera el tamaño permitido.');
        if (publishing && (!doc.summary || !doc.category)) throw Error('Para publicar, completa la categoría y el resumen de portada.');
        return doc;
    }
    function paths(doc) { return [...new Set([doc.cover?.path, ...doc.content.filter(b => b.type === 'image').map(b => b.image?.path)].filter(Boolean))]; }
    function node(tag, value, className) { const el = document.createElement(tag); if (value) el.textContent = value; if (className) el.className = className; return el; }
    function appendRuns(el, values) {
        for (const run of values || []) {
            let part = document.createTextNode(String(run.text || ''));
            if (Object.hasOwn(textColors,run.color) || Object.hasOwn(highlights,run.highlight)) {
                const mark = node('span');
                if (Object.hasOwn(textColors,run.color)) mark.style.color = textColors[run.color];
                if (Object.hasOwn(highlights,run.highlight)) mark.style.backgroundColor = highlights[run.highlight];
                mark.append(part);
                part = mark;
            }
            if (run.scale) {
                const size = node('span');
                size.dataset.newsScale = run.scale;
                size.style.fontSize = run.scale + '%';
                size.append(part);
                part = size;
            } else if (run.size) {
                const size = node('font');
                size.setAttribute('size',String(run.size));
                size.append(part);
                part = size;
            }
            if (run.italic) { const em = node('em'); em.append(part); part = em; }
            if (run.underline) { const underline = node('u'); underline.append(part); part = underline; }
            if (run.bold) { const strong = node('strong'); strong.append(part); part = strong; }
            if (safeLink(run.href)) { const a = node('a'); a.href = safeLink(run.href); a.append(part); part = a; }
            el.append(part);
        }
    }
    function figure(info, cover = false) {
        const sizeClass = ` news-inline-image-${info?.size || 'full'}`;
        const fig = node('figure', '', (cover ? 'lne-news-detail-cover' : 'news-inline-image') + sizeClass);
        if (!info || !media(info.path)) return fig;
        const img = node('img');
        img.alt = info.alt || '';
        img.decoding = 'async';
        img.loading = cover ? 'eager' : 'lazy';
        if (cover) img.fetchPriority = 'high';
        const publicArticle = typeof location !== 'undefined' && location.pathname !== '/noticias/preview';
        img.src = media(info.path, publicArticle);
        const panorama = cover && info.coverMode !== 'full';
        applyImage(img, cover ? { ...info, fit:panorama ? 'wide' : 'natural' } : info);
        if (panorama) img.style.aspectRatio = '16 / 5';
        if (cover) fig.dataset.coverMode = panorama ? 'panorama' : 'full';
        fig.append(img);
        const cap = imageCaption(info);
        if (cap) fig.append(cap);
        return fig;
    }
    function imageCaption(info) {
        if (!info.label && !info.caption && !info.credit && !info.source) return null;
        const cap = node('figcaption');
        if (info.label) cap.append(node('span', info.label, 'dossier-photo-label'));
        if (info.credit) cap.append(node('span', info.credit, 'lne-news-photo-credit'));
        const description = node('span', '', 'dossier-photo-description');
        for (const [index,line] of (info.caption || '').split('\n').entries()) {
            if (index) description.append(document.createElement('br'));
            description.append(document.createTextNode(line));
        }
        if (info.caption) cap.append(description);
        const url = safeLink(info.source);
        if (url) {
            cap.append(node('span', url.startsWith('/') ? url : new URL(url).hostname, 'dossier-photo-source'));
        }
        return cap;
    }
    function applyImage(img, info) {
        img.style.objectPosition = `${info.x ?? 50}% ${info.y ?? 50}%`;
        img.style.aspectRatio = ({wide:'16 / 9',square:'1',portrait:'4 / 5'})[info.fit] || 'auto';
        img.style.height = 'auto';
        img.style.maxHeight = 'none';
        img.style.objectFit = info.fit && info.fit !== 'natural' ? 'cover' : 'contain';
        img.dataset.fit = info.fit || 'natural';
    }
    const readingWordsPerMinute = 95;
    function readingTime(doc) {
        const minutes = Number(doc.reading_minutes);
        if (Number.isInteger(minutes) && minutes >= 1 && minutes <= 999) return `${minutes} min de lectura`;
        return `${estimateReadingMinutes(doc)} min de lectura`;
    }
    function estimateReadingMinutes(doc) {
        const body = (doc.content || []).flatMap(block => {
            const segments = block.type === 'comparison' ? [block.headers,...block.rows].flat() :
                block.items || (block.runs ? [block.runs] : []);
            return [block.title, ...segments.map(runs => runs.map(run => run.text).join(''))];
        });
        const words = [doc.title, doc.subtitle, doc.introduction, ...body].join(' ')
            .match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length || 0;
        return Math.min(999, Math.max(1, Math.ceil(words / readingWordsPerMinute)));
    }
    function validPublicationDate(value) {
        if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
        const date = new Date(value);
        return Number.isFinite(+date) && date.toISOString().slice(0,10) === value;
    }
    function publicationTime(doc, publishedAt = '', fallback = 'Edición en borrador') {
        const editorial = validPublicationDate(doc.publication_date) ? doc.publication_date : '';
        const value = editorial ? editorial + 'T12:00:00Z' : publishedAt || '';
        const date = new Date(value);
        const time = node('time', Number.isFinite(+date)
            ? new Intl.DateTimeFormat('es-PE', { dateStyle:'long', timeZone:'America/Lima' }).format(date)
            : fallback);
        if (Number.isFinite(+date)) time.dateTime = editorial || publishedAt;
        return time;
    }
    function articleMeta(doc, publishedAt, fallback) {
        const meta = node('div', '', 'lne-news-meta');
        const reading = node('span', readingTime(doc), 'lne-news-reading-time');
        const clock = node('span', '', 'dossier-reading-clock');
        clock.setAttribute('aria-hidden','true');
        reading.prepend(clock);
        meta.append(node('span', doc.category || 'Actualidad jurídica', 'lne-news-category'),
            publicationTime(doc, publishedAt, fallback), reading);
        return meta;
    }
    function storyKey(doc) {
        return doc.title.replace(/^Archivo de demostración:\s*/i, '').normalize('NFC').trim().toLowerCase();
    }
    function header(doc, { date = 'Edición en borrador', publishedAt = '', featured = false } = {}) {
        const hero = node('div', '', 'dossier-hero');
        hero.style.setProperty('--dossier-title-step', titleSize(doc.title_size));
        const heading = node('div', '', 'lne-news-article-heading dossier-heading');
        const meta = articleMeta(doc, publishedAt, date);
        const title = node(featured ? 'h2' : 'h1', doc.title || 'Título de la noticia');
        heading.append(meta,title);
        if (!featured) {
            const deck = node('div', '', 'dossier-deck');
            const lead = node('p', doc.subtitle, 'lne-news-lead');
            if (doc.title_runs?.length) { title.replaceChildren(); appendRuns(title, doc.title_runs); }
            if (doc.subtitle && doc.subtitle_runs?.length) { lead.replaceChildren(); appendRuns(lead, doc.subtitle_runs); }
            styleSubtitle(lead,doc);
            deck.append(lead);
            const author = articleAuthor(doc);
            if (author) deck.append(author);
            heading.append(deck);
        }
        if (doc.cover?.path) {
            const media = figure(doc.cover, true);
            const caption = media.querySelector('figcaption');
            hero.classList.add('has-cover');
            if (caption && !featured) {
                const credit = node('div', '', 'dossier-cover-credit');
                credit.append(...caption.childNodes);
                heading.append(credit);
            }
            caption?.remove();
            hero.append(media);
        }
        hero.append(heading);
        return hero;
    }
    function styleSubtitle(lead, doc) {
        lead.style.setProperty('--dossier-subtitle-step', titleSize(doc.subtitle_size));
        lead.style.textAlign = ['start','center','justify','end'].includes(doc.subtitle_align) ? doc.subtitle_align : '';
    }
    function articleAuthor(doc) {
        const name = doc.author_name?.trim();
        if (!name) return null;
        const card = node('div', '', 'lne-news-byline dossier-author');
        const initials = node('span', name.split(/\s+/).slice(0,2).map(part => [...part][0]).join('').toUpperCase(), 'dossier-author-initials');
        initials.setAttribute('aria-hidden','true');
        const copy = node('div');
        copy.append(node('strong',name));
        if (doc.author_role?.trim()) copy.append(node('span',doc.author_role,'dossier-author-role'));
        card.append(initials,copy);
        return card;
    }
    // Public article and both preview surfaces share the same structure.
    function article(doc, options) {
        const result = node('article', '', 'lne-news-detail dossier-article');
        result.append(header(doc, options), body(doc));
        const sources = renderSources(doc.sources);
        if (sources) result.append(sources);
        return result;
    }
    function body(doc) {
        const container = node('div', '', 'lne-news-prose');
        if (doc.introduction) {
            const intro = node('p', '', 'lne-news-introduction');
            appendRuns(intro, doc.introduction_runs || [{ text:doc.introduction }]);
            container.append(intro);
        }
        for (const block of doc.content || []) container.append(renderBlock(block));
        return container;
    }
    function renderBlock(block) {
        if (block.type === 'image') return figure(block.image);
        if (block.type === 'separator') {
            const wrapper = node('div', '', 'news-editorial-separator');
            wrapper.append(node('hr'));
            return wrapper;
        }
        if (block.type === 'comparison') {
            const wrapper = node('div', '', 'news-comparison');
            const table = node('table');
            table.setAttribute('aria-label','Cuadro comparativo');
            const head = table.createTHead().insertRow();
            for (const header of block.headers) {
                const cell = node('th');
                cell.scope = 'col';
                appendRuns(cell,header);
                head.append(cell);
            }
            const body = table.createTBody();
            for (const row of block.rows) {
                const cells = body.insertRow();
                for (const value of row) appendRuns(cells.insertCell(),value);
            }
            wrapper.append(table);
            return wrapper;
        }
        if (block.type === 'quote') return renderQuote(block);
        if (block.type === 'columns') {
            const columns = node('div', '', 'dossier-columns');
            columns.dataset.columns = block.items.length;
            for (const item of block.items) {
                const cell = node('p', '', 'dossier-column');
                appendRuns(cell,item);
                columns.append(cell);
            }
            return columns;
        }
        const tags = { heading:block.level === 3 ? 'h3' : 'h2', callout:'aside', criterion:'aside', keys:'ul', list:block.ordered ? 'ol' : 'ul' };
        const classes = { callout:'lne-news-callout', criterion:'dossier-criterion' };
        const element = node(tags[block.type] || 'p', '', classes[block.type]);
        if (block.type === 'list' && block.kind) element.dataset.newsListKind = block.kind;
        if (block.type === 'callout' && Object.hasOwn(calloutLabels,block.kind)) element.dataset.calloutKind = block.kind;
        if (block.items) {
            for (const [index,item] of block.items.entries()) {
                const li = node('li');
                if (block.type === 'keys') {
                    li.dataset.accent = option(block.accents?.[index], keyAccents) || keyAccents[index % 3];
                    if (block.kickers?.[index]) li.append(node('span', block.kickers[index], 'dossier-key-kicker'));
                    const hasTitle = item[0]?.bold === true;
                    if (hasTitle) appendRuns(li, item.slice(0,1));
                    const description = node('span', '', 'dossier-key-description');
                    appendRuns(description, hasTitle ? item.slice(1) : item);
                    li.append(description);
                } else appendRuns(li, item);
                element.append(li);
            }
        } else if (block.type === 'criterion' || block.type === 'callout') {
            const copy = node('p');
            appendRuns(copy, block.runs);
            element.dataset.accent = option(block.accent, calloutAccents) || 'navy';
            element.append(blockHeading(block), copy);
        } else {
            appendRuns(element, block.runs);
        }
        if (block.type !== 'keys') return element;
        const keys = node('section', '', 'dossier-keys');
        keys.append(blockHeading(block), element);
        return keys;
    }
    function blockHeading(block) {
        const keys = block.type === 'keys';
        const heading = node('h2', keys ? block.title || 'Claves del caso' : block.title || (block.type === 'criterion'
            ? 'Criterio editorial de La Norma Express' : calloutLabels[block.kind] || calloutLabels.editorial));
        const paths = {
            book:'M12 5v15M12 5c-3-2-7-2-10-1v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-3-1-7-1-10 1Z',
            document:'M6 2h9l4 4v16H6ZM14 2v5h5M9 11h7m-7 4h7',
            scale:'M12 3v17m-5 1h10M4 7h16M4 7l-3 7h6L4 7Zm16 0-3 7h6l-3-7Z',
            checklist:'M4 3h16v18H4ZM8 3v18m3-12 2 2 4-4m-6 8h6',
            gavel:'m12 3 7 7-4 4-7-7Zm1 9-9 9m9-1h9',
            info:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-10v5m0-8v1'
        };
        const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
        svg.setAttribute('viewBox','0 0 24 24');
        svg.setAttribute('aria-hidden','true');
        svg.setAttribute('class','dossier-block-icon');
        if (Object.hasOwn(textColors,block.iconTone)) svg.dataset.tone = block.iconTone;
        const shape = document.createElementNS(svg.namespaceURI,'path');
        shape.setAttribute('d',paths[option(block.icon,Object.keys(paths)) || (keys ? 'book' : 'document')]);
        svg.append(shape);
        heading.prepend(svg);
        const badge = block.badge ?? 'Puntos principales';
        if (keys && badge) heading.append(node('span',badge,'dossier-keys-label'));
        return heading;
    }
    function quoteParts(block) {
        const tail = block.runs.at(-1);
        if (!block.attribution && !block.source && tail?.href && /^\s*[—–]\s*/.test(tail.text)) {
            return { ...block, runs:block.runs.slice(0,-1), attribution:tail.text.replace(/^\s*[—–]\s*/, ''), source:tail.href };
        }
        return block;
    }
    function renderQuote(block) {
        const parts = quoteParts(block);
        const label = parts.label ?? (parts.attribution || parts.source ? 'Citas jurisprudenciales' : '');
        const figure = node('figure', '', 'dossier-quote');
        const ornament = node('div', '“', 'dossier-quote-ornament');
        ornament.setAttribute('aria-hidden','true');
        const quote = node('blockquote');
        appendRuns(quote, parts.runs);
        figure.append(ornament, quote);
        if (parts.attribution || parts.role || parts.affiliation || label || safeLink(parts.source)) {
            const footer = node('figcaption', '', 'dossier-quote-attribution');
            const attribution = node('div', '', 'dossier-quote-credit');
            if (parts.attribution) attribution.append(node('cite', parts.attribution));
            if (parts.role || parts.affiliation) attribution.append(node('span', [parts.role,parts.affiliation].filter(Boolean).join(' · '), 'dossier-quote-affiliation'));

            if (attribution.children.length) footer.append(attribution);
            if (label) footer.append(node('span', label, 'dossier-quote-label'));
            figure.append(footer);
        }
        return figure;
    }
    function renderSources(entries) {
        const sources = node('section', '', 'lne-news-sources'); sources.append(node('h2', 'Fuentes consultadas'));
        const list = node('ol', '', 'dossier-sources');
        for (const source of entries || []) {
            const url = safeLink(source.url);
            if (!url || !source.label) continue;
            const item = node('li');
            const link = node('a', source.label);
            link.href = url;
            item.append(link);
            list.append(item);
        }
        if (!list.children.length) return null;
        sources.append(list);
        return sources;
    }
    return Object.freeze({ textColors, highlights, coverSummaryLimit, paletteKey, categories, states, labels, transitions, calloutLabels, iconLabels, accentLabels, keyAccents, calloutAccents, slugify, suggestSlug, todayInLima, safeLink, assetPath, media, validate, paths, node, appendRuns, figure, imageCaption, body, applyImage, article, header, articleMeta, articleAuthor, publicationTime, styleSubtitle, renderBlock, blockHeading, quoteParts, renderSources, readingTime, readingWordsPerMinute, estimateReadingMinutes, storyKey });
});
