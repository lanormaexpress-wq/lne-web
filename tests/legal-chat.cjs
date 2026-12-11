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

    const ordinalQuestion = '¿De qué trata el artículo quinto del Título Preliminar?';
    const prelim = sections[0];
    const articleV = prelim.articulos.find(row => row.numero === 'V');
    const sourceV = { slug:'codigo-civil', numero:'V', nombre:'Código Civil', numero_articulo:'V', titulo:articleV.titulo, contenido:articleV.texto };
    for (const question of [ordinalQuestion, 'artículo 5 del Título Preliminar', 'art. V', 'Artículo 5.º del título preliminar', 'artículo cinco del Título Preliminar']) {
        const resolved = await buildRequest({ question, path:civil }, { query({ values }) {
            assert.deepEqual(values,[['codigo-civil'], ['V']]);
            return { rows:[sourceV] };
        } });
        const answerContext = JSON.parse(resolved.contents.at(-1).parts[0].text);
        assert.match(answerContext.fuentesPublicadas[0].texto, /orden público.*buenas costumbres/);
    }
    assert.deepEqual(references('explica este artículo', civil+'/articulo/V', []), [{slug:'codigo-civil',number:'V'}]);
    assert.deepEqual(references('artículo segundo del Título Preliminar del Código Penal', civil, []), [{slug:'codigo-penal',number:'II'}]);
    assert.deepEqual(references('explica el artículo cinco', civil, []), [{slug:'codigo-civil',number:'5'}]);
    assert.match((await buildRequest({ question:ordinalQuestion,path:'/' })).directAnswer,/De qué norma/);
    const contextRows = prelim.articulos.map(row => ({ nombre:'Código Civil',numero_articulo:row.numero,titulo:row.titulo,contenido:row.texto }));
    const overview = await buildRequest({ question:'Resume el Título Preliminar',path:civil }, {
        query({text,values}) {
            assert.match(text, /estructura->'seccion'/);
            assert.deepEqual(values.slice(0,2),['codigo-civil',true]);
            return {rows:contextRows};
        }
    });
    assert.equal(JSON.parse(overview.contents.at(-1).parts[0].text).fuentesPublicadas.length,prelim.articulos.length);
    const topic = await buildRequest({ question:'¿Qué relación tienen las buenas costumbres con la nulidad?', path:civil }, {
        query({text,values}) {
            assert.match(text,/n.slug=\$1/);
            assert(values[2].includes('%costumbres%'));
            return {rows:[sourceV]};
        }
    });
    assert.match(topic.contents.at(-1).parts[0].text,/buenas costumbres/);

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
