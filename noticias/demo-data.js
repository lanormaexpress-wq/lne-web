(function () {
    'use strict';
    // Local repository only. No SDK, credentials, requests or publication workflow.
    const stories = [
        {
            id: 'demo-01', slug: 'expediente-digital-mas-cerca', category: 'Justicia digital',
            title: 'Un expediente digital más cerca de las personas',
            description: 'Imaginamos una ventanilla que reúne consultas y seguimiento de trámites en un solo lugar.',
            date: '2026-10-28', image: '/noticias/imagenes/justicia.svg',
            imageAlt: 'Ilustración de un palacio de justicia y un expediente', featured: true,
            introduction: 'En este escenario ficticio, una oficina judicial presenta una ventanilla digital para facilitar la consulta de expedientes. Exploramos cómo se vería esta noticia y qué información sería útil para sus lectores.',
            blocks: [
                { type: 'heading', text: 'Una consulta más sencilla' },
                { type: 'paragraph', parts: [{ text: 'La propuesta de demostración reúne ' }, { text: 'el seguimiento del expediente y los avisos de atención', bold: true }, { text: ' en una misma pantalla. No describe un servicio real ni una medida aprobada.' }] },
                { type: 'heading', text: 'Así funcionaría el recorrido' },
                { type: 'list', items: ['Consultar el estado de un trámite desde el teléfono.', 'Revisar una línea de tiempo con las actuaciones del expediente.', 'Encontrar los canales de atención y los requisitos en lenguaje claro.'] },
                { type: 'paragraph', parts: [{ text: 'Puedes explorar nuestra ' }, { text: 'biblioteca de legislación', href: '/legislacion' }, { text: ' como parte del recorrido por La Norma Express.' }] }
            ],
            impact: 'Si existiera una herramienta como esta, podrías organizar mejor tus consultas. En esta demostración no hay trámites habilitados ni cambios en plazos judiciales.',
            sources: []
        },
        {
            id: 'demo-02', slug: 'trabajo-flexible-acuerdos-claros', category: 'Derecho laboral',
            title: 'Trabajo flexible: el valor de dejar los acuerdos claros',
            description: 'Una historia de ejemplo sobre comunicación, horarios y organización del trabajo en equipo.',
            date: '2026-10-27', image: '/noticias/imagenes/trabajo.svg', imageAlt: 'Ilustración de una mesa de trabajo con reloj y computadora',
            introduction: 'Una empresa ficticia ensaya una guía interna para organizar jornadas flexibles. Este relato sirve únicamente para mostrar la lectura de una noticia laboral en el nuevo módulo.',
            blocks: [
                { type: 'heading', text: 'Un punto de partida compartido' },
                { type: 'paragraph', parts: [{ text: 'El equipo del ejemplo propone ' }, { text: 'acuerdos comprensibles y accesibles', bold: true }, { text: ' para coordinar tareas. No se anuncia una reforma laboral ni se interpreta una norma vigente.' }] },
                { type: 'heading', text: 'Los temas de la conversación' },
                { type: 'list', items: ['Canales y momentos de coordinación.', 'Objetivos y seguimiento del trabajo.', 'Espacios de descanso y organización personal.'] },
                { type: 'paragraph', parts: [{ text: 'Consulta también la sección de ' }, { text: 'formación jurídica', href: '/formacion' }, { text: ' de la plataforma.' }] }
            ],
            impact: 'Este ejemplo invita a pensar en la claridad de los acuerdos. No establece obligaciones, derechos nuevos ni recomendaciones para un caso concreto.', sources: []
        },
        {
            id: 'demo-03', slug: 'consumo-informacion-clara', category: 'Consumidor',
            title: 'Comprar con información clara: una experiencia por mejorar',
            description: 'Un comercio imaginario rediseña sus fichas para mostrar condiciones de manera más comprensible.',
            date: '2026-10-26', image: '/noticias/imagenes/consumo.svg', imageAlt: 'Ilustración de una bolsa de compra y una ficha informativa',
            introduction: 'En esta noticia de demostración, una tienda ficticia revisa la información que acompaña a sus productos. La historia permite ensayar cómo explicar un tema de consumo con ejemplos cotidianos.',
            blocks: [
                { type: 'heading', text: 'La información antes de la decisión' },
                { type: 'paragraph', parts: [{ text: 'El rediseño imaginario da prioridad a ' }, { text: 'precios, condiciones y canales de consulta', bold: true }, { text: '. No corresponde a una campaña oficial ni a una resolución administrativa.' }] },
                { type: 'heading', text: 'Tres cambios del ejemplo' },
                { type: 'list', items: ['Fichas con una lectura más sencilla.', 'Condiciones visibles antes de finalizar la compra.', 'Un espacio para resolver preguntas frecuentes.'] },
                { type: 'paragraph', parts: [{ text: 'La ' }, { text: 'biblioteca jurídica', href: '/legislacion' }, { text: ' forma parte de los recursos de la plataforma.' }] }
            ],
            impact: 'Una presentación clara facilitaría comparar opciones. El relato es ficticio y no anuncia nuevos requisitos para establecimientos comerciales.', sources: []
        },
        {
            id: 'demo-04', slug: 'tramites-lenguaje-cercano', category: 'Gestión pública',
            title: 'Trámites en un lenguaje más cercano a la ciudadanía',
            description: 'Un municipio de ficción convierte instrucciones extensas en una guía paso a paso.',
            date: '2026-10-25', image: '/noticias/imagenes/tramites.svg', imageAlt: 'Ilustración de documentos y pasos de una guía ciudadana',
            introduction: 'Un municipio inventado prepara una guía ciudadana con instrucciones breves. Este contenido simulado ayuda a evaluar la presentación de noticias sobre administración pública.',
            blocks: [
                { type: 'heading', text: 'Entender el siguiente paso' },
                { type: 'paragraph', parts: [{ text: 'La guía ficticia busca ' }, { text: 'explicar cada etapa con palabras cotidianas', bold: true }, { text: '. No existe una ordenanza ni un procedimiento nuevo detrás de esta historia.' }] },
                { type: 'heading', text: 'Qué incluiría la guía' },
                { type: 'list', items: ['Una lista de documentos del supuesto de ejemplo.', 'La secuencia de pasos y los canales de orientación.', 'Un glosario para las expresiones menos conocidas.'] },
                { type: 'paragraph', parts: [{ text: 'Encuentra otros recursos en ' }, { text: 'La Norma Express', href: '/' }, { text: '.' }] }
            ],
            impact: 'Una guía así podría facilitar la comprensión de un trámite. No uses este ejemplo para presentar solicitudes ni calcular plazos reales.', sources: []
        }
    ];
    // Adapter boundary: replace this repository in a later, explicitly authorized phase.
    window.LNENewsRepository = Object.freeze({
        list: () => structuredClone(stories),
        findBySlug: slug => structuredClone(stories.find(story => story.slug === slug) || null)
    });
})();
