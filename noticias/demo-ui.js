(function () {
    'use strict';
    if (!document.querySelector('meta[name="lne-news-mode"][content="demonstration"]')) return;
    function boot() {
        document.body.classList.add('lne-news-demo');
        const banner = document.createElement('div'); banner.className = 'news-demo-banner'; banner.setAttribute('role','note');
        const label = document.createElement('strong'); label.textContent = 'MODO DEMOSTRACIÓN — SIN PUBLICACIÓN REAL';
        const navigation = document.createElement('nav'); navigation.setAttribute('aria-label','Demostración local');
        for (const [text,href] of [['Noticias','/noticias'],['Administrador de demo','/admin/noticias']]) { const a = document.createElement('a'); a.textContent = text; a.href = href; navigation.append(a); }
        banner.append(label,navigation); document.body.prepend(banner);
        new ResizeObserver(() => document.documentElement.style.setProperty('--news-demo-banner-height',banner.offsetHeight+'px')).observe(banner);
        const setTitle = () => { if (!document.title.startsWith('[DEMO] ')) document.title = '[DEMO] ' + document.title; };
        setTitle(); new MutationObserver(setTitle).observe(document.querySelector('title'),{ childList:true,subtree:true,characterData:true });
        const panel = document.getElementById('news-section');
        if (panel) new MutationObserver(() => { const publish = panel.querySelector('[data-transition="publicado"]'); if (publish && publish.textContent !== 'Publicar en demo') publish.textContent = 'Publicar en demo'; }).observe(panel,{childList:true,subtree:true});
        const form = document.getElementById('login-form');
        if (form) {
            const copy = document.querySelector('.login-copy'); if (copy) copy.textContent = 'Acceso de demostración. No utiliza cuentas, credenciales ni servicios reales. Los cambios se guardan solo en esta computadora.';
            const button = document.createElement('button'); button.type = 'button'; button.id = 'news-demo-enter'; button.className = 'primary-button full-button'; button.textContent = 'Entrar en la demostración';
            button.onclick = async () => {
                button.disabled = true;
                try {
                    const response = await fetch('/api/news/demo/access',{cache:'no-store'}), data = await response.json();
                    if (!response.ok) throw Error('Este servidor no tiene habilitada la demostración.');
                    document.getElementById('login-email').value = data.email;
                    document.getElementById('login-password').value = data.password;
                    form.requestSubmit();
                } catch(error) { document.getElementById('login-error').textContent = error.message; }
                finally { button.disabled = false; }
            };
            form.before(button);
            const hint = document.createElement('p'); hint.className = 'news-demo-login-hint'; hint.textContent = 'No introduzcas credenciales de producción. Usa el botón de demostración.'; form.before(hint);
        }
        function blockExternal(event) {
            const a = event.target.closest('a');
            if (a && a.origin !== location.origin) {
                event.preventDefault();event.stopImmediatePropagation();
                let status = document.getElementById('news-demo-offline');
                if (!status) {status=document.createElement('p');status.id='news-demo-offline';status.setAttribute('role','status');banner.append(status);}
                status.textContent = 'Los enlaces externos están deshabilitados en esta demostración sin conexión.';
            }
        }
        for (const type of ['click','auxclick','contextmenu']) document.addEventListener(type,blockExternal,true);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',boot,{once:true}); else boot();
})();
