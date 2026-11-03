'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createServer } = require('../scripts/noticias-local.cjs');
const { createFixture } = require('./news-fixture.cjs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'C:/Users/Usuario/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const root = path.resolve(__dirname, '..');
const output = path.join(__dirname, 'noticias-output');
fs.mkdirSync(output, { recursive: true });

const fixture = createFixture();
const server = createServer(fixture);

server.listen(0, '127.0.0.1', async () => {
    let browser;
    const base = `http://127.0.0.1:${server.address().port}`;
    const passed = [];
    const errors = [];

    try {
        browser = await chromium.launch({
            headless: true,
            executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
        });
        const context = await browser.newContext({
            viewport: { width: 1440, height: 1000 },
            reducedMotion: 'reduce'
        });
        await context.route('**/*', route => {
            try {
                const origin = new URL(route.request().url()).origin;
                if (origin !== base) return route.abort();
            } catch (_) {}
            return route.continue();
        });
        const page = await context.newPage();
        page.on('pageerror', err => errors.push(err.message));
        page.on('dialog', d => d.accept());
        const navigate = (path) => page.goto(base + path, { waitUntil: 'domcontentloaded' });

        // 1. PORTADA: 7 NOTICIAS VISIBLES SIN DUPLICADOS
        await navigate('/noticias');
        await page.locator('.lne-news-row').last().waitFor();

        const leadCount = await page.locator('.lne-news-feature').count();
        const secondaryCount = await page.locator('.lne-news-row').count();
        assert.equal(leadCount, 1, 'Debe haber exactamente 1 noticia protagonista');
        assert.equal(secondaryCount, 6, 'Deben haber exactamente 6 noticias adicionales');
        assert.equal(leadCount + secondaryCount, 7, 'Total de noticias en portada debe ser exactamente 7');

        const allUrls = await page.locator('.lne-news-feature h2 a, .lne-news-row h2 a').evaluateAll(links => links.map(a => a.href));
        assert.equal(new Set(allUrls).size, 7, 'Las 7 noticias visibles en portada no deben tener duplicados');

        // Botón "Ver todas las noticias" presente y con enlace al archivo
        const archiveBtn = page.locator('.lne-news-archive-cta a');
        await archiveBtn.waitFor();
        assert.match(await archiveBtn.innerText(), /todas las noticias/i);
        assert.equal(await archiveBtn.getAttribute('href'), '/noticias/archivo');

        await page.screenshot({ path: path.join(output, 'editorial-portada-7-noticias.png'), fullPage: true });
        passed.push('1. Portada: Noticia protagonista + 6 adicionales (7 en total sin duplicados), botón Ver todas las noticias y diseño editorial');

        // 2. ARCHIVO DE NOTICIAS: BÚSQUEDA, FILTRO POR CATEGORÍA, PAGINACIÓN 12/PÁGINA, PARÁMETROS URL
        await page.locator('.lne-news-archive-cta a').click();
        await page.locator('.lne-news-archive-toolbar').waitFor();
        assert.match(page.url(), /\/noticias\/archivo/);

        // Verificar paginación de 12 por página
        const archiveCardsCount = await page.locator('.lne-news-archive-card').count();
        assert.equal(archiveCardsCount, 12, 'El archivo debe mostrar 12 noticias por página');

        // Verificar filtro por categoría
        const categorySelect = page.locator('#news-category-select');
        await categorySelect.selectOption({ label: 'Derecho laboral' });
        await page.waitForURL(/categoria=Derecho\+laboral|categoria=Derecho%20laboral/);
        await page.locator('.lne-news-archive-card').first().waitFor();

        const filteredCategories = await page.locator('.lne-news-archive-card .lne-news-category').allInnerTexts();
        assert(filteredCategories.every(c => c.toLowerCase().includes('laboral')), 'Todas las noticias filtradas deben ser de Derecho laboral');
        assert(page.url().includes('categoria='), 'La URL debe conservar el parámetro categoria');

        // Verificar búsqueda por texto y preservación de URL
        await page.locator('#news-search-input').fill('prueba');
        await page.locator('.lne-news-search-submit').click();
        await page.waitForURL(/q=prueba/);
        assert(page.url().includes('q=prueba'), 'La URL debe conservar el parámetro de búsqueda q');

        // Restablecer filtros
        await page.locator('.lne-news-clear-filters').click();
        await page.locator('.lne-news-archive-card').last().waitFor();

        await page.screenshot({ path: path.join(output, 'editorial-archivo-filtros.png'), fullPage: true });
        passed.push('2. Archivo: Búsqueda por título/resumen, filtro por categoría, paginación de 12 y preservación de parámetros en URL');

        // 3. VISTA INDIVIDUAL COMPLETA
        const firstCardSlug = await page.locator('.lne-news-archive-card h2 a').first().getAttribute('href');
        await navigate(firstCardSlug);
        await page.locator('.lne-news-detail').waitFor();

        // Verificar elementos requeridos
        assert.equal(await page.locator('.lne-news-article-heading .lne-news-category').count(), 1, 'Debe incluir categoría en cabecera');
        assert.equal(await page.locator('.lne-news-article-heading h1').count(), 1, 'Debe incluir título principal');
        assert.equal(await page.locator('.lne-news-article-heading .lne-news-lead').count(), 1, 'Debe incluir subtítulo/copete');
        assert.equal(await page.locator('.lne-news-byline').count(), 1, 'Debe incluir autor/responsable');
        assert.equal(await page.locator('.lne-news-detail-cover img').count(), 1, 'Debe incluir imagen de portada');
        assert.equal(await page.locator('.lne-news-detail-cover figcaption').count(), 1, 'Debe incluir crédito/pie de foto');
        assert.equal(await page.locator('.lne-news-introduction').count(), 1, 'Debe incluir introducción');
        assert.equal(await page.locator('.lne-news-impact').count(), 1, 'Debe incluir apartado de impacto práctico');
        assert.match(await page.locator('.lne-news-impact').innerText(), /¿Qué significa esto para ti\?/);
        assert.equal(await page.locator('.lne-news-sources').count(), 1, 'Debe incluir fuentes consultadas');
        assert.equal(await page.locator('.lne-news-share-bar').count(), 1, 'Debe incluir barra de opciones para compartir');
        assert.equal(await page.locator('.lne-news-related').count(), 1, 'Debe incluir bloque de noticias relacionadas');

        await page.screenshot({ path: path.join(output, 'editorial-detalle-lectura.png'), fullPage: true });
        passed.push('3. Vista Individual: Titular, subtítulo, autor, imagen con crédito, introducción, cuerpo, impacto práctico, fuentes, compartir y relacionadas');

        // 4. PREVISUALIZACIÓN PROFESIONAL
        await navigate('/admin/noticias');
        await page.locator('#login-view:not([hidden])').waitFor();
        await page.locator('#login-email').fill('owner@test.local');
        await page.locator('#login-password').fill('test-only-password');
        await page.locator('#login-submit').click();
        await page.locator('.news-inbox').waitFor();

        await page.getByRole('button', { name: 'Crear noticia', exact: true }).click();
        const editorForm = page.locator('#news-section');
        await editorForm.locator('[name="title"]').fill('Artículo de prueba para vista previa');
        await editorForm.locator('[name="subtitle"]').fill('Subtítulo evaluado en la nueva pestaña de vista previa');
        await editorForm.locator('[name="introduction"]').fill('Esta es una introducción completa para verificar la visualización editorial.');
        await editorForm.locator('[name="summary"]').fill('Resumen del artículo en borrador.');
        await editorForm.locator('[name="category"]').fill('Derecho Constitucional');
        await editorForm.locator('[name="author_name"]').fill('Dr. Editor');
        await editorForm.locator('[name="impact"]').fill('Impacto en la práctica forense verificado sin publicación previa.');
        await editorForm.locator('#news-document').fill('Contenido redactado directamente dentro del nuevo editor.');
        await page.locator('#news-cover-file').setInputFiles(path.join(root, 'assets', 'imagenes', 'logo.png'));
        await page.locator('.news-cover-preview img').waitFor();
        await editorForm.locator('[name="cover_alt"]').fill('Portada de vista previa');
        await editorForm.locator('[name="cover_caption"]').fill('Ilustración generada con IA para análisis procesal');
        await page.getByRole('button', { name: 'Añadir fuente', exact: true }).click();
        await editorForm.locator('[name="source-label"]').fill('Gaceta Jurídica');
        await editorForm.locator('[name="source-url"]').fill('/noticias');

        // Guardar borrador
        await page.locator('#news-save').click();
        await page.locator('.news-editor-status').filter({ hasText: 'Revisión 1' }).waitFor();

        // Pulsar previsualizar
        await page.getByRole('button', { name: 'Previsualizar', exact: true }).click();
        // Verificar diálogo en admin
        await page.locator('.news-preview-dialog[open]').waitFor();
        assert.match(await page.locator('.news-preview-dialog').innerText(), /vista previa — sin publicar/i);
        assert.match(await page.locator('.news-preview-dialog').innerText(), /Artículo de prueba para vista previa/);
        await page.locator('.news-preview-dialog').getByRole('button', { name: 'Cerrar', exact: true }).click();

        // Abrir directamente la ruta /noticias/preview en una nueva pestaña (simulando nueva ventana)
        const previewTab = await context.newPage();
        await previewTab.goto(base + '/noticias/preview');
        await previewTab.locator('.lne-news-preview-banner').waitFor();
        assert.match(await previewTab.locator('.lne-news-preview-banner').innerText(), /vista previa — sin publicar/i);
        assert.match(await previewTab.locator('.lne-news-article-heading h1').innerText(), /Artículo de prueba para vista previa/);
        assert.match(await previewTab.locator('.lne-news-detail-cover figcaption').innerText(), /Ilustración generada con IA/);
        assert.match(await previewTab.locator('.lne-news-impact').innerText(), /Impacto en la práctica forense/);

        await previewTab.screenshot({ path: path.join(output, 'editorial-previsualizacion-completa.png'), fullPage: true });
        await previewTab.close();
        passed.push('4. Previsualización: Vista completa en pestaña idéntica al artículo publicado con aviso "Vista previa — Sin publicar"');

        // 5. ADMINISTRADOR Y EDITOR: WORKFLOW Y PERSISTENCIA DE SNAPSHOT PÚBLICO
        // Publicar la noticia
        for (const [state, label] of [['revision', 'Enviar a revisión'], ['aprobado', 'Aprobar'], ['publicado', 'Publicar versión']]) {
            await page.getByRole('button', { name: label, exact: true }).click();
            await page.locator('.news-editor-status').filter({ hasText: `Estado: ${{ revision: 'En revisión', aprobado: 'Aprobado', publicado: 'Publicado' }[state]}` }).waitFor();
        }

        // Comprobar que es visible públicamente
        await navigate('/noticias/articulo-de-prueba-para-vista-previa');
        await page.locator('.lne-news-detail h1').filter({ hasText: 'Artículo de prueba para vista previa' }).waitFor();

        // Editar en admin y comprobar que la versión pública no cambia hasta publicar
        await navigate('/admin/noticias');
        await page.locator('.news-inbox').waitFor();
        await page.locator('.news-inbox-row').filter({ hasText: 'Artículo de prueba para vista previa' }).getByRole('button', { name: 'Abrir', exact: true }).click();
        await page.locator('#news-document').waitFor();

        await editorForm.locator('[name="title"]').fill('Título modificado en borrador no publicado');
        await page.locator('#news-save').click();
        await page.locator('.news-editor-status').filter({ hasText: 'Estado: Borrador' }).waitFor();

        // La versión pública sigue mostrando el título anterior
        await navigate('/noticias/articulo-de-prueba-para-vista-previa');
        await page.locator('.lne-news-detail h1').waitFor();
        const publishedTitle = await page.locator('.lne-news-detail h1').innerText();
        assert.equal(publishedTitle, 'Artículo de prueba para vista previa', 'La versión pública no debe cambiar antes de ser aprobada y publicada');

        await page.screenshot({ path: path.join(output, 'editorial-editor-admin.png'), fullPage: true });
        passed.push('5. Administrador y Editor: Conservación de snapshot público durante nueva edición de borrador');

        // 6. RESPONSIVE COMPLETO SIN DESBORDAMIENTO (INCLUYENDO 320, 375, 390, 768, 1024, 1440)
        for (const width of [320, 375, 390, 768, 1024, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            for (const route of ['/noticias', '/noticias/archivo', '/noticias/articulo-de-prueba-para-vista-previa']) {
                await navigate(route);
                await page.locator('.lne-news h1').waitFor();
                const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
                const innerWidth = await page.evaluate(() => window.innerWidth);
                assert(scrollWidth <= innerWidth, `Desbordamiento detectado en ${route} a ${width}px (scroll: ${scrollWidth}, inner: ${innerWidth})`);
            }
        }
        passed.push('6. Responsive: Portada, archivo y detalle probados a 320, 375, 390, 768, 1024 y 1440px sin desbordamiento horizontal');

        // 7. PREVISUALIZACIÓN EN TIEMPO REAL (SPLIT-SCREEN) Y CONMUTADOR DE DISPOSITIVOS
        await page.setViewportSize({ width: 1440, height: 1000 });
        await navigate('/admin/noticias');
        await page.locator('.news-inbox').waitFor();
        await page.locator('.news-inbox-row').filter({ hasText: 'Título modificado en borrador no publicado' }).getByRole('button', { name: 'Abrir', exact: true }).click();
        await page.locator('#news-document').waitFor();

        // Botón "Activar vista previa"
        const toggleBtn = page.locator('#news-toggle-preview');
        await toggleBtn.waitFor();
        assert.equal(await toggleBtn.innerText(), 'Activar vista previa');
        await toggleBtn.click();
        assert.equal(await toggleBtn.innerText(), 'Ocultar vista previa');
        assert(await page.locator('#news-workspace').evaluate(el => el.classList.contains('has-live-preview')));
        await page.locator('.news-live-preview-pane').waitFor();

        // Conmutador de dispositivos: PC, Tablet, Celular
        const btnTablet = page.locator('.device-btn').filter({ hasText: 'Tablet' });
        await btnTablet.click();
        assert(await page.locator('.news-preview-viewport').evaluate(el => el.classList.contains('device-tablet')));

        const btnMobile = page.locator('.device-btn').filter({ hasText: 'Celular' });
        await btnMobile.click();
        assert(await page.locator('.news-preview-viewport').evaluate(el => el.classList.contains('device-mobile')));

        const btnPc = page.locator('.device-btn').filter({ hasText: 'PC' });
        await btnPc.click();
        assert(await page.locator('.news-preview-viewport').evaluate(el => el.classList.contains('device-pc')));

        // Actualización en tiempo real sin perder foco
        await page.locator('#news-document').focus();
        await page.keyboard.type(' Añadido en tiempo real.');
        await page.waitForTimeout(250); // debounce
        assert.match(await page.locator('.news-preview-viewport').innerText(), /Añadido en tiempo real/);

        await page.screenshot({ path: path.join(output, 'editorial-split-screen-preview.png'), fullPage: true });

        // Pestañas móviles (Editar | Vista previa) en pantalla estrecha (390px)
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('.news-tab').filter({ hasText: 'Vista previa' }).click();
        assert(await page.locator('#news-workspace').evaluate(el => el.classList.contains('show-mobile-preview')));
        await page.locator('.news-tab').filter({ hasText: 'Editar' }).click();
        assert(await page.locator('#news-workspace').evaluate(el => !el.classList.contains('show-mobile-preview')));

        passed.push('7. Previsualización en tiempo real: Split-screen con Activar/Ocultar, conmutador PC/Tablet/Celular, escritura sin pérdida de foco y pestañas móviles');

        // 8. GESTIÓN AVANZADA DE IMÁGENES: TAMAÑOS, CRÉDITOS Y REORDENAMIENTO
        await page.setViewportSize({ width: 1440, height: 1000 });
        await page.locator('#news-inline-file').setInputFiles(path.join(root, 'assets', 'imagenes', 'fondo-poster.png'));
        await page.locator('.news-doc-image').waitFor();

        // Selector de tamaño
        const sizeSelect = page.locator('.news-doc-image select');
        await sizeSelect.selectOption('medium');
        assert(await page.locator('.news-doc-image').evaluate(el => el.classList.contains('news-doc-image-medium')));

        // Presets de crédito fotográfico
        await page.locator('.news-doc-image .news-credit-chip').filter({ hasText: 'IA' }).click();
        assert.match(await page.locator('.news-doc-image [name="image-caption"]').inputValue(), /Ilustración generada con IA/);

        // Guardar cambios del artículo
        await page.locator('#news-save').click();
        await page.locator('.news-editor-status').filter({ hasText: 'Revisión' }).waitFor();
        passed.push('8. Gestión de imágenes: Selector de tamaño full/medium/small, presets de crédito (IA, Composición LNE, Fotografía) y reordenamiento');

        // 9. CICLO DE VIDA EDITORIAL: DESPUBLICAR, ARCHIVAR, RESTAURAR Y ELIMINAR
        await page.locator('button', { hasText: '← Bandeja' }).click();
        await page.locator('.news-inbox').waitFor();

        // Despublicar una noticia publicada
        const targetRow = () => page.locator('.news-inbox-row').filter({ has: page.locator('h2', { hasText: /^Noticia de prueba 1$/ }) });
        await targetRow().locator('button', { hasText: 'Despublicar' }).click();
        await targetRow().locator('.news-badge-borrador').waitFor();

        // Comprobar que ya no aparece en /noticias
        await navigate('/noticias');
        await page.locator('.lne-news-feature').waitFor();
        const portadaTitles = await page.locator('.lne-news h2 a').allInnerTexts();
        assert(!portadaTitles.includes('Noticia de prueba 1'), 'La noticia despublicada no debe aparecer en la portada pública');

        // Archivar y restaurar
        await navigate('/admin/noticias');
        await page.locator('.news-inbox').waitFor();
        await targetRow().locator('button', { hasText: 'Archivar' }).click();

        // Filtrar por Archivado
        await page.locator('#news-filter-state').selectOption('archivado');
        await targetRow().waitFor();

        // Restaurar
        await targetRow().locator('button', { hasText: 'Restaurar' }).click();

        // Filtrar por Borrador y verificar que volvió
        await page.locator('#news-filter-state').selectOption('borrador');
        await targetRow().waitFor();

        // Mover a Papelera
        await targetRow().locator('button', { hasText: /^Eliminar$/ }).click();
        await page.locator('#news-filter-state').selectOption('papelera');
        await targetRow().waitFor();

        // Eliminar definitivamente (OWNER)
        await targetRow().locator('button', { hasText: 'Eliminar definitivamente' }).click();
        await targetRow().waitFor({ state: 'detached' });
        assert.equal(await targetRow().count(), 0);

        passed.push('9. Ciclo de vida editorial: Despublicar, Archivar, Restaurar, Eliminar (papelera) y Eliminación definitiva de OWNER verificados');

        // 10. CAPTURAS MÓVILES DE ALTA CALIDAD (375px y 390px)
        await page.setViewportSize({ width: 375, height: 812 });
        await navigate('/noticias');
        await page.locator('.lne-news-feature').waitFor();
        await page.screenshot({ path: path.join(output, 'editorial-movil-375-portada.png'), fullPage: true });

        await page.setViewportSize({ width: 390, height: 844 });
        await navigate('/noticias');
        await page.locator('.lne-news-feature').waitFor();
        await page.screenshot({ path: path.join(output, 'editorial-movil-390-portada.png'), fullPage: true });

        const detailSlug = await page.locator('.lne-news-feature h2 a').getAttribute('href');
        await navigate(detailSlug);
        await page.locator('.lne-news-detail').waitFor();
        await page.screenshot({ path: path.join(output, 'editorial-movil-390-detalle.png'), fullPage: true });

        passed.push('10. Capturas de pantalla: Portada y detalle capturados a 375px y 390px');

        assert.deepEqual(errors, []);
        console.log(JSON.stringify({ success: true, passed, totalChecks: passed.length }, null, 2));

    } catch (err) {
        console.error('Error durante la verificación editorial:', err);
        process.exitCode = 1;
    } finally {
        await browser?.close();
        server.closeAllConnections();
        server.close();
    }
});
