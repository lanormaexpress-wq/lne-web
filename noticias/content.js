(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.LNENewsContent = api;
})(globalThis, function () {
    'use strict';
    const states = ['borrador', 'revision', 'aprobado', 'publicado', 'archivado', 'papelera'];
    const labels = { borrador:'Borrador', revision:'En revisión', aprobado:'Aprobado', publicado:'Publicado', archivado:'Archivado (privado)', papelera:'Papelera' };
    const slugify = text => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 140);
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
    function media(path) {
        if (assetPath(path)) return `/api/news/media/${path}`;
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
        return { path, alt:text(value.alt || '', 300), caption:text(value.caption || '', 2000), x, y, size };
    }
    function runs(value) {
        if (!Array.isArray(value) || value.length > 500) throw Error('Formato de párrafo inválido.');
        return value.map(run => {
            text(run.text, 20000);
            const result = { text:run.text };
            if (run.bold === true) result.bold = true;
            if (run.italic === true) result.italic = true;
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
                if (block.type === 'paragraph' || block.type === 'heading') return { type:block.type, runs:runs(block.runs) };
                if (block.type === 'list' && Array.isArray(block.items) && block.items.length <= 100) return { type:'list', ordered:block.ordered === true, items:block.items.map(runs) };
                if (block.type === 'image') return { type:'image', image:image(block.image) };
                throw Error('Tipo de bloque no permitido.');
            }), sources:[]
        };
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(doc.slug) || doc.slug === 'archivo') throw Error('El slug debe contener letras minúsculas, números y guiones; «archivo» está reservado.');
        if (!Array.isArray(input.sources) || input.sources.length > 30) throw Error('Fuentes inválidas.');
        doc.sources = input.sources.map(source => { const url = safeLink(source.url); if (!url) throw Error('Enlace de fuente inválido.'); return { label:text(source.label, 250, true), url }; });
        if (JSON.stringify(doc).length > 300000) throw Error('El artículo supera el tamaño permitido.');
        if (publishing && (!doc.summary || !doc.category || !doc.introduction || !doc.impact || !doc.author_name || !doc.cover?.alt || !doc.content.length || !doc.sources.length)) throw Error('Para aprobar o publicar completa resumen, categoría, introducción, impacto, autor, portada con texto alternativo, contenido y fuentes.');
        if (publishing && doc.content.some(block => block.type === 'image' && !block.image?.alt)) throw Error('Añade un texto alternativo a cada imagen del artículo.');
        return doc;
    }
    function paths(doc) { return [...new Set([doc.cover?.path, ...doc.content.filter(b => b.type === 'image').map(b => b.image?.path)].filter(Boolean))]; }
    function node(tag, value, className) { const el = document.createElement(tag); if (value) el.textContent = value; if (className) el.className = className; return el; }
    function appendRuns(el, values) {
        for (const run of values || []) {
            let part = document.createTextNode(String(run.text || ''));
            if (run.italic) { const em = node('em'); em.append(part); part = em; }
            if (run.bold) { const strong = node('strong'); strong.append(part); part = strong; }
            if (safeLink(run.href)) { const a = node('a'); a.href = safeLink(run.href); a.append(part); part = a; }
            el.append(part);
        }
    }
    function figure(info, cover = false) {
        const sizeClass = cover ? '' : ` news-inline-image-${info?.size || 'full'}`;
        const fig = node('figure', '', (cover ? 'lne-news-detail-cover' : 'news-inline-image') + sizeClass);
        if (!info || !media(info.path)) return fig;
        const img = node('img'); img.src = media(info.path); img.alt = info.alt || '';
        img.style.objectPosition = `${Number(info.x) || 0}% ${Number(info.y) || 0}%`;
        fig.append(img);
        if (info.caption) {
            const cap = node('figcaption');
            const lines = String(info.caption).split('\n');
            for (let i = 0; i < lines.length; i++) {
                if (i > 0) cap.append(document.createElement('br'));
                cap.append(document.createTextNode(lines[i]));
            }
            fig.append(cap);
        }
        return fig;
    }
    function body(doc) {
        const container = node('div', '', 'lne-news-prose');
        container.append(node('p', doc.introduction, 'lne-news-introduction'));
        for (const block of doc.content || []) {
            if (block.type === 'image') { container.append(figure(block.image)); continue; }
            const el = node(block.type === 'heading' ? 'h2' : block.type === 'list' ? block.ordered ? 'ol' : 'ul' : 'p');
            if (block.type === 'list') for (const item of block.items) { const li = node('li'); appendRuns(li, item); el.append(li); }
            else appendRuns(el, block.runs);
            container.append(el);
        }
        const impact = node('aside', '', 'lne-news-impact'); impact.append(node('h2', '¿Qué significa esto para ti?'), node('p', doc.impact));
        const sources = node('section', '', 'lne-news-sources'); sources.append(node('h2', 'Fuentes de información'));
        const list = node('ul');
        for (const source of doc.sources || []) if (safeLink(source.url)) { const li = node('li'), a = node('a', source.label); a.href = safeLink(source.url); li.append(a); list.append(li); }
        sources.append(list); container.append(impact, sources); return container;
    }
    return Object.freeze({ states, labels, slugify, safeLink, assetPath, media, validate, paths, node, appendRuns, figure, body });
});
