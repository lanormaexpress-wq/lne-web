(function () {
    'use strict';
    const widths={pc:1280,tablet:768,mobile:390};
    function create(stage,wrap,status) {
        let root=null,doc=null,device='pc',native=false,pending=null,raf=0,disposed=false,articleObserver;
        const frame=document.createElement('iframe');frame.className='news-preview-frame';frame.title='Vista previa del artículo público';frame.setAttribute('sandbox','allow-same-origin');
        frame.srcdoc='<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><base href="'+location.origin+'/"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/noticias/noticias.css?v=visual-3"><link rel="stylesheet" href="/noticias/editorial.css?v=lectura-justificada"><style>html,body{margin:0;min-height:0;background:#f8fafc}body{padding:0}#noticias-root{width:100%}img{max-width:100%}</style></head><body></body></html>';
        stage.append(frame);
        function measure() {
            if(disposed||!stage.isConnected||!wrap.clientWidth)return;
            const width=widths[device],space=Math.max(1,wrap.clientWidth-24),scale=native?1:Math.min(1,space/width);
            frame.style.width=width+'px';frame.width=width;
            const height=root?Math.max(400,Math.ceil(root.getBoundingClientRect().height)+2):900;
            frame.style.height=height+'px';frame.height=height;
            frame.style.transform='scale('+scale+')';stage.style.width=width*scale+'px';stage.style.height=height*scale+'px';
            stage.dataset.deviceWidth=String(width);stage.dataset.scale=String(scale);
            status.textContent=width+' px · '+Math.round(scale*100)+'%';
        }
        function schedule(){cancelAnimationFrame(raf);raf=requestAnimationFrame(measure);}
        function render(){if(!root||!pending||disposed)return;const y=wrap.scrollTop;root.replaceChildren(window.LNENewsContent.article(pending.value,pending.options));root.querySelectorAll('img').forEach(img=>{img.loading='eager';img.decode().then(schedule).catch(schedule);});wrap.scrollTop=y;schedule();}
        frame.onload=()=>{if(disposed)return;doc=frame.contentDocument;root=doc.createElement('div');root.className='lne-news lne-news-story';root.id='noticias-root';doc.body.replaceChildren(root);doc.addEventListener('click',event=>{if(event.target.closest('a'))event.preventDefault();});articleObserver=new ResizeObserver(schedule);articleObserver.observe(root);render();};
        const observer=new ResizeObserver(schedule);observer.observe(wrap);
        return {update(value,options){pending={value,options};render();},device(value){device=widths[value]?value:'pc';native=false;frame.style.width=widths[device]+'px';schedule();},zoom(){native=!native;schedule();return native;},resize:schedule,destroy(){disposed=true;cancelAnimationFrame(raf);observer.disconnect();articleObserver?.disconnect();frame.remove();}};
    }
    window.LNENewsPreview=Object.freeze({create});
})();
