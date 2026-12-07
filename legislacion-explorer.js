(function () {

    const PLACEHOLDER_TERMS = [
        'Buscar ley...',
        'Buscar Decreto Legislativo...',
        'Buscar código...'
    ];

    const STATIC_PLACEHOLDER = 'Buscar norma...';
    let overlay;
    let restoreFocus;
    let input;
    let results;
    let emptyState;
    let placeholderTimer;
    let placeholderTermIndex = 0;
    let placeholderCharacterIndex = 0;
    let isDeletingPlaceholder = false;
    let previousBodyOverflow = '';

    function normalize(value) {
        return String(value || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/\s+/g, ' ')
            .trim();
    }

    function getAvailableNormas() {
        return window.LNENormas.all.filter(norma => !norma.featured);
    }

    function clearPlaceholderTimer() {
        window.clearTimeout(placeholderTimer);
        placeholderTimer = undefined;
    }

    function usesReducedMotion() {
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    function runPlaceholderAnimation() {
        clearPlaceholderTimer();

        if (!input || input === document.activeElement || input.value || usesReducedMotion()) {
            if (input && usesReducedMotion()) input.placeholder = STATIC_PLACEHOLDER;
            return;
        }

        const term = PLACEHOLDER_TERMS[placeholderTermIndex];

        if (!isDeletingPlaceholder) {
            placeholderCharacterIndex += 1;
            input.placeholder = term.slice(0, placeholderCharacterIndex);

            if (placeholderCharacterIndex === term.length) {
                isDeletingPlaceholder = true;
                placeholderTimer = window.setTimeout(runPlaceholderAnimation, 1450);
                return;
            }

            placeholderTimer = window.setTimeout(runPlaceholderAnimation, 76);
            return;
        }

        placeholderCharacterIndex -= 1;
        input.placeholder = term.slice(0, placeholderCharacterIndex);

        if (placeholderCharacterIndex === 0) {
            isDeletingPlaceholder = false;
            placeholderTermIndex = (placeholderTermIndex + 1) % PLACEHOLDER_TERMS.length;
            placeholderTimer = window.setTimeout(runPlaceholderAnimation, 360);
            return;
        }

        placeholderTimer = window.setTimeout(runPlaceholderAnimation, 45);
    }

    function restartPlaceholderAnimation() {
        clearPlaceholderTimer();
        placeholderTermIndex = 0;
        placeholderCharacterIndex = 0;
        isDeletingPlaceholder = false;

        if (!input || input === document.activeElement || input.value) return;

        if (usesReducedMotion()) {
            input.placeholder = STATIC_PLACEHOLDER;
            return;
        }

        input.placeholder = '';
        placeholderTimer = window.setTimeout(runPlaceholderAnimation, 420);
    }

    function normaMatches(norma, query) {
        if (!query) return true;

        const searchableText = [
            norma.title,
            norma.menuLabel,
            ...(norma.aliases || [])
        ].join(' ');

        return normalize(searchableText).includes(query);
    }

    function renderResults() {
        const normas = getAvailableNormas();
        const query = normalize(input.value);
        const matches = normas.filter(norma => normaMatches(norma, query));

        results.replaceChildren();

        matches.forEach(norma => {
            const card = document.createElement('a');
            const icon = document.createElement('i');
            const label = document.createElement('span');

            card.className = 'legislation-norma-card';
            card.href = norma.url;
            card.setAttribute('aria-label', `Abrir ${norma.title}`);
            card.addEventListener('click', close);

            icon.className = `fa-solid ${norma.icon || 'fa-book'}`;
            icon.setAttribute('aria-hidden', 'true');
            label.textContent = norma.menuLabel || norma.title;

            card.append(icon, label);
            results.appendChild(card);
        });

        const hasAvailableNormas = normas.length > 0;
        emptyState.hidden = matches.length > 0;
        emptyState.textContent = hasAvailableNormas
            ? 'No se encontraron normas con esos criterios.'
            : 'Las demás normas disponibles aparecerán aquí automáticamente.';
    }

    function open(trigger) {
        if (!overlay) return;

        if (!overlay.hidden) return;
        restoreFocus = trigger;
        document.dispatchEvent(new Event('lne:navigate'));
        previousBodyOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        overlay.hidden = false;
        document.dispatchEvent(new Event('lne:overlay'));
        renderResults();
        overlay.querySelector('.legislation-explorer-close').focus({ preventScroll: true });
        restartPlaceholderAnimation();
    }

    function close() {
        if (!overlay || overlay.hidden) return;

        clearPlaceholderTimer();
        overlay.hidden = true;
        document.body.style.overflow = previousBodyOverflow;
        document.dispatchEvent(new Event('lne:overlay'));
        const fallback = restoreFocus?.closest('[data-nav-group]')?.querySelector('.nav-trigger');
        const target = restoreFocus?.getClientRects().length ? restoreFocus : fallback;
        (target?.getClientRects().length ? target : document.querySelector('[data-header-menu]'))?.focus({ preventScroll: true });
        restoreFocus = null;
    }

    function buildExplorer() {
        overlay = document.createElement('div');
        overlay.id = 'legislation-explorer';
        overlay.className = 'legislation-explorer-overlay';
        overlay.hidden = true;
        overlay.setAttribute('aria-labelledby', 'legislation-explorer-title');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('role', 'dialog');

        const dialog = document.createElement('div');
        dialog.className = 'legislation-explorer-dialog';

        const header = document.createElement('div');
        header.className = 'legislation-explorer-header';
        const titleGroup = document.createElement('div');
        const title = document.createElement('h2');
        const subtitle = document.createElement('p');
        const closeButton = document.createElement('button');

        title.id = 'legislation-explorer-title';
        title.textContent = 'Explorar legislación';
        subtitle.textContent = 'Normas más buscadas';
        closeButton.type = 'button';
        closeButton.className = 'legislation-explorer-close';
        closeButton.setAttribute('aria-label', 'Cerrar explorador de legislación');
        closeButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
        closeButton.addEventListener('click', close);

        titleGroup.append(title, subtitle);
        header.append(titleGroup, closeButton);

        const controls = document.createElement('div');
        controls.className = 'legislation-explorer-controls';
        input = document.createElement('input');

        input.type = 'search';
        input.className = 'legislation-explorer-search';
        input.autocomplete = 'off';
        input.setAttribute('aria-label', 'Buscar norma disponible');

        input.addEventListener('focus', () => {
            clearPlaceholderTimer();
            input.placeholder = STATIC_PLACEHOLDER;
        });
        input.addEventListener('input', () => {
            clearPlaceholderTimer();
            renderResults();
        });
        input.addEventListener('blur', restartPlaceholderAnimation);

        controls.append(input);

        results = document.createElement('div');
        results.className = 'legislation-norma-grid';

        emptyState = document.createElement('p');
        emptyState.className = 'legislation-explorer-empty';
        emptyState.setAttribute('role', 'status');

        const resultsRegion = document.createElement('div');
        resultsRegion.className = 'legislation-explorer-results';
        resultsRegion.append(results, emptyState);

        dialog.append(header, controls, resultsRegion);
        overlay.appendChild(dialog);
        document.body.appendChild(overlay);

        overlay.addEventListener('click', event => {
            if (event.target === overlay) close();
        });

        document.addEventListener('click', event => {
            const trigger = event.target.closest('[data-open-legislation-explorer]');
            if (!trigger) return;
            event.preventDefault();
            open(trigger);
        });

        document.addEventListener('keydown', event => {
            if (overlay.hidden) return;
            if (event.key === 'Escape') {
                event.preventDefault();
                close();
                return;
            }
            if (event.key !== 'Tab') return;
            const controls = overlay.querySelectorAll('button, input, a[href]');
            const first = controls[0], last = controls[controls.length - 1];
            if (!overlay.contains(document.activeElement) || document.activeElement === (event.shiftKey ? first : last)) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();
            }
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        buildExplorer();
    });

    window.LNELegislationExplorer = Object.freeze({ open, close });
})();
