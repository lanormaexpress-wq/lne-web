(function () {
    'use strict';
    async function request(path) {
        const response = await fetch('/api/news/public' + path, { cache:'no-store', signal:AbortSignal.timeout(15000) });
        const result = await response.json();
        if (!response.ok) { const error = Error(result.error || 'No se pudieron consultar las noticias.'); error.status = response.status; throw error; }
        return result;
    }
    window.LNENewsRepository = Object.freeze({ list:page => request(`?page=${page || 0}`), findBySlug:slug => request('/' + encodeURIComponent(slug)) });
})();
