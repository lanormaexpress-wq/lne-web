// Local transport for the EXISTING administrator login/session lifecycle.
// Passwords and refresh tokens are never stored by this adapter.
(function () {
    'use strict';
    window.LNENewsLocalAuth = {
        createClient() {
            let current = null;
            const listeners = new Set();
            async function call(action, body = {}) {
                try {
                    const response = await fetch(`/api/news/auth/${action}`, { method:'POST', headers:{ 'Content-Type':'application/json' }, credentials:'same-origin', body:JSON.stringify(body) });
                    const data = await response.json();
                    if (!response.ok) throw Error(data.error || 'Acceso local no disponible.');
                    return { data, error:null };
                } catch (error) { return { data:{}, error }; }
            }
            async function restore() {
                const result = await call('session');
                if (!result.error) { const previous = current?.access_token; current = result.data.session; if (previous && previous !== current?.access_token) listeners.forEach(listener => listener('TOKEN_REFRESHED', current)); }
                return { data:{ session:current }, error:result.error };
            }
            return { auth:{
                getSession:restore,
                async signInWithPassword(credentials) {
                    const result = await call('login', credentials);
                    if (!result.error) current = result.data;
                    return { data:{ session:current }, error:result.error };
                },
                async signOut() { const result = await call('logout'); if (result.error) throw result.error; current = null; return { error:null }; },
                onAuthStateChange(listener) { listeners.add(listener); return { data:{ subscription:{ unsubscribe:() => listeners.delete(listener) } } }; }
            } };
        }
    };
})();
