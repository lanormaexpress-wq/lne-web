(function () {
    'use strict';
    async function request(path) {
        const response = await fetch('/api/news/public' + path, { cache:'no-store', signal:AbortSignal.timeout(15000) });
        const result = await response.json();
        if (!response.ok) { const error = Error(result.error || 'No se pudieron consultar las noticias.'); error.status = response.status; throw error; }
        return result;
    }
    window.LNENewsRepository = Object.freeze({
        list: (page = 0, size = 7, search = '', category = '') => {
            const params = new URLSearchParams();
            if (page) params.set('page', page);
            if (size) params.set('size', size);
            if (search) params.set('q', search);
            if (category) params.set('category', category);
            const query = params.toString() ? '?' + params.toString() : '';
            return request(query);
        },
        navigation: () => request('?navigation=1'),
        findBySlug: slug => request('/' + encodeURIComponent(slug))
    });
})();
