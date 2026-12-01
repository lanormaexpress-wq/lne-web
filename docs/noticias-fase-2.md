# Noticias · Fase 2 · Entrega de desarrollo

> Actualización: existe ahora una [demostración local explícita](noticias-demostracion.md), autorizada para equipos sin Supabase. Se inicia con `npm run demo:noticias`. El arranque de integración real descrito aquí sigue separado y no utiliza una sustitución automática.

Fecha: 2 de noviembre de 2026. Rama: `dev/noticias-fase-1`. Carpeta: `D:\Programación\LNE-Web-noticias`.

## Estado real de la entrega

La aplicación pública, el administrador integrado, el editor, la API de Supabase local y el esquema SQL están implementados. La suite de navegador prueba el flujo completo con un **transporte de Supabase simulado explícitamente**, aislado bajo `tests/`. No se ha verificado persistencia real ni ejecutado el esquema/RLS en PostgreSQL en este equipo.

El diagnóstico encontró que **Docker, un motor Docker en ejecución y Supabase CLI no están disponibles en PATH**. Tampoco existe Docker Desktop en su ubicación habitual. El inventario de proyectos conectados solo contiene el proyecto productivo `lanormaexpress`; no se usó como alternativa. `news:setup` se intentó y terminó al comprobar la ausencia de Docker, antes de crear una base de datos.

También se comprobó WSL: el ejecutable de Windows existe, pero informa que el subsistema no está instalado; no hay una distribución Linux utilizable. La [alternativa nativa oficial](https://supabase.com/docs/guides/local-development/docker-and-native-runtimes) de Supabase es experimental y no soporta Windows. No se instalaron componentes de sistema que puedan requerir privilegios o reinicios.

El servidor normal de Noticias **no carga fixtures ni datos de demostración**. Sin Supabase muestra HTTP 503 y un mensaje explicativo. Este límite es visible en la web y en el acceso administrativo. La vista previa de la fase 1 queda reemplazada por el módulo conectado de esta fase.

## 1. Arquitectura revisada y reutilizada

- SPA de JavaScript convencional, `index.html`, fragmentos `pages/` y router con History API. No se añadió un framework ni un empaquetador.
- Cabecera pública, pie, Roboto, azul marino, fondos claros y acento dorado existentes.
- `admin.html`, su login, sesión compartida, pestañas, estilos y catálogo de permisos. La nueva sección se monta en `#news-section`.
- Los roles de autenticación siguen siendo `owner` y `editor` en `app_metadata`. Los permisos de perfiles siguen el contrato de `admin_user_permissions`, nunca `user_metadata`.
- El backend habitual contiene conexiones y operaciones productivas. **No se importó ni ejecutó `server.js`**. El servidor de desarrollo de Noticias usa módulos nativos de Node y un transporte REST propio hacia una URL loopback validada.
- No se encontraron instrucciones AGENTS aplicables ni carpeta de automatizaciones n8n. No se modificó ninguna automatización ni bot.

En el servidor aislado solo se habilita la pestaña Noticias. Las funciones de normativa, usuarios, conversor y resúmenes conservan su implementación habitual, pero no se conectan a producción ni se simulan como operativas dentro de este servidor. Para cuentas locales iniciales existe un script específico, no una segunda interfaz administrativa.

## 2. Mejoras visuales públicas

- Portada editorial con una destacada amplia y tres filas secundarias: **cuatro noticias distintas en total**.
- Jerarquía por escala y espaciado, líneas divisorias y columnas; se sustituyó la repetición de tarjetas iguales.
- Sin nuevos degradados, iconos decorativos ni sombras de tarjetas.
- Archivo paginado de cuatro publicaciones por página. No elimina noticias antiguas.
- Lectura individual con título, subtítulo, categoría, fecha de Lima, autor, portada y pie de foto, introducción, cuerpo, fuentes, impacto práctico y regreso.
- Conserva negritas, cursivas, listas ordenadas y no ordenadas, enlaces e imágenes interiores.
- Encuadre de portada e imágenes interiores mediante coordenadas de 0 a 100.
- Estados de carga, edición vacía, error de servicio y noticia inexistente. Navegación SPA, historial y acceso directo.
- `noindex,nofollow`, sin canonical productivo ni cambios al sitemap público. Los detalles inexistentes devuelven 404 en la API; la shell local de la SPA devuelve 200 para permitir mostrar la vista de recuperación. No se implementó SEO público de noticias en esta fase.

## 3. Acceso y arranque

Con Node.js disponible:

```powershell
Set-Location 'D:\Programación\LNE-Web-noticias'
npm run news:doctor
npm run dev:noticias
```

- Noticias: `http://127.0.0.1:3100/noticias`.
- Archivo: `http://127.0.0.1:3100/noticias/archivo`.
- Administración: `http://127.0.0.1:3100/admin/noticias` (misma shell y login de `/admin`).

El servidor escucha exclusivamente en `127.0.0.1`. Se puede definir `$env:PORT=3101` si el puerto está ocupado. No necesita instalar nuevas dependencias para arrancar. Ctrl+C detiene únicamente la aplicación; no borra la base de datos.

**No usar `npm start` o `npm run dev` para esta entrega:** conservan el backend habitual y sus conexiones originales.

## 4. Preparar Supabase local cuando estén instaladas las dependencias

1. Instalar Docker Desktop y habilitar su motor de contenedores Linux. Su instalación/configuración puede requerir permisos de administrador, WSL2 y reinicio del equipo; no se realizó durante este encargo.
2. Instalar Supabase CLI en PATH mediante un método oficial de Windows y comprobar `supabase --version`. No se agregó una dependencia npm flotante ni se descargaron herramientas de terceros durante la implementación.
3. Desde la carpeta del módulo, ejecutar:

```powershell
npm run news:doctor
npm run news:setup
npm run news:create-owner
npm run test:news:live
npm run dev:noticias
```

`news:setup` comprueba Docker y CLI, consulta `--help`, crea un proyecto **local independiente** bajo `dev/news-supabase`, y configura:

| Servicio | Puerto |
| --- | --- |
| API Supabase | 55431 |
| PostgreSQL | 55432 |
| Studio | 55433 |
| Correo local | 55434 |
| Shadow DB | 55430 |

La CLI genera el nombre de la migración mediante `supabase migration new news_editorial`; el script copia el SQL de `supabase/news-schema.sql`. Inicia el stack y aplica migraciones pendientes con `migration up --local`. **No ejecuta reset, link, push ni comandos de despliegue.** Se niega a operar si detecta un proyecto remoto vinculado. No sobrescribe una migración ya generada si el SQL cambió: un cambio posterior requiere una migración de evolución.

La configuración Auth desactiva el registro público. `news:create-owner` crea una cuenta exclusivamente local con contraseña aleatoria y la guarda en `.news-local-credentials.json` (archivo privado, ignorado por Git y bloqueado por el servidor). El script no cambia usuarios existentes y no vuelve a crear la cuenta si el archivo ya existe.

`news:setup` escribe únicamente las claves del stack local en `.env.news.local`, conforme a `.env.news.example`. No muestra claves en su salida. Si la versión de CLI instalada ya no entrega `ANON_KEY`/`SERVICE_ROLE_KEY` en `status -o json`, el script se detiene y solicita completar **las claves locales**; nunca consulta un proyecto remoto para resolverlo.

Referencias oficiales consultadas: [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started), [migraciones](https://supabase.com/docs/guides/local-development/database-migrations), [control de Storage](https://supabase.com/docs/guides/storage/security/access-control).

## 5. Crear, editar, revisar y publicar

Con el stack local disponible:

1. Abrir el administrador e ingresar con la cuenta de `.news-local-credentials.json`.
2. Entrar en Noticias y pulsar **Crear noticia**.
3. Completar título, subtítulo, categoría, resumen, autor e introducción. El slug se propone desde el título y puede ajustarse antes de la primera publicación.
4. Escribir en el área de documento. Seleccionar texto para aplicar negrita/cursiva o enlaces. Crear subtítulos, párrafos, viñetas y numeración desde la barra. El pegado convierte HTML a los formatos admitidos.
5. Subir una portada PNG/JPEG/WebP de hasta 5 MB y proporcionar texto alternativo. Ajustar sus dos controles de encuadre. Para imágenes interiores, usar **Imagen en texto**, completar texto alternativo/pie y usar **Subir/Bajar** para colocarlas entre los bloques.
6. Completar impacto práctico y fuentes con nombre y enlace HTTPS. Pulsar **Guardar borrador**.
7. Volver a la bandeja, cerrar o recargar y volver a abrir: el documento se consulta de nuevo desde Supabase. No se usa localStorage como sustituto de persistencia.
8. Usar **Previsualizar** para revisar sin publicar. Si hay cambios sin guardar, las transiciones editoriales quedan deshabilitadas hasta guardarlos.
9. Pulsar **Enviar a revisión → Aprobar → Publicar versión** con los permisos adecuados. La última acción es siempre explícita.
10. Abrir `/noticias`: la publicación aparece entre las cuatro últimas. Las anteriores permanecen en el archivo.

Editar y guardar una noticia publicada genera un nuevo borrador. La versión pública anterior continúa disponible hasta completar otra revisión/aprobación/publicación. El slug queda fijo después de la primera publicación. Si otra sesión cambió la noticia, el guardado se rechaza con conflicto de revisión para evitar sobrescrituras.

No existe todavía una acción de retirar una publicación, borrar noticias ni limpiar imágenes huérfanas. No se añadieron botones de esas acciones. No se elimina contenido de forma automática.

## 6. Roles y permisos

| Perfil | Redactar/guardar | Enviar a revisión | Aprobar | Publicar |
| --- | --- | --- | --- | --- |
| OWNER | Todas | Sí | Sí | Sí |
| Redactor (`editor` + preset `writer`) | Propias | Propias | No | No |
| Revisor (`editor` + preset `reviewer`) | Propias y ajenas | Sí | Sí | Sí |
| Visitante | No | No | No | No |

Claves: `news_access`, `news_create`, `news_edit`, `news_submit`, `news_approve`, `news_publish`. Los presets existentes incorporan las nuevas claves; las cuentas con permisos personalizados no reciben permisos nuevos automáticamente. Los permisos se comprueban en el servidor y nuevamente en RLS/triggers preparados para la base de datos.

Para crear revisores o redactores locales adicionales, un administrador de la instancia local puede crear el usuario desde Studio/Auth, asignar `app_metadata.role = editor` y registrar su preset/permisos en `admin_user_permissions`. `user_metadata` nunca concede permisos. La prueba real automatizada prepara dos cuentas de prueba con estos contratos, usando solo la clave de servicio local.

## 7. Persistencia y seguridad preparadas

- `news_articles`: documento estructurado versionado; ID, título/slug/resumen/categoría generados desde el JSON, autor, estado, revisión, fechas y responsables de aprobación/publicación.
- `news_publications`: instantánea pública independiente, fecha, revisión y rutas de imágenes referenciadas. Los visitantes solo tienen SELECT sobre estas instantáneas.
- `news_assets`: registro de objetos privados, propietario, MIME, tamaño y creación.
- Bucket privado `news-images`, formatos PNG/JPEG/WebP y límite de 5 MB. El navegador comprueba decodificación y 40 megapíxeles; el servidor valida tamaño y firma del formato, sin aceptar SVG/HTML.
- Objetos inmutables con UUID; reemplazar crea otra ruta. Las imágenes de borradores no son públicas. Las imágenes de publicaciones se sirven a través del mismo origen y las políticas permiten leer solo las rutas referenciadas por una publicación.
- El cuerpo no almacena HTML arbitrario: guarda bloques y fragmentos de texto tipados. Servidor y cliente validan el contrato; la publicación crea nodos con `textContent`. Los enlaces admiten HTTPS o rutas internas seguras.
- Las transiciones y la protección de metadatos están en un trigger. Un segundo trigger privado crea la instantánea al publicar. Este último usa `SECURITY DEFINER` solo para esa escritura, con `search_path` vacío, comprobación de usuario/permiso y EXECUTE revocado a clientes.
- Las API de escritura verifican origen, sesión y permisos. No hay CORS abierto. Host restringido a loopback. Cookies HttpOnly/SameSite Strict; contraseñas y refresh tokens no se guardan en el navegador. La API consulta `/auth/v1/user` y permisos protegidos; no confía en un rol enviado por el cliente.
- El API usa la clave pública local y el JWT del usuario para respetar RLS. La clave de servicio se reserva al script de preparación de cuentas y a la prueba real local; nunca se envía al frontend.
- Se rechazan URLs remotas de Supabase, credenciales incluidas en URLs y redirecciones del servicio. No se leen las variables `SUPABASE_*` ni `.env` del backend habitual.
- Se mantienen CSP con `connect-src 'self'`, recursos privados bloqueados y sin service worker en esta vista previa.

## 8. Pruebas y resultados

### Ejecutadas con transporte simulado explícito

`npm run test:noticias` usa el navegador Chrome y Playwright del runtime de Codex; no conecta con una base real. Crea su servidor en un puerto temporal, intercepta y bloquea solicitudes remotas y sustituye solo el transporte de Supabase mediante inyección desde `tests/news-fixture.cjs`.

Verifica:

- Rechazo de destinos productivos/remotos y ausencia de fallback con configuración vacía.
- API privada sin sesión, origen ajeno, archivos sensibles y configuración sin secretos.
- Redactor sin permisos de aprobar/publicar; publicación directa y saltos de estado rechazados por la aplicación.
- PNG válido, rechazo de SVG, imágenes de borrador y noticias no publicadas inaccesibles al visitante en el contrato de prueba.
- Creación, formato real desde la barra, negrita, cursiva, enlaces, subtítulos, listas e imágenes interiores con pie, movimiento y encuadre; guardado/reapertura.
- Previsualización, revisión, aprobación, publicación y edición posterior conservando la instantánea pública anterior.
- Cuatro noticias distintas en portada y acceso a publicaciones anteriores mediante archivo, sin borrados.
- Historial SPA, recarga, móvil, tableta y escritorio: 320, 390, 768, 1024 y 1440 px, en listado/detalle/archivo/administrador.
- Pegado de HTML con scripts, eventos y enlaces ejecutables sin incorporarlos al documento.
- Inicio, Código Civil, Formación y Contratos con fuentes locales.
- Estados vacío y error real por falta de configuración, sin noticias ficticias alternativas.

Informe y capturas: `tests/noticias-output/report-fase2.json`, `desktop-fase2.png`, `movil-fase2.png`, `detalle-fase2.png`, `admin-editor-fase2.png` (salidas ignoradas por Git). Los resultados distinguen expresamente `supabaseRealPersistenceVerified: false`.

### Regresiones existentes ejecutadas

- `tests/admin-phase-3-2-static-test.js`: pasó.
- `tests/linked-publication-static-test.js`: pasó.
- `tests/sitemap-cache.cjs`: pasó con su servidor/fixtures locales.
- `tests/public-seo.cjs`: pasó con sus fixtures locales.
- Comprobaciones de sintaxis de los módulos y `git diff --check`.

Las regresiones que requieren Express usan `NODE_PATH` hacia el `node_modules` del checkout existente `LNE-Web-formacion-overlay-layout`. No se instaló ni actualizó un paquete del proyecto. No se ejecutaron pruebas live de producción.

### Pruebas reales pendientes de infraestructura

`npm run test:news:live` se intentó y terminó con **NO EJECUTADO**, porque faltan las claves y el servicio local. No usa fixtures. Cuando esté disponible, crea cuentas/artículos identificados como prueba en el stack aislado y verifica Auth, persistencia, RLS directo, Storage privado/público, transiciones y snapshot. Conserva sus datos de prueba para poder inspeccionarlos; no borra noticias existentes.

No se han ejecutado la migración en PostgreSQL, los advisors de Supabase, ni una verificación real de las políticas RLS/Storage. Es necesario realizar esas comprobaciones antes de considerar completa la integración de infraestructura. Las pruebas con fixtures no las sustituyen.

Problemas corregidos durante la verificación: una interferencia del bloqueo de service workers de Playwright con iframes sandbox del administrador y una pérdida de listas cuando Chrome anidaba su HTML dentro de párrafos. El bloqueo de workers sigue activo por CSP en la aplicación; se retiró solo la instrumentación conflictiva de Playwright. El editor ahora separa las fronteras de bloques al convertir el documento.

## 9. Archivos principales

Modificados del proyecto existente: `.gitignore`, `package.json`, `router.js`, `admin.html`, `admin.js`, `admin-permission-catalog.js`. Se mantuvieron `server.js`, normativa, resúmenes, SEO, sitemap y automatizaciones.

Noticias: `pages/noticias.html`, `noticias/content.js`, `api-client.js`, `noticias.js`, `noticias.css`, `admin.js`, `admin.css`, `admin-local-auth.js`.

Servidor/integración: `lib/news/config.cjs`, `service.cjs`, `http.cjs`; `scripts/noticias-local.cjs`, `news-doctor.cjs`, `news-setup.cjs`, `news-create-owner.cjs`; `.env.news.example`; `supabase/news-schema.sql`.

Pruebas: `tests/noticias-local.cjs`, `news-fixture.cjs`, `news-live.cjs`. Documentación: este informe y una nota de sustitución en `noticias-fase-1.md`.

## 10. Conservar y reanudar

Conservar el worktree/rama, los volúmenes Docker de `lne-news-local`, `dev/news-supabase` con el historial de migraciones generado, `.env.news.local` y `.news-local-credentials.json`. Los dos últimos son privados y no se deben subir al repositorio. No usar `supabase stop --no-backup`, `db reset`, borrar volúmenes ni regenerar usuarios como forma de arrancar.

Después de reiniciar el equipo: iniciar Docker, ejecutar `npm run news:setup` para comprobar/iniciar el mismo stack sin reset, y después `npm run dev:noticias`. La CLI reutiliza los volúmenes del proyecto local. Las noticias e imágenes viven en Supabase local, no en el proceso Node ni en los archivos de prueba.

No están implementados Telegram, n8n, Gemini, WhatsApp, notificaciones ni despliegues. La futura integración deberá usar la misma validación y crear siempre borradores: `save()` de creación fuerza `borrador` e ignora cualquier estado enviado por el cliente. No se configuró ningún canal automático ni credencial para esos servicios.
