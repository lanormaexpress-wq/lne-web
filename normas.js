(function () {
    const normas = [
        {
            id: 'constitucion',
            slug: 'constitucion',
            url: '/legislacion/constitucion',
            legacyPaths: ['/constitucion.html', '/constitucion'],
            title: 'Constitución Política del Perú 1993',
            documentHeading: 'Constitución Política<br>del Perú',
            menuLabel: 'Constitución Política',
            icon: 'fa-landmark',
            featured: true,
            featuredOrder: 1,
            status: 'ready',
            category: 'Otras normas',
            aliases: ['Constitución', 'Carta Magna', 'Constitución de 1993'],
            contentScript: '/constitucion.js?v=4',
            dataVariables: ['Constitucion'],
            introduction: `Nacida tras el autogolpe de 1992 liderado por Alberto Fujimori, la Constitución de 1993 fue
                    redactada por un Congreso Constituyente Democrático y ratificada vía referéndum. Este texto instauró
                    una economía social de mercado, reforzó el Poder Ejecutivo y creó la Defensoría del Pueblo,
                    reemplazando a la carta de 1979.

                    Su promulgación es el capítulo más reciente de una historia republicana marcada por la inestabilidad
                    jurídica. En dos siglos, el Perú ha sido regido por un total de 12 constituciones nacionales: 1823,
                    1826, 1828, 1834, 1839, 1856, 1860, 1867, 1920, 1933, 1979 y 1993. A este listado se suma una
                    experiencia excepcional: la Constitución de la Confederación Perú-Boliviana de 1837 (Pacto de
                    Tacna), un audaz proyecto de integración supranacional que unió brevemente a ambos países,
                    completando el complejo panorama constitucional peruano.`,
            image: {
                src: 'assets/imagenes/portada-consti.webp',
                alt: 'Portada Constitución',
                className: 'intro-portada-consti'
            },
            homeCard: {
                title: 'Constitución',
                description: 'Base del Estado, garantía de derechos y expresión de la soberanía del pueblo.',
                image: 'assets/imagenes/icono-consti.png',
                imageAlt: 'Icono Constitución'
            },
            searchTerms: 'constitucion de 1993',
            searchBadge: { className: 'badge-const', label: 'Constitución' }
        },
        {
            id: 'civil',
            slug: 'codigo-civil',
            url: '/legislacion/codigo-civil',
            legacyPaths: ['/civil.html', '/civil'],
            title: 'Código Civil del Perú',
            documentHeading: 'Código Civil',
            menuLabel: 'Código Civil',
            icon: 'fa-book-open',
            featured: true,
            featuredOrder: 2,
            status: 'ready',
            category: 'Códigos',
            aliases: ['Código Civil', 'Civil', 'Decreto Legislativo 295'],
            contentScript: '/civil.js?v=4',
            dataVariables: ['CodigoCivil', 'Civil'],
            introduction: `El Código Civil peruano vigente, aprobado mediante Decreto Legislativo N.º 295, fue promulgado en
                    1984 y entró en vigencia el 14 de noviembre de ese mismo año,
                    reemplazando al Código Civil de 1936. Este cuerpo normativo regula las principales relaciones
                    jurídicas de la vida privada, desde la persona, la familia y las sucesiones,
                    hasta los derechos reales, las obligaciones, los contratos, la prescripción, los registros públicos
                    y el derecho internacional privado. Su importancia radica en que
                    organiza jurídicamente gran parte de la vida cotidiana de las personas, estableciendo reglas sobre
                    la capacidad, la propiedad, los vínculos familiares, la herencia,
                    los actos jurídicos y las relaciones patrimoniales. Aunque conserva una estructura clásica propia
                    del Derecho Civil, ha sido modificado progresivamente para responder a
                    nuevas realidades sociales y jurídicas, manteniéndose como una de las bases esenciales del
                    ordenamiento jurídico peruano y como punto de referencia para comprender cómo
                    el Derecho regula la convivencia entre particulares.`,
            image: {
                src: 'assets/imagenes/portada-civil.webp',
                alt: 'Portada Código Civil',
                className: 'intro-portada-civil'
            },
            homeCard: {
                title: 'Derecho Civil',
                description: 'La ley regula la convivencia y protege la dignidad de la persona.',
                image: 'assets/imagenes/icono-civil.png',
                imageAlt: 'Icono Civil'
            },
            searchTerms: 'codigo civil de 1984',
            searchBadge: { className: 'badge-civil', label: 'Cód. Civil' }
        },
        {
            id: 'penal',
            slug: 'codigo-penal',
            url: '/legislacion/codigo-penal',
            legacyPaths: ['/penal.html', '/penal'],
            title: 'Código Penal del Perú',
            documentHeading: 'Código Penal',
            menuLabel: 'Código Penal',
            icon: 'fa-scale-balanced',
            featured: true,
            featuredOrder: 3,
            status: 'ready',
            category: 'Códigos',
            aliases: ['Código Penal', 'Penal', 'Decreto Legislativo 635'],
            contentScript: '/penal.js?v=4',
            dataVariables: ['CodigoPenal'],
            introduction: `El Código Penal peruano vigente, aprobado mediante Decreto Legislativo N.º
                    635 en 1991, constituye el principal instrumento normativo del Estado para
                    definir los delitos, establecer las penas y orientar la respuesta jurídica frente a
                    las conductas que afectan bienes jurídicos fundamentales como la vida, la
                    libertad, el patrimonio, la seguridad pública y la administración pública. Su
                    origen responde a la necesidad de modernizar la legislación penal peruana y
                    superar los límites del Código Penal de 1924, incorporando una estructura más
                    acorde con los principios de legalidad, culpabilidad, proporcionalidad y mínima
                    intervención del Derecho Penal. A lo largo de los años, este cuerpo normativo
                    ha sido objeto de múltiples reformas, reflejo de los cambios sociales, políticos y
                    criminales del país, especialmente frente a fenómenos como la corrupción, la
                    criminalidad organizada, la violencia y los delitos económicos. Por ello, el
                    Código Penal no solo representa un catálogo de sanciones, sino también una
                    expresión del poder punitivo del Estado y de los límites que este debe respetar
                    en una sociedad democrática.`,
            image: {
                src: 'assets/imagenes/portada-penal.webp',
                alt: 'Portada Código Penal',
                className: 'intro-portada'
            },
            homeCard: {
                title: 'Derecho Penal',
                description: 'Sin justicia no hay orden, y sin ley no hay justicia.',
                image: 'assets/imagenes/icono-penal.png',
                imageAlt: 'Icono Penal'
            },
            searchTerms: 'codigo penal de 1991',
            searchBadge: { className: 'badge-penal', label: 'Cód. Penal' }
        },
        {
            id: 'procesal-civil',
            slug: 'codigo-procesal-civil',
            url: '/legislacion/codigo-procesal-civil',
            title: 'Código Procesal Civil',
            menuLabel: 'Código Procesal Civil',
            icon: 'fa-gavel',
            featured: true,
            featuredOrder: 4,
            status: 'ready',
            category: 'Procesal',
            aliases: ['Procesal Civil', 'CPC', 'Decreto Legislativo 768'],
            contentScript: '/codigo-procesal-civil.js?v=1',
            dataVariables: ['CodigoLegal'],
            introduction: 'El Código Procesal Civil peruano, aprobado mediante Decreto Legislativo N.° 768 en 1992 y vigente desde el 28 de julio de 1993, constituye la principal norma que regula el desarrollo de los procesos judiciales en materia civil en el Perú. Este cuerpo normativo establece las reglas que deben seguir los jueces, las partes y los demás sujetos procesales para resolver conflictos de intereses o eliminar incertidumbres con relevancia jurídica. Regula aspectos esenciales como la competencia, la representación procesal, los actos procesales, la demanda, la contestación, los medios probatorios, las medidas cautelares, los recursos impugnatorios y la ejecución de las decisiones judiciales. Asimismo, incorpora principios fundamentales como el derecho a la tutela jurisdiccional efectiva, el debido proceso, la igualdad de las partes, la inmediación, la concentración y la economía procesal. Su importancia radica en garantizar que las controversias civiles sean resueltas mediante procedimientos ordenados y respetuosos de los derechos de las partes, proporcionando los mecanismos necesarios para hacer efectiva la protección de los derechos reconocidos por el ordenamiento jurídico peruano.',
            image: {
                src: 'assets/imagenes/Procesal Civil.webp',
                alt: 'Portada del Código Procesal Civil',
                className: 'intro-portada'
            }
        },
        {
            id: 'procesal-penal',
            slug: 'codigo-procesal-penal',
            url: '/legislacion/codigo-procesal-penal',
            title: 'Código Procesal Penal',
            menuLabel: 'Código Procesal Penal',
            icon: 'fa-gavel',
            featured: true,
            featuredOrder: 5,
            status: 'ready',
            category: 'Procesal',
            aliases: ['Procesal Penal', 'CPP', 'Decreto Legislativo 957'],
            contentScript: '/codigo-procesal-penal.js?v=1',
            dataVariables: ['CodigoProcesalPenal'],
            introduction: 'El Código Procesal Penal peruano, aprobado mediante Decreto Legislativo N.° 957 en el año 2004, constituye la principal norma que regula el desarrollo del proceso penal en el Perú. Su aplicación fue implementándose progresivamente en el territorio nacional con la finalidad de establecer un sistema procesal de carácter acusatorio, oral y garantista. Este cuerpo normativo regula las actuaciones que deben seguir el Ministerio Público, el Poder Judicial, la Policía Nacional, la defensa y los demás sujetos que intervienen en un proceso penal, desde las primeras diligencias de investigación hasta la etapa de juzgamiento y ejecución. Asimismo, establece los derechos y garantías del imputado, de la víctima y de las demás partes procesales, incorporando principios como la presunción de inocencia, el derecho de defensa, la contradicción, la oralidad, la inmediación y el debido proceso. Su importancia radica en establecer un procedimiento destinado a investigar los hechos delictivos, determinar responsabilidades y garantizar que la actuación del Estado se desarrolle respetando los derechos fundamentales y las reglas propias de un proceso penal justo.',
            image: {
                src: 'assets/imagenes/Procesal Penal.webp',
                alt: 'Portada del Código Procesal Penal',
                className: 'intro-portada'
            }
        },
        {
            id: 'procesal-constitucional',
            slug: 'codigo-procesal-constitucional',
            url: '/legislacion/codigo-procesal-constitucional',
            title: 'Código Procesal Constitucional',
            displayTitle: 'Nuevo Código Procesal Constitucional',
            menuLabel: 'Código Procesal Constitucional',
            icon: 'fa-building-columns',
            featured: true,
            featuredOrder: 6,
            status: 'ready',
            category: 'Procesal',
            aliases: ['Procesal Constitucional', 'CPConst', 'Ley 31307'],
            contentScript: '/codigo-procesal-constitucional.js?v=1',
            dataVariables: ['CodigoProcesalConstitucional'],
            introduction: 'El Nuevo Código Procesal Constitucional peruano, aprobado mediante Ley N.° 31307, fue publicado en 2021 y entró en vigencia el 24 de julio de ese mismo año, reemplazando al Código Procesal Constitucional regulado por la Ley N.° 28237. Este cuerpo normativo regula los procesos constitucionales destinados a proteger los derechos fundamentales y asegurar la supremacía de la Constitución, comprendiendo el hábeas corpus, amparo, hábeas data, cumplimiento, inconstitucionalidad, acción popular y los conflictos de competencia. Su importancia radica en establecer las reglas que deben seguir los jueces, el Tribunal Constitucional y las partes para obtener una tutela rápida y efectiva frente a amenazas o vulneraciones de derechos constitucionales. Asimismo, incorpora principios como la dirección judicial del proceso, la economía, la inmediación, la socialización y la gratuidad en determinados supuestos. De esta manera, constituye una herramienta esencial para garantizar la vigencia efectiva de los derechos reconocidos por la Constitución y los tratados de derechos humanos, así como la fuerza normativa y supremacía del orden constitucional peruano.',
            image: {
                src: 'assets/imagenes/Procesal Constitucional.webp',
                alt: 'Portada del Nuevo Código Procesal Constitucional',
                className: 'intro-portada'
            }
        },
        {
            id: 'tributario',
            slug: 'codigo-tributario',
            url: '/legislacion/codigo-tributario',
            title: 'Texto Único Ordenado del Código Tributario aprobado por Decreto Supremo N.º 133-2013-EF',
            displayTitle: 'Código Tributario',
            documentHeading: false,
            documentTitle: 'CÓDIGO TRIBUTARIO<br>DECRETO SUPREMO N.° 133-2013-EF',
            hideEmbeddedDocumentHeader: true,
            menuLabel: 'Código Tributario',
            icon: 'fa-receipt',
            featured: false,
            status: 'ready',
            category: 'Tributario y administrativo',
            aliases: ['Tributario', 'Código Tributario', 'Decreto Supremo 133-2013-EF'],
            contentScript: '/codigo-tributario.js?v=1',
            dataVariables: ['CodigoTributario'],
            introduction: 'El Código Tributario peruano, cuyo Texto Único Ordenado fue aprobado mediante el Decreto Supremo N.° 133-2013-EF en 2013, reúne y sistematiza las principales reglas que regulan la relación entre la Administración Tributaria y los contribuyentes. Su finalidad es establecer un marco general para la aplicación de los tributos en el país, determinando tanto las facultades de las entidades encargadas de su administración como los derechos y obligaciones de las personas sujetas al cumplimiento tributario. La norma desarrolla aspectos esenciales como la obligación tributaria, la deuda y sus formas de extinción, los plazos de prescripción, las facultades de fiscalización y recaudación de la Administración, así como los procedimientos que pueden iniciar los contribuyentes frente a una decisión administrativa. También regula las infracciones y sanciones tributarias, los procedimientos de reclamación y apelación y otras reglas fundamentales para el funcionamiento del sistema tributario peruano.',
            introductionEmphasis: ['Código Tributario peruano', 'Decreto Supremo N.° 133-2013-EF en 2013'],
            image: {
                src: 'assets/imagenes/Codigo Tributario.webp',
                alt: 'Portada del Código Tributario',
                className: 'intro-portada-codigo-tributario'
            }
        },
        {
            id: 'ley-27444',
            slug: 'ley-27444',
            url: '/legislacion/ley-27444',
            title: 'Ley N.º 27444 Ley del Procedimiento Administrativo General',
            displayTitle: 'Ley del Procedimiento Administrativo General',
            documentHeading: false,
            documentTitle: 'TEXTO ÚNICO ORDENADO<br>DE LA LEY N.° 27444<br>LEY DEL PROCEDIMIENTO ADMINISTRATIVO GENERAL',
            menuLabel: 'Ley N.º 27444',
            icon: 'fa-file-lines',
            featured: false,
            status: 'ready',
            category: 'Tributario y administrativo',
            aliases: ['Ley 27444', 'Procedimiento Administrativo General', 'LPAG'],
            contentScript: '/ley-27444.js?v=1',
            dataVariables: ['Ley27444'],
            introduction: 'La Ley N.° 27444, Ley del Procedimiento Administrativo General, fue promulgada en abril de 2001 con la finalidad de sistematizar y modernizar las reglas que rigen la actuación de la Administración Pública peruana. Su aparición respondió a la necesidad de establecer un marco común aplicable a las entidades estatales, evitando que la relación entre la Administración y los ciudadanos dependiera exclusivamente de procedimientos dispersos o particulares. La norma regula los actos administrativos, el procedimiento administrativo, los derechos y deberes de los administrados, las competencias de las autoridades, los recursos administrativos, la potestad sancionadora y otros aspectos vinculados con la actuación estatal. Además, consagra principios fundamentales como legalidad, debido procedimiento, razonabilidad, imparcialidad, informalismo y presunción de veracidad, que orientan la actuación administrativa.',
            image: {
                src: 'assets/imagenes/Ley 27444.webp',
                alt: 'Portada de la Ley N.º 27444',
                className: 'intro-portada-ley27444'
            }
        },
        {
            id: 'decreto-legislativo-728',
            slug: 'decreto-legislativo-728',
            url: '/legislacion/decreto-legislativo-728',
            title: 'TUO del Decreto Legislativo N.º 728 Ley de Productividad y Competitividad Laboral',
            displayTitle: 'Ley de Productividad y Competitividad Laboral',
            documentHeading: false,
            documentTitle: 'TEXTO ÚNICO ORDENADO<br>DEL DECRETO LEGISLATIVO N.° 728<br>LEY DE PRODUCTIVIDAD Y COMPETITIVIDAD LABORAL',
            menuLabel: 'D. Leg. N.º 728',
            icon: 'fa-briefcase',
            featured: false,
            status: 'ready',
            category: 'Laboral',
            aliases: ['Decreto Legislativo 728', 'Productividad y Competitividad Laboral', 'LPCL'],
            contentScript: '/decreto-legislativo-728.js?v=1',
            dataVariables: ['DecretoLegislativoN728LeyProductividad'],
            introduction: 'El Decreto Legislativo N.° 728, conocido inicialmente como Ley de Fomento del Empleo, fue aprobado en 1991, durante un periodo de reformas económicas orientadas a la inversión privada y flexibilización del mercado laboral peruano. Su creación respondió a la necesidad de establecer un marco más formal para las relaciones laborales del sector privado, promoviendo la generación de empleo, la productividad y la capacitación de los trabajadores. La norma reguló aspectos esenciales del vínculo laboral, como la contratación, el período de prueba, la suspensión y extinción del contrato de trabajo, las causas de despido y determinados mecanismos de formación laboral. Con el paso del tiempo, su contenido fue modificado y reorganizado, siendo una de sus principales expresiones actuales el Texto Único Ordenado de la Ley de Productividad y Competitividad Laboral.',
            image: {
                src: 'assets/imagenes/Dec. Leg. 728.webp',
                alt: 'Portada del Decreto Legislativo N.º 728',
                className: 'intro-portada-n728'
            }
        },
        {
            id: 'ley-29571',
            slug: 'ley-29571',
            url: '/legislacion/ley-29571',
            title: 'Ley N.º 29571 Código de Protección y Defensa del Consumidor',
            displayTitle: 'Código de Protección y Defensa del Consumidor',
            documentHeading: 'Código de Protección y Defensa del Consumidor<br>Ley N.º 29571',
            menuLabel: 'Ley N.º 29571',
            icon: 'fa-cart-shopping',
            featured: false,
            status: 'ready',
            category: 'Civil y comercial',
            aliases: ['Ley 29571', 'Código del Consumidor', 'Protección al Consumidor'],
            contentScript: '/ley-29571.js?v=1',
            dataVariables: ['Ley29571'],
            introduction: 'La Ley N.° 29571, Código de Protección y Defensa del Consumidor, fue promulgada en 2010 en un contexto de expansión del mercado peruano, crecimiento del consumo y mayor diversidad de bienes y servicios ofrecidos a la población. Su creación respondió a la necesidad de contar con una regulación integral que fortaleciera la protección de los consumidores frente a la desigualdad de información y de poder existente respecto de los proveedores. La norma establece los principales derechos de los consumidores y las obligaciones que deben cumplir quienes ofrecen productos o servicios en el mercado. Regula materias como el deber de información, la idoneidad de los productos y servicios, la publicidad, los métodos comerciales, los servicios financieros, la protección frente a cláusulas abusivas y los mecanismos de solución de controversias.',
            image: {
                src: 'assets/imagenes/Ley 29571.webp',
                alt: 'Portada de la Ley N.º 29571',
                className: 'intro-portada-ley29571'
            }
        },
        {
            id: 'decreto-legislativo-1034',
            slug: 'decreto-legislativo-1034',
            url: '/legislacion/decreto-legislativo-1034',
            title: 'Decreto Legislativo N.º 1034 – Ley de Represión de Conductas Anticompetitivas',
            menuLabel: 'D. Leg. N.º 1034',
            icon: 'fa-chart-line',
            featured: false,
            status: 'preparing',
            category: 'Civil y comercial',
            aliases: ['Decreto Legislativo 1034', 'Conductas Anticompetitivas']
        },
        {
            id: 'decreto-legislativo-1044',
            slug: 'decreto-legislativo-1044',
            url: '/legislacion/decreto-legislativo-1044',
            title: 'Decreto Legislativo N.º 1044 – Ley de Represión de la Competencia Desleal',
            menuLabel: 'D. Leg. N.º 1044',
            icon: 'fa-scale-balanced',
            featured: false,
            status: 'preparing',
            category: 'Civil y comercial',
            aliases: ['Decreto Legislativo 1044', 'Competencia Desleal']
        },
        {
            id: 'decreto-legislativo-1106',
            slug: 'decreto-legislativo-1106',
            url: '/legislacion/decreto-legislativo-1106',
            title: 'Decreto Legislativo N.º 1106 – Lucha Eficaz contra el Lavado de Activos y otros delitos relacionados',
            menuLabel: 'D. Leg. N.º 1106',
            icon: 'fa-shield-halved',
            featured: false,
            status: 'preparing',
            category: 'Penal',
            aliases: ['Decreto Legislativo 1106', 'Lavado de Activos']
        },
        {
            id: 'ley-29497',
            slug: 'ley-29497',
            url: '/legislacion/ley-29497',
            title: 'Ley N.º 29497 – Nueva Ley Procesal del Trabajo',
            menuLabel: 'Ley N.º 29497',
            icon: 'fa-scale-balanced',
            featured: false,
            status: 'preparing',
            category: 'Procesal',
            aliases: ['Ley 29497', 'Nueva Ley Procesal del Trabajo', 'NLPT']
        },
        {
            id: 'comercio',
            slug: 'codigo-de-comercio',
            url: '/legislacion/codigo-de-comercio',
            title: 'Código de Comercio',
            menuLabel: 'Código de Comercio',
            icon: 'fa-store',
            featured: false,
            status: 'preparing',
            category: 'Códigos',
            aliases: ['Comercio']
        },
        {
            id: 'ninos-adolescentes',
            slug: 'codigo-de-los-ninos-y-adolescentes',
            url: '/legislacion/codigo-de-los-ninos-y-adolescentes',
            title: 'Código de los Niños y Adolescentes',
            menuLabel: 'Código de los Niños y Adolescentes',
            icon: 'fa-children',
            featured: false,
            status: 'preparing',
            category: 'Niñez y familia',
            aliases: ['Niños y Adolescentes', 'Código de la Niñez']
        },
        {
            id: 'ejecucion-penal',
            slug: 'codigo-de-ejecucion-penal',
            url: '/legislacion/codigo-de-ejecucion-penal',
            title: 'Código de Ejecución Penal',
            menuLabel: 'Código de Ejecución Penal',
            icon: 'fa-lock',
            featured: false,
            status: 'preparing',
            category: 'Penal',
            aliases: ['Ejecución Penal']
        },
        {
            id: 'responsabilidad-penal-adolescentes',
            slug: 'codigo-de-responsabilidad-penal-de-adolescentes',
            url: '/legislacion/codigo-de-responsabilidad-penal-de-adolescentes',
            title: 'Código de Responsabilidad Penal de Adolescentes',
            menuLabel: 'Código de Responsabilidad Penal de Adolescentes',
            icon: 'fa-user-shield',
            featured: false,
            status: 'preparing',
            category: 'Penal',
            aliases: ['Responsabilidad Penal de Adolescentes']
        },
        {
            id: 'ley-26887',
            slug: 'ley-26887',
            url: '/legislacion/ley-26887',
            title: 'Ley N.º 26887 – Ley General de Sociedades',
            menuLabel: 'Ley N.º 26887',
            icon: 'fa-building',
            featured: false,
            status: 'preparing',
            category: 'Civil y comercial',
            aliases: ['Ley 26887', 'Ley General de Sociedades', 'LGS']
        },
        {
            id: 'ley-28611',
            slug: 'ley-28611',
            url: '/legislacion/ley-28611',
            title: 'Ley N.º 28611 – Ley General del Ambiente',
            menuLabel: 'Ley N.º 28611',
            icon: 'fa-leaf',
            featured: false,
            status: 'preparing',
            category: 'Otras normas',
            aliases: ['Ley 28611', 'Ley General del Ambiente']
        },
        {
            id: 'ley-29783',
            slug: 'ley-29783',
            url: '/legislacion/ley-29783',
            title: 'Ley N.º 29783 – Ley de Seguridad y Salud en el Trabajo',
            menuLabel: 'Ley N.º 29783',
            icon: 'fa-helmet-safety',
            featured: false,
            status: 'preparing',
            category: 'Laboral',
            aliases: ['Ley 29783', 'Seguridad y Salud en el Trabajo', 'SST']
        },
        {
            id: 'ley-27809',
            slug: 'ley-27809',
            url: '/legislacion/ley-27809',
            title: 'Ley N.º 27809 – Ley General del Sistema Concursal',
            menuLabel: 'Ley N.º 27809',
            icon: 'fa-building-columns',
            featured: false,
            status: 'preparing',
            category: 'Civil y comercial',
            aliases: ['Ley 27809', 'Ley General del Sistema Concursal']
        },
        {
            id: 'ley-27972',
            slug: 'ley-27972',
            url: '/legislacion/ley-27972',
            title: 'Ley N.º 27972 – Ley Orgánica de Municipalidades',
            menuLabel: 'Ley N.º 27972',
            icon: 'fa-city',
            featured: false,
            status: 'preparing',
            category: 'Otras normas',
            aliases: ['Ley 27972', 'Ley Orgánica de Municipalidades', 'Municipalidades']
        }
    ];

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = normas;
        return;
    }

    const dataCache = Object.create(null);

    function normalizePath(pathName) {
        const cleanPath = String(pathName || '/')
            .split('?')[0]
            .split('#')[0]
            .replace(/\/+$/, '');
        return cleanPath || '/';
    }

    function getById(id) {
        return normas.find(norma => norma.id === id) || null;
    }

    function getByPath(pathName) {
        const normalizedPath = normalizePath(pathName).toLowerCase();
        return normas.find(norma => {
            if (norma.url.toLowerCase() === normalizedPath) return true;
            return (norma.legacyPaths || []).some(path => path.toLowerCase() === normalizedPath);
        }) || null;
    }

    function captureData(norma) {
        if (!norma) return undefined;
        if (dataCache[norma.id]) return dataCache[norma.id];

        for (const variableName of norma.dataVariables || []) {
            if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(variableName)) continue;

            const bridge = document.createElement('script');
            bridge.textContent = `window.__lneNormaDataBridge = typeof ${variableName} !== 'undefined' ? ${variableName} : undefined;`;
            document.head.appendChild(bridge);
            bridge.remove();

            if (window.__lneNormaDataBridge) {
                dataCache[norma.id] = window.__lneNormaDataBridge;
                delete window.__lneNormaDataBridge;
                return dataCache[norma.id];
            }

            delete window.__lneNormaDataBridge;
        }

        return undefined;
    }

    window.LNENormas = Object.freeze({
        all: normas,
        getById,
        getByPath,
        captureData,
        normalizePath
    });
})();
