(function () {
    const scriptPromises = new Map();

    function loadScript(src, isReady) {
        if (isReady()) return Promise.resolve();
        if (scriptPromises.has(src)) return scriptPromises.get(src);

        const promise = new Promise((resolve, reject) => {
            const tryLoad = attempt => {
                const script = document.createElement('script');
                const scriptUrl = new URL(src, window.location.origin);

                if (attempt > 0) {
                    scriptUrl.searchParams.set('retry', Date.now().toString());
                }

                script.src = scriptUrl.href;
                script.onload = () => {
                    script.remove();
                    if (isReady()) {
                        resolve();
                    } else if (attempt === 0) {
                        tryLoad(1);
                    } else {
                        reject(new Error(`El script ${src} se cargó sin exponer los datos esperados.`));
                    }
                };
                script.onerror = () => {
                    script.remove();
                    if (attempt === 0) {
                        tryLoad(1);
                    } else {
                        reject(new Error(`No se pudo cargar ${src}.`));
                    }
                };
                document.body.appendChild(script);
            };

            tryLoad(0);
        }).catch(error => {
            scriptPromises.delete(src);
            throw error;
        });

        scriptPromises.set(src, promise);
        return promise;
    }

    function renderPreparingState(container, norma) {
        const state = document.createElement('section');
        const title = document.createElement('h1');
        const message = document.createElement('p');

        state.className = 'norma-preparacion';
        title.textContent = norma.title;
        message.textContent = 'Contenido en preparación';

        state.append(title, message);
        container.replaceChildren(state);
    }

    function getDocumentTitle(norma) {
        if (Object.prototype.hasOwnProperty.call(norma, 'documentTitle')) {
            return norma.documentTitle;
        }

        return norma.documentHeading === false
            ? ''
            : (norma.documentHeading || norma.title);
    }

    function getSectionTitle(norma, title) {
        if (!title || !norma.hideEmbeddedDocumentHeader) return title || '';

        const template = document.createElement('template');
        template.innerHTML = title;
        template.content.querySelectorAll('[data-lne-document-header]').forEach(header => header.remove());
        return template.innerHTML.trim();
    }

    function renderArticles(container, norma, sections) {
        if (window.LNEVisualRenderer) {
            window.LNEVisualRenderer.renderNorm(container, norma, sections);
            return;
        }
        const documentTitle = getDocumentTitle(norma);
        const headingMarkup = documentTitle
            ? `
                <div style="text-align: center; margin-bottom: 50px;">
                    <h1 style="font-family: 'Playfair Display', serif; font-size: 3rem; color: #1b263b; text-transform: uppercase; border-bottom: 2px solid #000; padding-bottom: 15px; display: inline-block; width: 80%;">
                        ${documentTitle}
                    </h1>
                </div>`
            : '';
        let htmlFinal = `
            <div style="background: white; padding: 40px; border-radius: 8px; box-shadow: 0 4px 15px rgba(0,0,0,0.05); margin-top: 30px;">
                ${headingMarkup}
        `;

        sections.forEach(section => {
            if (section.nuevaHoja) {
                htmlFinal += `</div>`;
                htmlFinal += `<div style="background: white; padding: 40px; border-radius: 8px; box-shadow: 0 4px 15px rgba(0,0,0,0.05); margin-top: 50px;">`;
            }

            htmlFinal += `
                <h2 style="text-align: center; font-weight: bold; text-transform: uppercase; margin-top: 40px; margin-bottom: 15px; color: #1b263b;">${getSectionTitle(norma, section.titulo)}</h2>
                <h3 style="text-align: center; font-weight: bold; margin-top: 0; margin-bottom: 40px; color: #1b263b;">${section.capitulo || ''}</h3>
            `;

            if (!Array.isArray(section.articulos)) return;

            section.articulos.forEach(article => {
                const articleTitle = article.titulo ? `.- ${article.titulo}` : '';
                let articleHeading = '';

                if (!article.esDeclaracion) {
                    let keyword = 'Artículo ';
                    if (Object.prototype.hasOwnProperty.call(article, 'tipo')) {
                        keyword = article.tipo !== '' ? `${article.tipo} ` : '';
                    }
                    articleHeading = `<span class="articulo-num" style="font-weight: bold; font-size: 1.1rem; display: block; margin-bottom: 10px; color: #1b263b;">${keyword}${article.numero}${articleTitle}</span>`;
                }

                const divider = article.esDeclaracion ? '' : '<hr style="border: 0; border-top: 1px solid #eee; margin-top: 20px;">';
                htmlFinal += `
                    <div class="articulo-contenedor-bloque" data-num="${String(article.numero).toLowerCase()}" style="margin-bottom: 30px; padding: 12px; border-radius: 6px; transition: background-color 0.8s ease;">
                        ${articleHeading}
                        <div class="articulo-texto">${article.texto}</div>
                        ${divider}
                    </div>
                `;
            });
        });

        htmlFinal += '</div>';
        container.innerHTML = htmlFinal;
    }

    let jumpId = 0;
    function scrollToArticle(article) {
        const id = ++jumpId;
        const heading = article.querySelector('.articulo-num') || article;
        const topBar = document.querySelector('.home-header, .site-header');

        function align() {
            if (id !== jumpId || !article.isConnected || !article.classList.contains('articulo-resaltado-temporal')) return;
            const headerEdge = Math.max(0, topBar?.getBoundingClientRect().bottom || 0);
            const distance = heading.getBoundingClientRect().top - headerEdge - 22;
            if (Math.abs(distance) > 2) window.scrollBy({ top: distance, behavior: 'instant' });
        }
        align();
        requestAnimationFrame(() => {
            align();
            requestAnimationFrame(align);
        });
    }

    function scrollToRequestedArticle(container) {
        const number = new URLSearchParams(window.location.search).get('art')?.trim().toLowerCase();
        if (!number) return;
        const article = [...container.querySelectorAll('.articulo-contenedor-bloque[data-num]')]
            .find(candidate => candidate.dataset.num === number);
        if (!article) return;
        article.classList.add('articulo-resaltado-temporal');
        scrollToArticle(article);
    }

    function findTextMatches(root, query) {
        const vowels = { a:'aáàâä', e:'eéèêë', i:'iíìîï', o:'oóòôö', u:'uúùûü' };
        const folded = query.toLowerCase().normalize('NFD').replace(/[\u0300\u0301\u0302\u0308]/g, '').normalize('NFC');
        const pattern = [...folded].map(char => {
            if (vowels[char]) return '[' + vowels[char] + '][\\u0300\\u0301\\u0302\\u0308]*';
            if (char === 'ñ') return '(?:ñ|n\\u0303)';
            if (/\s/u.test(char)) return '\\s+';
            return char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        }).join('');
        const matcher = new RegExp(pattern, 'giu');
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
                return !node.nodeValue || node.parentElement.closest('script, style, template, [hidden], .contenedor-buscador-flotante')
                    ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
            }
        });
        const results = [];
        const blockSelector = 'p, div, li, dt, dd, th, td, h1, h2, h3, h4, h5, h6, pre, .articulo-num';
        let nodes = [], block;
        function searchBlock() {
            if (!nodes.length) return;
            const content = nodes.map(node => node.nodeValue).join('');
            matcher.lastIndex = 0;
            const edits = new Map();
            let nodeIndex = 0, offset = 0, match;
            while ((match = matcher.exec(content))) {
                const end = match.index + match[0].length;
                const parts = [];
                while (nodeIndex < nodes.length && offset + nodes[nodeIndex].length <= match.index) {
                    offset += nodes[nodeIndex++].length;
                }
                let index = nodeIndex, start = offset;
                while (index < nodes.length && start < end) {
                    const node = nodes[index++];
                    const mark = document.createElement('mark');
                    mark.className = 'law-search-match';
                    if (!edits.has(node)) edits.set(node, []);
                    edits.get(node).push({ from: Math.max(0, match.index - start), to: Math.min(node.length, end - start), mark });
                    parts.push(mark);
                    start += node.length;
                }
                results.push(parts);
            }
            for (const [node, ranges] of edits) {
                const output = document.createDocumentFragment();
                const source = node.nodeValue;
                let cursor = 0;
                for (const {from, to, mark} of ranges) {
                    if (from > cursor) output.append(source.slice(cursor, from));
                    mark.textContent = source.slice(from, to);
                    output.append(mark);
                    cursor = to;
                }
                if (cursor < source.length) output.append(source.slice(cursor));
                node.replaceWith(output);
            }
            nodes = [];
        }

        // Gather the text before inserting marks so the walker visits only the original nodes.
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const parent = node.parentElement.closest(blockSelector);
            if (parent !== block) {
                searchBlock();
                block = parent;
            }
            nodes.push(node);
        }
        searchBlock();
        return results;
    }

    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

    let placeholderController;
    document.addEventListener('lne:navigate', () => placeholderController?.abort());

    function animatePlaceholder(input, phrases) {
      placeholderController?.abort();
      placeholderController = new AbortController();
      const { signal } = placeholderController;
      const fallback = phrases[0];
      let timer, phrase, length, erasing;
      const canAnimate = () => !signal.aborted && !reducedMotion.matches && !document.hidden && !input.value && document.activeElement !== input && input.isConnected;

      function step() {
        if (!canAnimate()) return;
        const example = phrases[phrase];
        length += erasing ? -1 : 1;
        if (length === 0 && erasing) {
          phrase = (phrase + 1) % phrases.length;
          erasing = false;
          step();
          return;
        }
        input.placeholder = example.slice(0, length);
        let delay = erasing ? 45 : 76;
        if (length === example.length) {
          erasing = true;
          delay = 1450;
        }
        timer = setTimeout(step, delay);
      }

      function restart() {
        clearTimeout(timer);
        input.placeholder = fallback;
        phrase = 0;
        erasing = phrases[0] === fallback;
        length = erasing ? fallback.length : 0;
        if (canAnimate()) timer = setTimeout(step, erasing ? 1700 : 420);
      }
      input.addEventListener('focus', restart, { signal });
      input.addEventListener('blur', restart, { signal });
      document.addEventListener('visibilitychange', restart, { signal });
      reducedMotion.addEventListener('change', restart, { signal });
      signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
      restart();
    }

    function initializeSearch(container) {
        const input = document.getElementById('inputBuscadorFlotante');
        const counter = document.getElementById('contadorMatches');
        const previousButton = document.getElementById('btnNavegarArriba');
        const nextButton = document.getElementById('btnNavegarAbajo');

        if (!input || !counter || !previousButton || !nextButton) return;

        const numbers = [...new Set([...container.querySelectorAll('[data-num]')]
            .map(article => article.dataset.num.trim().toUpperCase()))];
        const roman = numbers.filter(number => /^[IVXLCDM]{1,4}$/.test(number));
        const arabic = numbers.filter(number => /^\d{1,4}$/.test(number));
        const examples = [...new Set([...roman.slice(0, 2), ...arabic.slice(0, 3), ...arabic, ...roman])]
            .slice(0, 5).map(number => 'Artículo ' + number);
        animatePlaceholder(input, ['Busca tu artículo…', ...(examples.length ? examples : ['Artículo 1', 'Artículo 2'])]);

        const ranges = [document.getElementById('norma-introduccion'), container].filter(Boolean);
        let results = [];
        let currentIndex = -1;
        let searchTimeout;
        let searchedValue;

        function resetMark() {
            const parents = new Set();
            for (const parts of results) for (const mark of parts) {
                if (!mark.parentNode) continue;
                parents.add(mark.parentNode);
                mark.replaceWith(document.createTextNode(mark.textContent));
            }
            parents.forEach(parent => parent.normalize());
            results = [];
            currentIndex = -1;
            counter.textContent = '';
        }

        function navigateTo(index) {
            if (!results.length) return;
            results[currentIndex]?.forEach(mark => mark.classList.remove('resaltado-activo'));
            currentIndex = (index + results.length) % results.length;
            const selected = results[currentIndex];
            selected.forEach(mark => mark.classList.add('resaltado-activo'));
            selected[0].scrollIntoView({ behavior: 'instant', block: 'center' });
            counter.textContent = `${currentIndex + 1} de ${results.length}`;
        }

        function executeSearch() {
            resetMark();
            const query = input.value.trim().replace(/\s+/g, ' ');
            searchedValue = input.value.trim();
            const characters = [...query.normalize('NFC')].filter(char => /[\p{L}\p{N}]/u.test(char));
            if (!/^\d+$/.test(query) && characters.length < 3) return;
            results = ranges.flatMap(root => findTextMatches(root, query));
            if (!results.length) {
                counter.textContent = 'Sin resultados';
                return;
            }
            const exactArticle = /^\d+$/.test(query) ? results.findIndex(([mark]) =>
                mark.closest('.articulo-num') && mark.closest('[data-num]')?.dataset.num.trim() === query
            ) : -1;
            navigateTo(Math.max(0, exactArticle));
        }

        input.addEventListener('input', () => {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(executeSearch, 150);
        });
        input.addEventListener('keydown', event => {
            if (event.key === 'Enter') {
                event.preventDefault();
                clearTimeout(searchTimeout);
                if (input.value.trim() !== searchedValue) executeSearch();
                else navigateTo(currentIndex + (event.shiftKey ? -1 : 1));
            }
        });
        previousButton.addEventListener('click', () => navigateTo(currentIndex - 1));
        nextButton.addEventListener('click', () => navigateTo(currentIndex + 1));
    }

    function showLoadError(container) {
        container.innerHTML = `
            <div style="background:#fff; padding:30px; margin-top:30px; text-align:center; border-radius:8px; box-shadow:0 4px 15px rgba(0,0,0,0.05);">
                <p style="margin:0 0 15px; color:#1b263b;">No se pudieron cargar los artículos.</p>
                <button type="button" onclick="window.location.reload()" style="border:0; border-radius:4px; padding:10px 18px; background:#1b263b; color:#fff; cursor:pointer;">
                    Reintentar
                </button>
            </div>`;
    }

    async function loadNormData(norma) {
        if (window.LNEDynamicLegislation && (norma?.dynamic || norma?.contentScript)) {
            try {
                return await window.LNEDynamicLegislation.load(norma);
            } catch (error) {
                if (!norma.contentScript) throw error;
                console.warn('API jurídica no disponible; se utiliza la fuente estática de respaldo.', error);
            }
        }
        if (!norma?.contentScript) return undefined;

        const existingData = window.LNENormas.captureData(norma);
        if (existingData) return existingData;

        await loadScript(norma.contentScript, () => Boolean(window.LNENormas.captureData(norma)));
        return window.LNENormas.captureData(norma);
    }

    async function mount({ hydrate = false } = {}) {
        const norma = window.LNEActiveNorm;
        const introMount = document.getElementById('norma-introduccion');
        const articlesMount = document.getElementById('contenedor-leyes');

        if (!introMount || !articlesMount) return;

        if (hydrate && articlesMount.querySelector('.articulo-texto:not(:empty)')) {
            scrollToRequestedArticle(articlesMount);
            initializeSearch(articlesMount);
            return;
        }
        if (!norma) {
            showLoadError(articlesMount);
            return;
        }
        if (!introMount.childElementCount) window.LNEIntroductionRenderer.render(introMount, norma);

        if (norma.status === 'preparing' || (!norma.dynamic && (!norma.contentScript || !Array.isArray(norma.dataVariables)))) {
            renderPreparingState(articlesMount, norma);
            return;
        }

        articlesMount.innerHTML = '<p class="public-content-status" role="status">Cargando el texto de la norma…</p>';
        try {
            const loadedSections = await loadNormData(norma);

            if (!articlesMount.isConnected || window.LNEActiveNorm !== norma) return;

            const sections = loadedSections;
            if (!Array.isArray(sections)) throw new Error(`No se encontraron datos para ${norma.id}.`);

            renderArticles(articlesMount, norma, sections);
            scrollToRequestedArticle(articlesMount);
            initializeSearch(articlesMount);
        } catch (error) {
            console.error(`Error cargando ${norma.title}:`, error);
            if (articlesMount.isConnected && window.LNEActiveNorm === norma) {
                showLoadError(articlesMount);
            }
        }
    }

    window.LNELegislacion = Object.freeze({ mount, loadNormData });
})();
