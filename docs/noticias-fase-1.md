# Noticias · Fase 1 local

> Documento histórico de la primera entrega. La fase 2 sustituye la fuente simulada por la API de Supabase local. Consultar `noticias-fase-2.md` para los comandos, restricciones y resultados vigentes.

## Abrir la vista previa

Desde PowerShell:

```powershell
Set-Location 'D:\Programación\LNE-Web-noticias'
npm run dev:noticias
```

Abrir **http://127.0.0.1:3100/noticias**. El servidor escucha únicamente en `127.0.0.1`. Para detenerlo, usar Ctrl+C. Si el puerto está ocupado, definir `$env:PORT=3101` antes del comando y abrir el puerto correspondiente. Este arranque usa solo módulos nativos de Node.js, sin instalar dependencias ni configurar `.env`.

**Para esta fase usar `dev:noticias`; `npm start` y `npm run dev` siguen iniciando el backend habitual y pueden conectar con producción.** El backend habitual no se ha ejecutado para esta entrega.

Rama: `dev/noticias-fase-1`, creada desde la copia local de `origin/main` en el commit `48db82c`. No había rama de preproducción en las referencias locales. Se creó un worktree con Git CLI porque el gestor de la app no reconoció como repositorio la carpeta padre `D:\Programación`. No se hizo fetch, push, publicación ni despliegue.

## Análisis previo

- SPA en JavaScript convencional: `index.html` contiene cabecera, pie y asistente persistentes. `router.js` carga fragmentos de `pages/`, ejecuta sus scripts secuencialmente y mantiene el historial del navegador.
- `style.css` define Roboto, azul marino, fondos claros y cabecera responsive. Noticias reutiliza esa shell; su CSS está bajo `.lne-news`. Un ajuste bajo `body:has(.lne-news)` permite envolver el menú existente en pantallas de hasta 420px y deja de aplicarse al salir de Noticias.
- El backend Express se inicia con `node server.js`, carga `.env`, contiene endpoints de escritura y servicios de Supabase/Gemini. El servidor local de Noticias es independiente y no importa ese backend.
- La versión completa del proyecto está en el historial de `origin/main` y en el worktree `LNE-Web-formacion-overlay-layout`; `LNE-Web/main` estaba más atrás. No se tocaron los cambios ni archivos no rastreados de esos checkouts.
- No se encontró una carpeta de automatizaciones n8n en el workspace. No se consultó ni modificó ningún servicio n8n o Telegram.

## Lo implementado

- `/noticias`: cabecera editorial, aviso de demostración, noticia destacada y cuatro tarjetas recientes. La destacada es una de las cuatro historias, no una quinta noticia.
- `/noticias/:slug`: portada, título, categoría, fecha, introducción, subtítulos, párrafos, negritas, listas, enlaces, impacto práctico, fuentes y regreso al listado.
- Cuatro ilustraciones SVG propias y locales. No se solicitan imágenes a proveedores remotos.
- Adaptador `LNENewsRepository` con `list()` y `findBySlug()`, separado del renderizador.
- Bloques tipados de contenido y referencias estructuradas. El renderizador crea nodos DOM con `textContent`, sin insertar HTML editorial arbitrario.
- Historial atrás/adelante, navegación SPA, recarga y acceso directo. Una noticia inexistente muestra una vista de recuperación y devuelve HTTP 404 en el servidor local.
- El enlace Noticias se añade a la cabecera únicamente al servir la vista previa. `index.html` no se modifica.

## Aislamiento

`scripts/noticias-local.cjs` no carga credenciales, variables de `.env`, clientes Supabase, trabajos programados ni el servidor productivo. Solo sirve archivos y la shell local. Las API responden 503; cualquier método distinto de GET/HEAD responde 405. Archivos privados y configuración están bloqueados.

La shell de vista previa omite la carga de legislación dinámica y SEO remoto y no registra service workers. La política CSP limita `connect-src` al origen local, las imágenes a archivos locales/data y bloquea workers. Las páginas son `noindex,nofollow`, sin canonical público ni inclusión en sitemap. El módulo no altera `server.js`, `seo.js`, sitemap, administración, códigos o resúmenes.

El resto de la web puede recorrerse con su contenido estático local. La autenticación, los resúmenes remotos y otras funciones de backend quedan deshabilitados en esta vista previa; no se ha validado un login real ni una publicación real. Las hojas de fuentes e iconos originales pueden usar sus CDN de Google/Cloudflare; no tienen acceso al backend productivo. Las pruebas bloquean también esos CDN.

## Comprobaciones

```powershell
npm run test:noticias
```

El test usa Playwright del runtime local de Codex y Chrome instalado. En otra máquina se pueden indicar `PLAYWRIGHT_MODULE` (ruta al paquete Playwright) y `CHROME_PATH` (ejecutable). Verifica HTTP, API bloqueada, archivos privados, cuatro detalles, navegación SPA, historial, recarga, 404 y ausencia de desbordamiento a 320/390/768/1024/1440px. También abre Inicio, Código Civil, Formación y Contratos. Bloquea las solicitudes externas antes de navegar y registra errores e intentos de escritura. Genera capturas y un informe en `tests/noticias-output/` (ignorado por Git).

Regresiones adicionales existentes, ejecutadas con sus fixtures locales: `admin-phase-3-2-static-test.js`, `linked-publication-static-test.js`, `sitemap-cache.cjs` y `public-seo.cjs`. Las dependencias para esas regresiones se resolvieron desde el `node_modules` del checkout existente mediante `NODE_PATH`, sin instalar ni modificar paquetes. No se ejecutaron pruebas live ni scripts SQL.

## Preparado, todavía sin implementar

Los artículos tienen ID, slug, categoría, fecha, imagen y texto alternativo, introducción, bloques, impacto y fuentes. Una fase posterior podrá sustituir el adaptador local por consultas y añadir validación editorial y metadatos. El renderizador no depende del proveedor de almacenamiento.

**No están implementados:** tablas o migraciones, Storage, editor administrativo, estados de borrador/revisión/aprobación/publicación, automatizaciones Telegram/n8n/Gemini, SEO público de noticias ni despliegue. No se añadieron estados ficticios que pudieran confundirse con un flujo real. Las fuentes están vacías porque las cuatro historias son inventadas.

## Archivos

Modificados: `router.js` (resolución y navegación de Noticias), `package.json` (dos comandos locales), `.gitignore` (salidas de prueba).

Creados: `pages/noticias.html`, `noticias/demo-data.js`, `noticias/noticias.js`, `noticias/noticias.css`, cuatro SVG en `noticias/imagenes/`, `scripts/noticias-local.cjs`, `tests/noticias-local.cjs` y este documento.
