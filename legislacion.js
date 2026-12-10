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

    function scrollToRequestedArticle(container) {
        const articleNumber = new URLSearchParams(window.location.search).get('art');
        if (!articleNumber) return;

        const normalizedNumber = articleNumber.toLowerCase();
        const target = Array.from(container.querySelectorAll('.articulo-contenedor-bloque'))
            .find(article => article.dataset.num === normalizedNumber);

        if (!target) return;

        target.classList.add('articulo-resaltado-temporal');
        setTimeout(() => {
            if (target.isConnected) {
                target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }, 400);
    }

    function createLocalMarker(container) {
        return {
            unmark() {
                container.querySelectorAll('mark').forEach(mark => {
                    mark.replaceWith(document.createTextNode(mark.textContent));
                });
                container.normalize();
            },
            mark(searchText, { done }) {
                const escapedSearchText = searchText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                const matcher = new RegExp(escapedSearchText, 'gi');
                const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
                    acceptNode(node) {
                        matcher.lastIndex = 0;
                        return node.parentElement?.closest('mark, script, style') || !matcher.test(node.nodeValue)
                            ? NodeFilter.FILTER_REJECT
                            : NodeFilter.FILTER_ACCEPT;
                    }
                });
                const textNodes = [];
                let node;

                while ((node = walker.nextNode())) textNodes.push(node);

                textNodes.forEach(textNode => {
                    const fragment = document.createDocumentFragment();
                    const text = textNode.nodeValue;
                    let cursor = 0;
                    let match;

                    matcher.lastIndex = 0;
                    while ((match = matcher.exec(text))) {
                        fragment.append(document.createTextNode(text.slice(cursor, match.index)));
                        const mark = document.createElement('mark');
                        mark.textContent = match[0];
                        fragment.append(mark);
                        cursor = match.index + match[0].length;
                    }
                    fragment.append(document.createTextNode(text.slice(cursor)));
                    textNode.replaceWith(fragment);
                });

                done();
            }
        };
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

    function mountProgressiveReader(container, slug) {
        const deferred = [...container.querySelectorAll('[data-law-body]')];
        const chunks = new Map();
        const observer = new IntersectionObserver(entries => {
            for (const entry of entries) if (entry.isIntersecting) load(entry.target);
        }, { rootMargin: '550px 0px' });

        function fill(node, html) {
            if (!chunks.has(node)) return;
            if (typeof html === 'string') node.innerHTML = html;
            else node.textContent = 'El texto de este artículo ya no está disponible.';
            node.removeAttribute('data-law-body');
            observer.unobserve(node);
            chunks.delete(node);
        }

        function load(body) {
            const chunk = chunks.get(body);
            if (!chunk || !container.isConnected) return Promise.resolve();
            if (chunk.pending) return chunk.pending;
            const nodes = chunk.nodes.filter(node => chunks.has(node));
            const query = new URLSearchParams({ n: nodes.map(node => node.dataset.lawBody).join(',') });
            chunk.pending = fetch('/api/public/reader/' + encodeURIComponent(slug) + '?' + query)
                .then(response => {
                    if (!response.ok) throw new Error('Bloque no disponible.');
                    return response.json();
                })
                .then(entries => {
                    const values = new Map(entries);
                    for (const node of nodes) fill(node, values.get(node.dataset.lawBody));
                })
                .catch(() => {
                    for (const node of nodes) {
                        if (!chunks.has(node)) continue;
                        const retry = document.createElement('button');
                        retry.type = 'button';
                        retry.textContent = 'Reintentar carga';
                        retry.addEventListener('click', () => load(node), { once: true });
                        node.replaceChildren(retry);
                    }
                })
                .finally(() => { chunk.pending = null; });
            return chunk.pending;
        }

        for (let start = 0; start < deferred.length; start += 24) {
            const chunk = { nodes: deferred.slice(start, start + 24) };
            for (const node of chunk.nodes) {
                chunks.set(node, chunk);
                observer.observe(node);
            }
        }
        document.addEventListener('lne:navigate', () => observer.disconnect(), { once: true });

        async function loadAll() {
            if (!chunks.size) return;
            const url = new URL(location.pathname, location.origin);
            url.searchParams.set('lectura', 'completa');
            const response = await fetch(url, { cache: 'no-store' });
            if (!response.ok) throw new Error('Lectura no disponible.');
            const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
            const selector = '.articulo-contenedor-bloque > .articulo-texto';
            const originals = [...doc.querySelectorAll('#contenedor-leyes ' + selector)];
            const current = [...container.querySelectorAll(selector)];
            if (originals.length !== current.length || current.some((node, index) =>
                originals[index].parentElement.dataset.num !== node.parentElement.dataset.num)) {
                throw new Error('La norma fue actualizada.');
            }
            for (let index = 0; index < current.length; index++) fill(current[index], originals[index].innerHTML);
        }
        return { load, loadAll };
    }

    function initializeSearch(container, reader) {
        const input = document.getElementById('inputBuscadorFlotante');
        const counter = document.getElementById('contadorMatches');
        const previousButton = document.getElementById('btnNavegarArriba');
        const nextButton = document.getElementById('btnNavegarAbajo');

        if (!input || !counter || !previousButton || !nextButton) return;

        const byNumber = new Map();
        for (const article of container.querySelectorAll('.articulo-contenedor-bloque[data-num]')) {
            if (!article.querySelector('.articulo-num')) continue;
            const number = article.dataset.num.toUpperCase().trim();
            if (!byNumber.has(number)) byNumber.set(number, []);
            byNumber.get(number).push(article);
        }
        const numbers = [...byNumber.keys()];
        const roman = numbers.filter(number => /^[IVXLCDM]{1,4}$/.test(number));
        const arabic = numbers.filter(number => /^\d{1,4}$/.test(number));
        const examples = [...new Set([...roman.slice(0, 2), ...arabic.slice(0, 3), ...arabic, ...roman])]
            .slice(0, 5).map(number => 'Artículo ' + number);
        animatePlaceholder(input, ['Busca tu artículo…', ...(examples.length ? examples : ['Artículo 1', 'Artículo 2'])]);

        const markInstance = typeof window.Mark === 'function'
            ? new window.Mark(container)
            : createLocalMarker(container);
        let results = [];
        let currentIndex = -1;
        let searchTimeout = null;
        let selected;
        let searchedValue;
        let hasTextMarks = false;
        const nextFrame = callback => requestAnimationFrame(() => requestAnimationFrame(callback));

        function resetMark() {
            if (hasTextMarks) markInstance.unmark();
            hasTextMarks = false;
            selected?.classList.remove('resaltado-activo', 'articulo-resaltado-temporal');
            selected = null;
            results = [];
            currentIndex = -1;
            counter.textContent = '';
        }

        function scrollAndHighlight() {
            const totalMatches = results.length;
            if (totalMatches === 0) return;

            selected?.classList.remove('resaltado-activo', 'articulo-resaltado-temporal');
            selected = results[currentIndex];
            const target = selected;
            const article = target.matches('[data-num]');
            target.classList.add(article ? 'articulo-resaltado-temporal' : 'resaltado-activo');
            target.scrollIntoView({ behavior: 'instant', block: article ? 'start' : 'center' });
            if (article) {
                const settle = () => nextFrame(() => {
                    if (selected === target && target.isConnected) target.scrollIntoView({ behavior: 'instant', block: 'start' });
                });
                settle();
                const body = target.querySelector('[data-law-body]');
                if (body) reader?.load(body).then(settle);
            }
            counter.textContent = `${currentIndex + 1} de ${totalMatches}`;
        }

        function navigateResults(direction) {
            const totalMatches = results.length;
            if (totalMatches === 0) return;

            if (direction === 'abajo') {
                currentIndex = currentIndex < totalMatches - 1 ? currentIndex + 1 : 0;
            } else {
                currentIndex = currentIndex > 0 ? currentIndex - 1 : totalMatches - 1;
            }
            scrollAndHighlight();
        }

        async function executeSearch() {
            resetMark();
            const searchText = input.value.trim();
            searchedValue = searchText;
            const reference = searchText.match(/^(?:art(?:[íi]culo)?\.?\s+(?:n\.?\s*[°ºo]?\s*)?)?(\d+(?:\s*[-.]\s*[a-z0-9]+)*(?:\s*#\d+)?|[ivxlcdm]{1,8})[.°º]?$/i);
            const romanNumber = /^(?=[IVXLCDM]+$)M{0,4}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;
            if (reference && (/\d/.test(reference[1]) || romanNumber.test(reference[1].toUpperCase()))) {
                const number = reference[1].toUpperCase().replace(/\s+/g, '');
                const [base, occurrence] = number.split('#');
                const candidates = byNumber.get(number) || byNumber.get(base) || [];
                results = occurrence && !byNumber.has(number) ? candidates.slice(Number(occurrence) - 1, Number(occurrence)) : candidates;
                if (results.length) {
                    currentIndex = 0;
                    scrollAndHighlight();
                } else counter.textContent = 'Sin resultados';
                return;
            }

            if (searchText !== '' && (searchText.length >= 3 || !Number.isNaN(Number(searchText)))) {
                if (reader) {
                    counter.textContent = 'Buscando…';
                    try { await reader.loadAll(); }
                    catch (_) {
                        if (input.value.trim() === searchText) counter.textContent = 'Reintenta';
                        return;
                    }
                    if (!container.isConnected || input.value.trim() !== searchText) return;
                }
                hasTextMarks = true;
                markInstance.mark(searchText, {
                    done() {
                        results = Array.from(container.querySelectorAll('mark'));
                        if (results.length > 0) {
                            currentIndex = 0;
                            scrollAndHighlight();
                        } else {
                            counter.textContent = 'Sin resultados';
                        }
                    }
                });
            }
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
                else navigateResults('abajo');
            }
        });
        previousButton.addEventListener('click', () => navigateResults('arriba'));
        nextButton.addEventListener('click', () => navigateResults('abajo'));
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

        if (!norma || !introMount || !articlesMount) return;

        if (hydrate) {
            scrollToRequestedArticle(articlesMount);
            const reader = articlesMount.querySelector('[data-law-body]') ? mountProgressiveReader(articlesMount, norma.slug) : null;
            initializeSearch(articlesMount, reader);
            return;
        }
        window.LNEIntroductionRenderer.render(introMount, norma);

        if (norma.status === 'preparing' || (!norma.dynamic && (!norma.contentScript || !Array.isArray(norma.dataVariables)))) {
            renderPreparingState(articlesMount, norma);
            return;
        }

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
