(function () {
    const MAX_RESULTS_PER_SECTION = 3;
    const RESULT_SECTIONS = [
        { id: 'legislation', label: 'Legislación', groups: ['legislation'] },
        { id: 'formation', label: 'Formación Jurídica', groups: ['formation', 'materials'] },
        { id: 'news', label: 'Noticias', groups: ['news'] }
    ];
    const SEARCH_DEBOUNCE_MS = 100;
    const STATIC_PLACEHOLDER = 'Busca una norma';
    const PLACEHOLDER_TERMS = [
        STATIC_PLACEHOLDER,
        'Constitución Política',
        'Código Penal',
        'Código Civil',
        'Curso de Contratos'
    ];

    if (window.LNEHomeSearchController) window.LNEHomeSearchController.abort();
    const controller = new AbortController();
    window.LNEHomeSearchController = controller;
    const { signal } = controller;

    const input = document.getElementById('buscador-principal');
    const suggestionsBox = document.getElementById('buscador-sugerencias');
    const searchButton = document.getElementById('btn-buscar-principal');
    if (!input || !suggestionsBox || !searchButton) return;

    let pendingSearch;
    const recentSearches = new Map();
    let visibleResults = [];
    let activeResultIndex = -1;
    let debounceTimer;
    let placeholderTimer;
    let placeholderTermIndex = 0;
    let placeholderCharacterIndex = 0;
    let deletingPlaceholder = false;
    let searchRequestId = 0;

    function plainText(value) {
        return String(value || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    }

    function normalize(value) {
        return plainText(value)
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();
    }

    function isNumericQuery(query) {
        return /^\d+$/.test(query);
    }

    function isEligibleQuery(query) {
        return isNumericQuery(query) || query.length >= 3;
    }

    function hasReducedMotion() {
        return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    function stopPlaceholderAnimation() {
        window.clearTimeout(placeholderTimer);
        placeholderTimer = undefined;
    }

    function animatePlaceholder() {
        stopPlaceholderAnimation();
        if (signal.aborted || document.hidden || input === document.activeElement || input.value || hasReducedMotion()) {
            if (hasReducedMotion()) input.placeholder = STATIC_PLACEHOLDER;
            return;
        }

        const term = PLACEHOLDER_TERMS[placeholderTermIndex];
        if (!deletingPlaceholder) {
            placeholderCharacterIndex += 1;
            input.placeholder = term.slice(0, placeholderCharacterIndex);
            if (placeholderCharacterIndex === term.length) {
                deletingPlaceholder = true;
                placeholderTimer = window.setTimeout(animatePlaceholder, 1450);
            } else {
                placeholderTimer = window.setTimeout(animatePlaceholder, 76);
            }
            return;
        }

        placeholderCharacterIndex -= 1;
        if (placeholderCharacterIndex === 0) {
            deletingPlaceholder = false;
            placeholderTermIndex = (placeholderTermIndex + 1) % PLACEHOLDER_TERMS.length;
            animatePlaceholder();
        } else {
            input.placeholder = term.slice(0, placeholderCharacterIndex);
            placeholderTimer = window.setTimeout(animatePlaceholder, 45);
        }
    }

    function restartPlaceholderAnimation() {
        stopPlaceholderAnimation();
        placeholderTermIndex = 0;
        placeholderCharacterIndex = STATIC_PLACEHOLDER.length;
        deletingPlaceholder = true;
        input.placeholder = STATIC_PLACEHOLDER;
        if (signal.aborted || document.hidden || input === document.activeElement || input.value || hasReducedMotion()) return;
        placeholderTimer = window.setTimeout(animatePlaceholder, 1300);
    }

    function formatResult(entry) {
        if (entry.k === 'article') {
            return `Art. ${entry.n} · ${entry.d}${entry.t ? ` · ${entry.t}` : ''}`;
        }
        return entry.p ? `${entry.t} · ${entry.p}` : entry.t;
    }

    function rankResults(entries, query) {
        const term = normalize(query);
        const words = term.split(' ');
        const score = entry => {
            const title = normalize(entry.t);
            const reference = entry.n ? normalize('artículo ' + entry.n) : '';
            if (title === term || reference === term) return 0;
            if (title.startsWith(term)) return 1;
            if (title.includes(term)) return 2;
            if (words.every(word => title.includes(word))) return 3;
            const context = normalize(formatResult(entry));
            return words.every(word => context.includes(word)) ? 4 : 5;
        };
        const ranked = entries.map(entry => ({ entry, rank: score(entry) }))
            .sort((a, b) => a.rank - b.rank);
        return RESULT_SECTIONS.map(section => ({
            ...section,
            results: ranked.filter(({ entry }) => section.groups.includes(entry.g))
                .slice(0, MAX_RESULTS_PER_SECTION)
                .map(({ entry }) => entry)
        })).filter(section => section.results.length);
    }

    function cancelSearch() {
        pendingSearch?.controller.abort();
        pendingSearch = null;
    }

    function findResults(query, full) {
        if (pendingSearch?.query === query && pendingSearch.full === full) return pendingSearch.promise;
        cancelSearch();
        const controller = new AbortController();
        const url = '/api/public/search?q=' + encodeURIComponent(query) + (full ? '&scope=full' : '');
        const recent = recentSearches.get(url);
        if (recent && Date.now() < recent.expires) return Promise.resolve(recent.result);
        const promise = fetch(url, {
            signal: AbortSignal.any([controller.signal, signal]), cache:'no-store'
        }).then(response => {
            if (!response.ok) throw new Error('Búsqueda no disponible.');
            return response.json().then(result => {
                if (!result.partial) {
                    if (recentSearches.size >= 24) recentSearches.delete(recentSearches.keys().next().value);
                    recentSearches.set(url, { result, expires: Date.now() + 12000 });
                }
                return result;
            });
        });
        const request = { query, full, controller, promise };
        pendingSearch = request;
        promise.finally(() => { if (pendingSearch === request) pendingSearch = null; }).catch(() => {});
        return promise;
    }

    function showSearchStatus(message) {
        visibleResults = [];
        activeResultIndex = -1;
        input.removeAttribute('aria-activedescendant');
        const status = document.createElement('p');
        status.className = 'site-search-status';
        status.setAttribute('role', 'status');
        status.textContent = message;
        suggestionsBox.replaceChildren(status);
        suggestionsBox.style.display = 'block';
        input.setAttribute('aria-expanded', 'true');
    }

    function hideSuggestions() {
        visibleResults = [];
        activeResultIndex = -1;
        suggestionsBox.replaceChildren();
        suggestionsBox.style.display = 'none';
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
    }

    function updateActiveResult(nextIndex) {
        const rows = Array.from(suggestionsBox.querySelectorAll('.sugerencia-item'));
        if (!rows.length) {
            activeResultIndex = -1;
            return;
        }

        activeResultIndex = (nextIndex + rows.length) % rows.length;
        rows.forEach((row, index) => {
            const isActive = index === activeResultIndex;
            row.classList.toggle('is-active', isActive);
            row.setAttribute('aria-selected', String(isActive));
        });
        input.setAttribute('aria-activedescendant', rows[activeResultIndex].id);
    }

    function openResult(item) {
        if (!item) return;
        input.value = '';
        hideSuggestions();
        const destination = item.k === 'summary'
            ? item.r.replace(/\/resumen\/([^/]+)$/, '?class=summary-$1')
            : item.r;
        window.LNERouter.navigate(destination);
    }

    function renderSuggestions(sections, partial, full) {
        visibleResults = sections.flatMap(section => section.results);
        activeResultIndex = -1;
        suggestionsBox.replaceChildren();
        if (!visibleResults.length) {
            showSearchStatus(partial ? 'La búsqueda completa no está disponible. Intenta de nuevo.' : 'No encontramos coincidencias.');
            return;
        }

        const list = document.createElement('div');
        list.id = 'buscador-lista';
        list.setAttribute('role', 'listbox');
        list.setAttribute('aria-label', 'Resultados de búsqueda');
        suggestionsBox.append(list);
        let index = 0;
        sections.forEach(section => {
            const group = document.createElement('div');
            group.className = 'sugerencia-grupo';
            group.setAttribute('role', 'group');
            const heading = document.createElement('p');
            heading.id = `buscador-seccion-${section.id}`;
            heading.className = 'sugerencia-grupo-titulo';
            heading.textContent = section.label;
            group.setAttribute('aria-labelledby', heading.id);
            group.append(heading);

            section.results.forEach(item => {
                const rowIndex = index++;
                const row = document.createElement('button');
                row.type = 'button';
                row.id = `buscador-opcion-${rowIndex}`;
                row.className = 'sugerencia-item';
                row.setAttribute('role', 'option');
                row.setAttribute('aria-selected', 'false');
                row.title = formatResult(item);
                const title = document.createElement('span');
                title.className = 'site-search-title';
                title.textContent = row.title;
                row.append(title);
                row.addEventListener('mouseenter', () => updateActiveResult(rowIndex), { signal });
                row.addEventListener('click', () => openResult(item), { signal });
                group.append(row);
            });
            list.append(group);
        });

        if (!full && !partial) {
            const searchFullText = document.createElement('button');
            searchFullText.type = 'button';
            searchFullText.className = 'site-search-full';
            searchFullText.textContent = 'Buscar en el texto completo';
            searchFullText.addEventListener('click', () => {
                input.focus();
                refreshSuggestions(false, true);
            }, { signal });
            suggestionsBox.append(searchFullText);
        }
        if (partial) {
            const status = document.createElement('p');
            status.className = 'site-search-status';
            status.textContent = 'Resultados parciales. Intenta de nuevo para buscar en todo el sitio.';
            suggestionsBox.append(status);
        }
        suggestionsBox.style.display = 'block';
        input.setAttribute('aria-expanded', 'true');
    }

    async function refreshSuggestions(visitFirst = false, full = false) {
        const query = input.value.trim();
        if (!isEligibleQuery(normalize(query))) return;
        const requestId = ++searchRequestId;
        const loading = setTimeout(() => {
            if (requestId === searchRequestId) showSearchStatus(full ? 'Buscando en el texto completo…' : 'Buscando…');
        }, 100);
        try {
            const { entries, partial } = await findResults(query, full);
            if (signal.aborted || requestId !== searchRequestId) return;
            const sections = rankResults(entries, query);
            const first = sections[0]?.results[0];
            if (!first && !full && !partial) {
                return refreshSuggestions(visitFirst, true);
            }
            if (visitFirst && first) openResult(first);
            else renderSuggestions(sections, partial, full);
        } catch (error) {
            if (error.name !== 'AbortError' && requestId === searchRequestId) showSearchStatus('No se pudo buscar. Intenta de nuevo.');
        } finally { clearTimeout(loading); }
    }

    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', 'buscador-lista');
    input.setAttribute('aria-expanded', 'false');
    restartPlaceholderAnimation();
    document.addEventListener('visibilitychange', restartPlaceholderAnimation, { signal });

    input.addEventListener('focus', () => {
        stopPlaceholderAnimation();
        input.placeholder = STATIC_PLACEHOLDER;
        if (isEligibleQuery(normalize(input.value))) refreshSuggestions();
    }, { signal });

    input.addEventListener('blur', restartPlaceholderAnimation, { signal });

    input.addEventListener('input', () => {
        stopPlaceholderAnimation();
        window.clearTimeout(debounceTimer);
        searchRequestId++;
        cancelSearch();
        hideSuggestions();
        const query = normalize(input.value);
        if (!isEligibleQuery(query)) {
            hideSuggestions();
            return;
        }
        debounceTimer = window.setTimeout(refreshSuggestions, SEARCH_DEBOUNCE_MS);
    }, { signal });

    input.addEventListener('keydown', event => {
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            if (!visibleResults.length && isEligibleQuery(normalize(input.value))) refreshSuggestions();
            if (visibleResults.length) updateActiveResult(activeResultIndex + 1);
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            if (!visibleResults.length && isEligibleQuery(normalize(input.value))) refreshSuggestions();
            if (visibleResults.length) updateActiveResult(activeResultIndex < 0 ? visibleResults.length - 1 : activeResultIndex - 1);
        } else if (event.key === 'Enter' && activeResultIndex >= 0) {
            event.preventDefault();
            openResult(visibleResults[activeResultIndex]);
        } else if (event.key === 'Escape') {
            event.preventDefault();
            searchRequestId++;
            cancelSearch();
            clearTimeout(debounceTimer);
            hideSuggestions();
        }
    }, { signal });

    input.form.addEventListener('submit', event => {
        event.preventDefault();
        clearTimeout(debounceTimer);
        if (visibleResults.length) openResult(visibleResults[0]);
        else refreshSuggestions(true);
    }, { signal });
    function dismissSearch() {
        searchRequestId++;
        cancelSearch();
        clearTimeout(debounceTimer);
        hideSuggestions();
    }
    document.addEventListener('lne:navigate', dismissSearch, { signal });
    document.addEventListener('click', event => {
        const searchBox = document.querySelector('.search-box');
        if (searchBox && !searchBox.contains(event.target)) dismissSearch();
    }, { signal });
})();
