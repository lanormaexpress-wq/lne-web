(function () {
    'use strict';
    // Local repository only. No SDK, credentials, requests or publication workflow.
    const stories = [
        {
            id: 'demo-01', slug: 'expediente-digital-mas-cerca', category: 'Justicia digital',
            title: 'Un expediente digital más cerca de las personas',
            subtitle: 'Propuesta editorial sobre ventanillas únicas para consultas y seguimiento de trámites en el sistema de justicia.',
            description: 'Imaginamos una ventanilla que reúne consultas y seguimiento de trámites en un solo lugar.',
            date: '2026-10-28', image: '/noticias/imagenes/justicia.svg',
            imageAlt: 'Ilustración de un palacio de justicia y un expediente digital',
            imageCaption: 'Composición editorial propia · La Norma Express',
            author_name: 'Área de Innovación Jurídica',
            featured: true,
            introduction: 'En este escenario de análisis, una oficina judicial presenta una ventanilla digital orientada a simplificar la consulta de expedientes. Exploramos el alcance del proyecto, las garantías procesales que exige y qué información resulta imprescindible para litigantes y ciudadanía.',
            blocks: [
                { type: 'heading', text: 'Una consulta más sencilla e intuitiva' },
                { type: 'paragraph', parts: [{ text: 'La iniciativa reúne ' }, { text: 'el seguimiento del expediente y las alertas de notificación en tiempo real', bold: true }, { text: ' en una misma pantalla. El propósito es reducir los desplazamientos físicos y brindar trazabilidad a cada escrito presentado.' }] },
                { type: 'heading', text: 'Recorrido técnico y salvaguardas procesales' },
                { type: 'list', items: ['Consulta del estado de trámites y plazos desde dispositivos móviles.', 'Línea de tiempo cronológica con todas las actuaciones y resoluciones.', 'Mecanismo de firma digital y constancia de recepción horaria estricta.', 'Canales de orientación y requisitos en lenguaje claro sin tecnicismos innecesarios.'] },
                { type: 'paragraph', parts: [{ text: 'Para conocer el marco normativo de los plazos procesales, puedes consultar nuestra ' }, { text: 'biblioteca de legislación', href: '/legislacion' }, { text: ' en La Norma Express.' }] }
            ],
            impact: 'La digitalización disminuye costos de traslado y agiliza el cómputo de plazos. Sin embargo, deben garantizarse canales de excepción para personas en situación de vulnerabilidad o sin conectividad continua.',
            sources: [
                { label: 'Poder Judicial — Mesa de Partes Electrónica', url: 'https://pj.gob.pe' },
                { label: 'Biblioteca de Legislación La Norma Express', url: '/legislacion' }
            ]
        },
        {
            id: 'demo-02', slug: 'trabajo-flexible-acuerdos-claros', category: 'Derecho laboral',
            title: 'Trabajo flexible: el valor de dejar los acuerdos claros',
            subtitle: 'Pautas prácticas sobre registro de jornada, desconexión digital y formalización de esquemas híbridos.',
            description: 'Una historia de ejemplo sobre comunicación, horarios y organización del trabajo en equipo.',
            date: '2026-10-27', image: '/noticias/imagenes/trabajo.svg',
            imageAlt: 'Ilustración de una mesa de trabajo con reloj y computadora',
            imageCaption: 'Ilustración generada para análisis editorial · La Norma Express',
            author_name: 'Dra. Mariana Valdivia',
            featured: false,
            introduction: 'El incremento de esquemas mixtos exige revisar cómo se formalizan los acuerdos individuales de trabajo. Analizamos los puntos críticos que deben reflejarse por escrito para prevenir controversias de fiscalización.',
            blocks: [
                { type: 'heading', text: 'El acuerdo como garantía bilateral' },
                { type: 'paragraph', parts: [{ text: 'La práctica laboral demuestra que ' }, { text: 'los pactos sobre desconexión digital y disponibilidad', bold: true }, { text: ' previenen contingencias sancionadoras. No basta una coordinación verbal cuando se alteran las condiciones habituales de la jornada.' }] },
                { type: 'heading', text: 'Aspectos esenciales del convenio' },
                { type: 'list', items: ['Canales oficiales y franjas para coordinaciones operativas.', 'Criterios objetivos para la evaluación por metas o resultados.', 'Respeto irrestricto al descanso semanal y al tiempo mínimo de desconexión.'] },
                { type: 'paragraph', parts: [{ text: 'Consulta también el módulo de ' }, { text: 'formación jurídica laboral', href: '/formacion' }, { text: ' de la plataforma.' }] }
            ],
            impact: 'Un pacto claro delimita las horas extras reales y asegura la tranquilidad del trabajador, otorgando previsibilidad probatoria a la empresa.',
            sources: [
                { label: 'Ministerio de Trabajo — Guía de Teletrabajo', url: 'https://gob.pe/mtpe' },
                { label: 'Superintendencia Nacional de Fiscalización Laboral', url: 'https://gob.pe/sunafil' }
            ]
        },
        {
            id: 'demo-03', slug: 'consumo-informacion-clara', category: 'Consumidor',
            title: 'Comprar con información clara: una experiencia por mejorar',
            subtitle: 'El deber de idoneidad y la transparencia de condiciones previas a la transacción digital.',
            description: 'Un comercio imaginario rediseña sus fichas para mostrar condiciones de manera más comprensible.',
            date: '2026-10-26', image: '/noticias/imagenes/consumo.svg',
            imageAlt: 'Ilustración de una bolsa de compra y una ficha informativa',
            imageCaption: 'Fotografía autorizada · Archivo editorial LNE',
            author_name: 'Equipo de Derecho del Consumidor',
            featured: false,
            introduction: 'En el comercio electrónico, la omisión de costos de entrega o restricciones de cambio suele derivar en reclamos formales. Analizamos los estándares de información previa exigibles a las plataformas.',
            blocks: [
                { type: 'heading', text: 'La información antes de la decisión de compra' },
                { type: 'paragraph', parts: [{ text: 'El principio de información exige ' }, { text: 'precios finales visibles, incluyendo comisiones e impuestos', bold: true }, { text: ', antes de que el consumidor ingrese su medio de pago.' }] },
                { type: 'heading', text: 'Criterios de buenas prácticas' },
                { type: 'list', items: ['Fichas técnicas accesibles antes de la confirmación.', 'Condiciones de devolución visibles sin necesidad de navegar a contratos extensos.', 'Libro de reclamaciones virtual operativo y de fácil localización.'] },
                { type: 'paragraph', parts: [{ text: 'Revisa el análisis del Código de Consumo en ' }, { text: 'La Norma Express', href: '/legislacion' }, { text: '.' }] }
            ],
            impact: 'Permite a los usuarios contrastar alternativas reales de mercado y reduce el costo de gestión de controversias ante el regulador.',
            sources: [
                { label: 'Indecopi — Protección al Consumidor', url: 'https://indecopi.gob.pe' }
            ]
        },
        {
            id: 'demo-04', slug: 'tramites-lenguaje-cercano', category: 'Gestión pública',
            title: 'Trámites en un lenguaje más cercano a la ciudadanía',
            subtitle: 'La simplificación administrativa aplicada a las guías y formularios de atención pública.',
            description: 'Un municipio de ficción convierte instrucciones extensas en una guía paso a paso.',
            date: '2026-10-25', image: '/noticias/imagenes/tramites.svg',
            imageAlt: 'Ilustración de documentos y pasos de una guía ciudadana',
            imageCaption: 'Ilustración propia · La Norma Express',
            author_name: 'Redacción de Asuntos Administrativos',
            featured: false,
            introduction: 'La Ley del Procedimiento Administrativo General prohíbe exigir requisitos no previstos en el TUPA. Este caso analiza cómo el lenguaje claro complementa la simplificación formal de los trámites vecinales.',
            blocks: [
                { type: 'heading', text: 'Entender el siguiente paso sin intermediarios' },
                { type: 'paragraph', parts: [{ text: 'El uso de lenguaje directo reduce ' }, { text: 'la desestimación de solicitudes por meros errores formales', bold: true }, { text: ' y refuerza la predictibilidad del servicio público.' }] },
                { type: 'heading', text: 'Componentes de una guía de simplificación' },
                { type: 'list', items: ['Requisitos taxativos sin referencias genéricas.', 'Secuencia paso a paso con plazos perentorios y silencios aplicables.', 'Glosario explicativo de términos técnicos y vías de reclamo.'] },
                { type: 'paragraph', parts: [{ text: 'Accede al articulado sobre eficacia y celeridad en ' }, { text: 'nuestra biblioteca jurídica', href: '/legislacion' }, { text: '.' }] }
            ],
            impact: 'La ciudadanía ejerce sus derechos de petición y contradicción con mayor solvencia, descongestionando las mesas de partes.',
            sources: [
                { label: 'Secretaría de Gestión Pública — PCM', url: 'https://gob.pe/pcm' }
            ]
        },
        {
            id: 'demo-05', slug: 'tribunal-constitucional-precedente-vinculante-amparo', category: 'Derecho constitucional',
            title: 'Tribunal Constitucional unifica criterios sobre procedencia del amparo',
            subtitle: 'Análisis de la causal de vía previa específica y los supuestos de tutela urgente.',
            description: 'El máximo intérprete de la Constitución precisa cuándo una controversia debe ventilarse en la vía ordinaria.',
            date: '2026-10-24', image: '/noticias/imagenes/justicia.svg',
            imageAlt: 'Sede del Tribunal Constitucional en el Centro de Lima',
            imageCaption: 'Composición propia · Archivo periodístico LNE',
            author_name: 'Dr. Hernán Colmenares',
            featured: false,
            introduction: 'El Tribunal Constitucional emitió un pronunciamiento de especial relevancia sobre el artículo 7 inciso 2 del Nuevo Código Procesal Constitucional, delimitando los estándares del proceso de amparo frente al contencioso administrativo.',
            blocks: [
                { type: 'heading', text: 'El test de idoneidad y eficacia de la vía ordinaria' },
                { type: 'paragraph', parts: [{ text: 'La resolución establece que ' }, { text: 'la vía ordinaria solo desplaza al amparo si ofrece una tutela equivalente o superior en urgencia', bold: true }, { text: '. No basta la simple existencia formal de un recurso ordinario si el daño amenaza tornarse irreparable.' }] },
                { type: 'heading', text: 'Reglas procesales vinculantes fijadas' },
                { type: 'list', items: ['Examen estricto de irreparabilidad del derecho tutelado.', 'Inaplicación del rechazo liminar cuando existan indicios razonables de arbitrariedad.', 'Responsabilidad solidaria del funcionario que dilata la ejecución de medidas cautelares.'] },
                { type: 'paragraph', parts: [{ text: 'Revisa las concordancias del Código Procesal Constitucional en ' }, { text: 'La Norma Express', href: '/legislacion' }, { text: '.' }] }
            ],
            impact: 'Los abogados litigantes deberán fundamentar con mayor rigor por qué la vía ordinaria resultaría ineficaz al interponer demandas constitucionales.',
            sources: [
                { label: 'Tribunal Constitucional del Perú — Pleno Jurisdiccional', url: 'https://tc.gob.pe' },
                { label: 'Diario Oficial El Peruano — Sentencias Casatorias', url: 'https://elperuano.pe' }
            ]
        },
        {
            id: 'demo-06', slug: 'sunat-regimen-mype-tributario-digitalizacion', category: 'Derecho tributario',
            title: 'Fiscalización electrónica y deducciones para medianas y pequeñas empresas',
            subtitle: 'Claves para sustentar la fehaciencia de gastos ante requerimientos automáticos de la administración.',
            description: 'Las pautas indispensables para acreditar gastos de representación y servicios en auditorías virtuales.',
            date: '2026-10-23', image: '/noticias/imagenes/tramites.svg',
            imageAlt: 'Documentación contable y comprobantes de pago digitales',
            imageCaption: 'Fotografía autorizada · Archivo de tributación empresarial',
            author_name: 'Área de Derecho Tributario',
            featured: false,
            introduction: 'Con la expansión de la fiscalización electrónica masiva, la SUNAT viene cruzando automáticamente registros de compras con bancos y guías de remisión. Examinamos qué documentación respalda la fehaciencia de una operación.',
            blocks: [
                { type: 'heading', text: 'La carga de la prueba de la fehaciencia' },
                { type: 'paragraph', parts: [{ text: 'El Tribunal Fiscal reitera que ' }, { text: 'el comprobante de pago es insuficiente sin contratos, correos, actas y entregables verificables', bold: true }, { text: '. La bancarización es requisito sine qua non pero no suple la acreditación real del servicio.' }] },
                { type: 'heading', text: 'Tres recomendaciones preventivas' },
                { type: 'list', items: ['Custodia digital organizada de correos y presupuestos firmados.', 'Verificación de condición de habido del proveedor al momento de la operación.', 'Emisión oportuna de guías electrónicas antes del traslado de mercaderías.'] },
                { type: 'paragraph', parts: [{ text: 'Consulta el Código Tributario comentado en ' }, { text: 'La Norma Express', href: '/legislacion' }, { text: '.' }] }
            ],
            impact: 'Evita multas del 50% del tributo omitido y la pérdida del crédito fiscal del IGV en fiscalizaciones parciales.',
            sources: [
                { label: 'SUNAT — Portal Institucional de Orientación Tributaria', url: 'https://sunat.gob.pe' },
                { label: 'Tribunal Fiscal — Jurisprudencia de Observancia Obligatoria', url: 'https://mef.gob.pe' }
            ]
        },
        {
            id: 'demo-07', slug: 'contrataciones-del-estado-criterios-integridad-osce', category: 'Contratación pública',
            title: 'Subsanación de ofertas en compras públicas: límites y predictibilidad',
            subtitle: 'Diferencias entre error material subsanable y alteración sustantiva de la propuesta económica.',
            description: 'El OSCE y el Tribunal de Contrataciones fijan parámetros claros para comités de selección.',
            date: '2026-10-22', image: '/noticias/imagenes/justicia.svg',
            imageAlt: 'Licitación pública y revisión de propuestas técnicas',
            imageCaption: 'Composición propia · La Norma Express',
            author_name: 'Dr. Alejandro Benavides',
            featured: false,
            introduction: 'La descalificación de ofertas por omisiones formales genera apelaciones recurrentes ante el Tribunal de Contrataciones del Estado. Este análisis detalla qué aspectos pueden subsanarse válidamente.',
            blocks: [
                { type: 'heading', text: 'El principio de eficacia frente al formalismo' },
                { type: 'paragraph', parts: [{ text: 'La normativa vigente privilegia ' }, { text: 'la mayor concurrencia de postores sobre deficiencias accesorias', bold: true }, { text: ', prohibiendo que los comités descalifiquen por errores aritméticos evidentes o firmas en folios secundarios.' }] },
                { type: 'heading', text: 'Aspectos no subsanables de la oferta' },
                { type: 'list', items: ['El monto global de la propuesta económica.', 'El plazo de entrega o ejecución ofrecido.', 'La omisión de especificaciones técnicas esenciales del requerimiento.'] }
            ],
            impact: 'Otorga certeza a contratistas y postores para interponer recursos de apelación con alta probabilidad de éxito.',
            sources: [
                { label: 'Organismo Supervisor de las Contrataciones del Estado (OSCE)', url: 'https://osce.gob.pe' },
                { label: 'Sistema Electrónico de Contrataciones del Estado (SEACE)', url: 'https://seace.gob.pe' }
            ]
        },
        {
            id: 'demo-08', slug: 'conciliacion-extrajudicial-plazos-comerciales', category: 'Derecho civil',
            title: 'Eficacia del acta de conciliación en controversias contractuales',
            subtitle: 'Fuerza ejecutiva, mérito de cosa juzgada formal y ejecución sumarísima ante el Poder Judicial.',
            description: 'Por qué una conciliación bien redactada ahorra años de litigio ordinario y costas procesales.',
            date: '2026-10-21', image: '/noticias/imagenes/trabajo.svg',
            imageAlt: 'Reunión de conciliación y firma de acuerdo privado',
            imageCaption: 'Ilustración editorial · Archivo legal LNE',
            author_name: 'Dra. Sofía Albarracín',
            featured: false,
            introduction: 'El acta de conciliación con acuerdo total constituye título de ejecución, con la misma eficacia ejecutiva de una sentencia consentida. Explicamos cómo estructurar las cláusulas de penalidad y vencimiento anticipado.',
            blocks: [
                { type: 'heading', text: 'Cláusulas que aseguran la ejecutabilidad directa' },
                { type: 'paragraph', parts: [{ text: 'Para evitar dilaciones judiciales, ' }, { text: 'las obligaciones deben ser ciertas, expresas y exigibles cuantitativamente', bold: true }, { text: '. Cualquier condición ambigua obliga a ventilar un proceso de conocimiento previo.' }] },
                { type: 'heading', text: 'Requisitos de validez sustantiva' },
                { type: 'list', items: ['Identificación plena de apoderados con facultades expresas para conciliar.', 'Determinación exacta de fechas, cronogramas bancarios y cuentas de abono.', 'Renuncia formal a reclamos posteriores sobre los mismos hechos controvertidos.'] }
            ],
            impact: 'Frente al incumplimiento, permite interponer un proceso único de ejecución en lugar de iniciar un largo juicio de obligación de dar suma de dinero.',
            sources: [
                { label: 'Ministerio de Justicia y Derechos Humanos — Conciliación', url: 'https://minjus.gob.pe' },
                { label: 'Código Procesal Civil Comentado — La Norma Express', url: '/legislacion' }
            ]
        },
        {
            id: 'demo-09', slug: 'proteccion-datos-inteligencia-artificial-peru', category: 'Tecnología y derecho',
            title: 'Tratamiento de datos personales en sistemas de inteligencia artificial',
            subtitle: 'Directrices de la Autoridad Nacional de Protección de Datos Personales para despachos y empresas.',
            description: 'Pautas de cumplimiento normativo ante el avance de herramientas de IA en servicios jurídicos.',
            date: '2026-10-20', image: '/noticias/imagenes/justicia.svg',
            imageAlt: 'Concepto digital de seguridad de datos y algoritmos',
            imageCaption: 'Ilustración generada con IA para análisis jurídico · La Norma Express',
            author_name: 'Área de Derecho y Tecnología',
            featured: false,
            introduction: 'El uso de modelos de lenguaje e inteligencia artificial para clasificar causas o redactar borradores procesales implica el tratamiento masivo de datos. ¿Cómo cumplir con la Ley 29733 al usar estas herramientas?',
            blocks: [
                { type: 'heading', text: 'Consentimiento informado y flujo transfronterizo' },
                { type: 'paragraph', parts: [{ text: 'Cuando los datos de clientes se envían a servidores externos, ' }, { text: 'se configura un flujo transfronterizo que debe registrarse ante la Autoridad de Datos', bold: true }, { text: '. Es indispensable utilizar capas de anonimización antes del procesamiento.' }] },
                { type: 'heading', text: 'Medidas obligatorias de gobernanza' },
                { type: 'list', items: ['Evaluación de impacto en privacidad previa al despliegue de herramientas algorítmicas.', 'Prohibición expresa de alimentar modelos públicos con secretos profesionales.', 'Garantía del ejercicio del derecho de oposición y rectificación de datos inferidos.'] }
            ],
            impact: 'Previene sanciones administrativas de hasta 100 UIT por transferencias no declaradas o brechas de seguridad confidencial.',
            sources: [
                { label: 'Autoridad Nacional de Protección de Datos Personales', url: 'https://minjus.gob.pe/anpdp' }
            ]
        },
        {
            id: 'demo-10', slug: 'reforma-procesal-laboral-audiencias-virtuales', category: 'Derecho laboral',
            title: 'Inmediación procesal y actuación probatoria en audiencias virtuales',
            subtitle: 'Criterios de las Salas Laborales sobre la validez de declaraciones testimoniales y peritajes telemáticos.',
            description: 'La consolidación de audiencias remotas en la Nueva Ley Procesal del Trabajo y sus garantías.',
            date: '2026-10-19', image: '/noticias/imagenes/trabajo.svg',
            imageAlt: 'Audiencia judicial realizada mediante plataforma telemática',
            imageCaption: 'Composición propia · Archivo periodístico LNE',
            author_name: 'Área de Litigación Laboral',
            featured: false,
            introduction: 'A varios años de la adopción de las audiencias virtuales en la NLPT, la jurisprudencia ha establecido criterios uniformes para garantizar el principio de inmediación cuando un testigo o perito declara a distancia.',
            blocks: [
                { type: 'heading', text: 'Control del entorno y contradicción procesal' },
                { type: 'paragraph', parts: [{ text: 'Los magistrados deben verificar ' }, { text: 'que el declarante permanezca solo en un espacio iluminado y con cámara panorámica', bold: true }, { text: ', impidiendo cualquier indicación o lectura de apuntes no autorizados durante el interrogatorio.' }] },
                { type: 'heading', text: 'Puntos clave para litigantes' },
                { type: 'list', items: ['Prueba previa de conexión al menos 15 minutos antes de la hora fijada.', 'Acreditación formal mediante DNI original mostrado en cámara.', 'Protocolo en caso de corte intempestivo de conectividad para evitar rebeldía.'] }
            ],
            impact: 'Reduce nulidades procesales en segunda instancia y afianza la celeridad del cobro de beneficios sociales.',
            sources: [
                { label: 'Corte Suprema de Justicia — Plenos Jurisdiccionales Laborales', url: 'https://pj.gob.pe' }
            ]
        }
    ];

    // Adapter boundary: compatible with local demo, search, category filters and pagination.
    window.LNENewsRepository = Object.freeze({
        rawStories: () => structuredClone(stories),
        list: (...args) => {
            if (args.length === 0) return structuredClone(stories);
            const [page = 0, size = 7, search = '', category = ''] = args;
            let filtered = structuredClone(stories);
            if (category) {
                const cat = category.toLowerCase().trim();
                filtered = filtered.filter(story => (story.category || '').toLowerCase() === cat);
            }
            if (search) {
                const q = search.toLowerCase().trim();
                filtered = filtered.filter(story =>
                    (story.title || '').toLowerCase().includes(q) ||
                    (story.description || '').toLowerCase().includes(q) ||
                    (story.introduction || '').toLowerCase().includes(q)
                );
            }
            const total = filtered.length;
            const offset = (Number(page) || 0) * (Number(size) || 7);
            const slice = filtered.slice(offset, offset + (Number(size) || 7));
            const articles = slice.map(story => ({
                article_id: story.id,
                slug: story.slug,
                published_at: story.date + 'T12:00:00.000Z',
                revision: 1,
                document: {
                    version: 1,
                    title: story.title,
                    subtitle: story.subtitle || '',
                    slug: story.slug,
                    summary: story.description,
                    category: story.category,
                    author_name: story.author_name || 'Redacción La Norma Express',
                    introduction: story.introduction,
                    impact: story.impact,
                    cover: {
                        path: story.image,
                        alt: story.imageAlt,
                        caption: story.imageCaption || '',
                        x: 50,
                        y: 50
                    },
                    content: story.blocks ? story.blocks.map(b =>
                        b.type === 'heading' ? { type: 'heading', runs: [{ text: b.text }] } :
                        b.type === 'list' ? { type: 'list', ordered: false, items: b.items.map(t => [{ text: t }]) } :
                        { type: 'paragraph', runs: b.parts || [{ text: b.text || '' }] }
                    ) : [],
                    sources: story.sources || []
                }
            }));
            const categories = [...new Set(stories.map(s => s.category).filter(Boolean))];
            return { articles, total, page: Number(page) || 0, size: Number(size) || 7, categories };
        },
        findBySlug: slug => {
            const found = stories.find(story => story.slug === slug);
            if (!found) return null;
            return {
                article_id: found.id,
                slug: found.slug,
                published_at: found.date + 'T12:00:00.000Z',
                revision: 1,
                document: {
                    version: 1,
                    title: found.title,
                    subtitle: found.subtitle || '',
                    slug: found.slug,
                    summary: found.description,
                    category: found.category,
                    author_name: found.author_name || 'Redacción La Norma Express',
                    introduction: found.introduction,
                    impact: found.impact,
                    cover: {
                        path: found.image,
                        alt: found.imageAlt,
                        caption: found.imageCaption || '',
                        x: 50,
                        y: 50
                    },
                    content: found.blocks ? found.blocks.map(b =>
                        b.type === 'heading' ? { type: 'heading', runs: [{ text: b.text }] } :
                        b.type === 'list' ? { type: 'list', ordered: false, items: b.items.map(t => [{ text: t }]) } :
                        { type: 'paragraph', runs: b.parts || [{ text: b.text || '' }] }
                    ) : [],
                    sources: found.sources || []
                }
            };
        }
    });
})();