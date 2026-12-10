'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { buildRequest, cleanAnswer, references } = require('../lib/legal-chat');

const civil = '/legislacion/codigo-civil';

async function run() {
    const file = path.join(__dirname, '..', 'civil.js');
    const registry = require('../normas').find(norm => norm.slug === 'codigo-civil');
    const sections = vm.runInNewContext(fs.readFileSync(file, 'utf8') + '\n;' + registry.dataVariables[0]);
    const article = sections.flatMap(section => section.articulos || []).find(row => row.numero === '1975 y 1976');
    const grouped = {
        slug: 'codigo-civil', numero: '1975', nombre: 'Código Civil del Perú',
        numero_articulo: article.numero, titulo: article.titulo, contenido: article.texto
    };
    const reader = { query({ text, values }) {
        assert.match(text, /regexp_split_to_array/);
        assert.match(text, /a\.estado='publicado'/);
        assert.deepEqual(values, [['codigo-civil'], ['1975']]);
        return { rows: [grouped] };
    } };
    const repealed = await buildRequest({ question: '1975', path: civil }, reader);
    assert.match(repealed.directAnswer, /1975.*derogado/i);
    assert.match(repealed.directAnswer, /1384/);
    assert.match(repealed.directAnswer, /Ejemplo/);
    const detailed = await buildRequest({ question: '¿Está vigente el artículo 1975 del Código Civil?', path: civil }, reader);
    const detail = JSON.parse(detailed.contents.at(-1).parts[0].text);
    assert.equal(detail.fuentesPublicadas[0].derogado, true);
    assert.equal(detail.fuentesPublicadas[0].entrada, '1975 y 1976');
    const noSource = await buildRequest({ question: '1975', path: civil }, { query: () => ({ rows: [] }) }, () => [grouped]);
    assert.match(noSource.directAnswer, /No pude verificar/);
    const offline = await buildRequest({ question: '1975', path: civil }, null, () => [grouped]);
    assert.match(offline.directAnswer, /derogado/i);
    assert.match((await buildRequest({ question: '1975', path: '/' })).directAnswer, /De qué norma/);
    assert.deepEqual(references('II', civil, []), [{slug:'codigo-civil',number:'II'}]);
    assert.deepEqual(references('civil', civil, []), []);
    assert.deepEqual(references('artículo 25 de ley 27444', civil, []), [{slug:'ley-27444',number:'25'}]);

    const portal = await buildRequest({ question: '¿Esta página da noticias?', path: '/',
        history:[{role:'user',text:'Hola',path:civil},{role:'model',text:'Página actual: /legislacion/codigo-civil\nHola'}] });
    assert.match(portal.systemInstruction.parts[0].text, /Legislación.*Formación Jurídica.*Noticias/);
    assert.doesNotMatch(JSON.stringify(portal.contents), /\/legislacion\/|Página actual:/);
    assert.equal(cleanAnswer('**Página actual:** /legislacion/codigo-civil\n\nRespuesta'), 'Respuesta');
    assert.equal(cleanAnswer('Página: /\n\nSí, publicamos noticias.'), 'Sí, publicamos noticias.');

    const news = await buildRequest({ question:'¿Cuáles son las noticias recientes?', path:'/' }, {
        query({ text, values }) {
            assert.match(text, /\.news_publications/);
            assert.equal(values[1], true);
            return { rows: [{ seccion:'Noticia', titulo:'Nuevo título publicado', extracto:'<p>Entrada</p>' }] };
        }
    });
    assert.match(news.contents.at(-1).parts[0].text, /Nuevo título publicado/);
    console.log('Legal chat sources, grouped repeals, portal and live catalog verified.');
}

run().catch(error => { console.error(error); process.exitCode = 1; });
