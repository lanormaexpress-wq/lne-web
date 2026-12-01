(function () {
    'use strict';
    const C = window.LNENewsContent, el = C.node;
    const panels = new WeakMap();
    function read(figure) {
        const value = name => (panels.get(figure) || figure).querySelector('[name="image-' + name + '"]')?.value;
        return { path:figure.dataset.path, alt:value('alt') || '', label:value('label') || '', caption:value('caption') || '', credit:value('credit') || '', source:value('source') || '', size:value('size') || 'full', fit:value('fit') || 'natural', x:Number(value('x') ?? 50), y:Number(value('y') ?? 50) };
    }
    function select(figure) {
        document.querySelectorAll('#news-document .news-doc-image').forEach(item => {
            const active = item === figure;
            item.classList.toggle('is-selected', active);
            const controls = panels.get(item);
            if (controls.parentElement !== item) item.append(controls);
            controls.hidden = !active;
            item.querySelector('.news-image-select').setAttribute('aria-expanded', String(active));
        });
    }
    function create(info, onChange) {
        const figure = C.figure(info);
        figure.classList.add('news-doc-image');
        figure.contentEditable = 'false'; figure.draggable = true; figure.dataset.path = info.path;
        const visual = el('div', '', 'news-image-visual'), img = figure.querySelector('img');
        img.replaceWith(visual);
        visual.append(img);
        const pick = el('button', 'Editar imagen', 'news-image-select secondary-button'); pick.type = 'button'; pick.setAttribute('aria-expanded','false'); pick.onclick = () => select(figure.classList.contains('is-selected') ? null : figure);
        img.onclick = () => select(figure); img.tabIndex = 0; img.onkeydown = event => {if(event.key === 'Enter' || event.key === ' '){event.preventDefault();select(figure);}};
        const controls = el('div', '', 'news-image-controls'); panels.set(figure,controls); controls.hidden = true; controls.setAttribute('role','group'); controls.setAttribute('aria-label','Ajustes de la imagen seleccionada');
        function field(label, name, value, type = 'input') {
            const wrapper = el('label', label, 'news-field'), input = el(type); input.name = 'image-' + name; input.value = value; input.oninput = changed; wrapper.append(input); controls.append(wrapper); return input;
        }
        function choice(label, name, values, current) {
            const wrapper = el('label', label, 'news-field'), input = el('select'); input.name = 'image-' + name;
            for(const [value,text] of values){const option=el('option',text);option.value=value;input.append(option);}input.value=current; input.onchange=changed; wrapper.append(input);controls.append(wrapper);return input;
        }
        controls.append(el('h2','Ajustar imagen del desarrollo'));
        const dimensions = el('p','','news-editor-help');
        dimensions.style.gridColumn = '1 / -1';
        const showDimensions = () => {
            if (img.naturalWidth) dimensions.textContent = img.naturalWidth + ' × ' + img.naturalHeight + ' px · archivo cargado';
        };
        img.addEventListener('load',showDimensions,{ once:true });
        showDimensions();
        controls.append(dimensions);
        choice('Tamaño','size',[['full','Completo · 100%'],['medium','Mediano · 75%'],['small','Reducido · 50%']],info.size || 'full');
        choice('Visualización','fit',[['natural','Completa · sin recorte'],['wide','Recorte horizontal · 16:9'],['square','Recorte cuadrado · 1:1'],['portrait','Recorte vertical · 4:5']],info.fit || 'natural');
        field('Texto alternativo','alt',info.alt || '').maxLength=300;
        field('Rótulo documental (opcional)', 'label', info.label || '').maxLength = 160;
        const cap = field('Pie de foto','caption',info.caption || '','textarea');cap.rows=2;cap.maxLength=2000;
        field('Crédito fotográfico', 'credit', info.credit || '').maxLength = 300;
        field('Fuente de la imagen (URL)', 'source', info.source || '').maxLength = 2048;
        const credits=el('div','','news-credit-presets');
        for(const [label,text]of [['IA','Ilustración generada con IA | La Norma Express'],['Composición LNE','Composición gráfica: La Norma Express']]){const chip=el('button',label,'news-credit-chip');chip.type='button';chip.onclick=()=>{cap.value=cap.value?cap.value+'\n'+text:text;changed();};credits.append(chip);}
        const sliders=[];
        for(const [label,name] of [['Encuadre horizontal','x'],['Encuadre vertical','y']]){const input=field(label,name,info[name] ?? 50);input.type='range';input.min=0;input.max=100;input.title='El encuadre se aplica al elegir un recorte.';sliders.push(input);}
        const buttons=el('div','','news-image-button-bar');
        function action(label,callback){const b=el('button',label,'secondary-button');b.type='button';b.onclick=callback;buttons.append(b);}
        action('Subir',()=>{const host=figure.closest('.news-document'),previous=figure.previousElementSibling;if(previous){previous.before(figure);onChange(host);}});
        action('Bajar',()=>{const host=figure.closest('.news-document');if(figure.nextElementSibling){figure.nextElementSibling.after(figure);onChange(host);}});
        const remove = el('button','Eliminar imagen','news-image-select secondary-button');
        remove.type = 'button';
        remove.onclick = () => {
            const host = figure.closest('.news-document');
            controls.remove();
            figure.remove();
            host?.focus();
            onChange(host);
        };
        action('Cerrar ajustes',()=>select(null));buttons.append(credits);controls.append(buttons);
        function paint() {
            const current = read(figure);
            for (const size of ['full','medium','small']) figure.classList.toggle('news-inline-image-'+size, current.size === size);
            C.applyImage(img, current);
            img.alt = current.alt;
            figure.querySelector('figcaption')?.remove();
            const caption = C.imageCaption(current);
            if (caption) visual.after(caption);
            sliders.forEach(input => input.disabled = current.fit === 'natural');
        }
        function changed(){paint();onChange(figure.closest('.news-document'));}
        controls.classList.add('news-photo-panel');
        buttons.prepend(remove);
        figure.append(pick,controls);paint();
        figure.addEventListener('dragstart',event=>{if(event.target.closest('.news-image-controls')){event.preventDefault();return;}event.dataTransfer.setData('text/plain','lne-image-drag');event.dataTransfer.effectAllowed='move';figure.classList.add('is-dragging');window.__lneDraggingImage=figure;});
        figure.addEventListener('dragend',()=>{figure.classList.remove('is-dragging');window.__lneDraggingImage=null;});
        return figure;
    }
    window.LNENewsImages=Object.freeze({create,read,select});
})();
