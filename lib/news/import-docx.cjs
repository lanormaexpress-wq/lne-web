'use strict';
const C = require('../../noticias/content');
const { extractDocxStructuredText } = require('../legal-converter/docx_extractor');

function importDocx(buffer) {
    const document = { version:1, title:'', subtitle:'', summary:'', category:'', introduction:'', content:[], sources:[] };
    const fields = new Map([
        ['TÍTULO','title'], ['BAJADA','subtitle'], ['CATEGORÍA','category'],
        ['RESUMEN','summary'], ['INTRODUCCIÓN','introduction']
    ]);
    const resources = new Map([
        ['RECUADRO','editorial'], ['CONCEPTO','definition'], ['EJEMPLO','example'],
        ['PREGUNTA','question'], ['COMENTARIO EDITORIAL','criterion'],
        ['IDEAS','ideas'], ['ADVERTENCIA','warning'], ['REFERENCIA','reference'], ['DICTAMEN','dictamen']
    ]);
    const seen = new Set();
    const runs = text => [{ text }];
    const parts = text => text.split('|').map(value => value.trim());
    for (const paragraph of extractDocxStructuredText(buffer, 2 * 1024 * 1024).split(/\n{2,}/)) {
        if (!paragraph.trim()) continue;
        const marker = /^\[([^\]\n]+)\][ \t]*([^]*)$/u.exec(paragraph.trim());
        if (!marker) {
            document.content.push({ type:'paragraph', runs:runs(paragraph.trim()) });
            continue;
        }
        const tag = marker[1].trim().normalize('NFC').toUpperCase();
        const value = marker[2].trim();
        if (fields.has(tag)) {
            if (seen.has(tag)) throw Error('Etiqueta repetida: [' + tag + '].');
            seen.add(tag);
            document[fields.get(tag)] = value;
        } else if (tag === 'SUBTÍTULO') {
            document.content.push({ type:'heading', runs:runs(value) });
        } else if (tag === 'SEPARADOR') {
            if (value) throw Error('[SEPARADOR] va solo en su párrafo.');
            document.content.push({ type:'separator' });
        } else if (tag === 'FUENTE' || tag === 'CITA' || resources.has(tag)) {
            const pair = parts(value);
            if (pair.length !== 2 || pair.some(part => !part)) throw Error('Usa dos valores separados por | en [' + tag + '].');
            const [label, body] = pair;
            if (tag === 'FUENTE') document.sources.push({ label, url:body });
            else if (tag === 'CITA') document.content.push({ type:'quote', attribution:label, runs:runs(body) });
            else {
                const kind = resources.get(tag);
                document.content.push({ type:kind === 'criterion' ? 'criterion' : 'callout',
                    ...(kind === 'criterion' ? {} : { kind }), title:label, runs:runs(body) });
            }
        } else if (['CLAVES','CRONOLOGÍA','LISTA'].includes(tag)) {
            const items = parts(value);
            if (!items.length || items.some(item => !item)) throw Error('Añade elementos separados por | en [' + tag + '].');
            document.content.push(tag === 'CLAVES' ? { type:'keys', items:items.map(item => {
                const colon = item.indexOf(':');
                if (colon <= 0) return runs(item);
                return [{ text:item.slice(0,colon).trim(), bold:true }, { text:' ' + item.slice(colon+1).trim() }];
            }) }
                : { type:'list', kind:tag === 'CRONOLOGÍA' ? 'timeline' : 'checklist', items:items.map(runs) });
        } else if (tag === 'DOS COLUMNAS' || tag === 'TRES COLUMNAS') {
            const items = parts(value);
            const count = tag === 'DOS COLUMNAS' ? 2 : 3;
            if (items.length !== count || items.some(item => !item)) {
                throw Error('Usa ' + count + ' textos separados por | en [' + tag + '].');
            }
            document.content.push({ type:'columns', items:items.map(runs) });
        } else if (tag === 'COMPARATIVO') {
            const rows = value.split(/\|\||\n/).map(parts);
            if (rows.length < 2 || rows.some(row => row.length !== 2 || row.some(cell => !cell))) {
                throw Error('En [COMPARATIVO], escribe los encabezados y al menos una fila, separados por ||. Separa las dos celdas de cada fila con |.');
            }
            const [headers,...body] = rows;
            document.content.push({ type:'comparison', headers:headers.map(runs), rows:body.map(row => row.map(runs)) });
        } else {
            throw Error('Etiqueta desconocida: [' + tag + '].');
        }
    }
    if (!document.title) throw Error('El Word debe incluir un párrafo que empiece con [TÍTULO].');
    if (!document.content.length) throw Error('Añade al menos un párrafo o bloque al cuerpo del artículo.');
    document.slug = C.slugify(document.title);
    return C.validate(document);
}
module.exports = { importDocx };
