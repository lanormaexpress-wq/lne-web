# Noticias: demostración local sin servicios externos

Esta modalidad fue autorizada expresamente para revisar el diseño y el flujo editorial sin instalar Docker, WSL, Supabase ni otros programas. Sigue en la rama `dev/noticias-fase-1` y reutiliza el administrador, el editor, la API y el transporte simulado de las pruebas.

## Iniciar

En PowerShell:

```powershell
Set-Location 'D:\Programación\LNE-Web-noticias'
npm run demo:noticias
```

No ejecutar `npm install`, `news:setup` ni ningún comando de Supabase para esta demo. Solo necesita el Node.js que ya usa el proyecto.

- Noticias: **http://127.0.0.1:3100/noticias**.
- Administrador: **http://127.0.0.1:3100/admin/noticias**.
- Archivo: **http://127.0.0.1:3100/noticias/archivo**.

Si otro servidor ocupa 3100, detenerlo con Ctrl+C en su terminal. Como alternativa, usar `$env:PORT=3101` antes del comando y abrir ese puerto.

Todas las vistas muestran **MODO DEMOSTRACIÓN — SIN PUBLICACIÓN REAL**. Se incluyen cuatro noticias ficticias iniciales y dos entradas más antiguas para recorrer el archivo. Se conservan los slugs de la primera demo, incluido `/noticias/tramites-lenguaje-cercano`.

## Entrar al administrador

Abrir `/admin/noticias` y pulsar **Entrar en la demostración**. No se necesitan credenciales reales. El botón usa el formulario y el ciclo de sesión ya existentes; las credenciales y los tokens simulados se generan para ese proceso y no se guardan en disco.

Después de reiniciar el servidor puede ser necesario volver a pulsar ese botón. Las noticias e imágenes permanecen guardadas aunque la sesión de demostración haya cambiado.

## Probar una publicación

1. Pulsar **Crear noticia**.
2. Completar título, subtítulo, introducción, categoría, resumen, autor y «¿Qué significa esto para ti?».
3. Escribir en el documento; seleccionar texto y aplicar negritas/cursivas, subtítulos, listas o enlaces con la barra.
4. Subir una portada PNG, JPEG o WebP de hasta 5 MB. Completar texto alternativo y ajustar el encuadre horizontal/vertical. También se pueden insertar imágenes dentro del texto y moverlas arriba/abajo.
5. Añadir al menos una fuente. Para permanecer dentro de la demo puede usarse `/noticias` como dirección y «Referencia interna de demostración» como nombre.
6. Pulsar **Guardar borrador**. Volver a la bandeja o recargar; abrir de nuevo para comprobar título, formato e imagen guardados.
7. Pulsar **Previsualizar**, revisar y cerrar la vista previa.
8. Pulsar **Enviar a revisión → Aprobar → Publicar en demo**.
9. Abrir `/noticias`: la publicación aparece entre las cuatro más recientes y puede abrirse individualmente. Las anteriores siguen en el archivo.

Si se guarda una edición de una noticia publicada, se crea un nuevo borrador y se conserva la última versión pública local hasta una nueva aprobación/publicación. El slug queda fijo tras la primera publicación. Los cambios sin guardar no se conservan; el editor avisa antes de salir.

## Guardado y recuperación

La carpeta privada **`.news-demo/`** contiene:

- `state.json`: noticias, borradores, publicaciones y referencias de imágenes.
- `state.json.bak`: copia del estado anterior a la última escritura.
- `images/`: archivos de imagen locales, sin base64 en el JSON.
- `server.lock`: bloqueo temporal para impedir que dos procesos escriban sobre los mismos datos.

Las escrituras se realizan antes de responder al guardado y el JSON se reemplaza mediante un archivo temporal. Los cambios se conservan entre recargas, sesiones y reinicios de Node. Las imágenes se leen desde disco bajo demanda para reducir memoria.

**Conservar `.news-demo/` completa**. Para detener: Ctrl+C. Para volver a abrir: el mismo `npm run demo:noticias`. No hace falta recrear datos ni cuentas.

La carpeta está ignorada por Git y bloqueada por HTTP. No se modifica Supabase ni se usa localStorage como base de datos de las noticias. Si un archivo está dañado o falta una imagen, el arranque informa del problema y conserva los archivos: no borra ni reemplaza silenciosamente tus noticias por los ejemplos iniciales. Con el servidor detenido se puede recuperar manualmente una copia de seguridad completa. No se añadió un botón de borrado o reinicio de datos.

## Aislamiento

- La demo requiere un comando independiente; no se activa por falta de Supabase ni por una variable de entorno.
- Rechaza `NODE_ENV=production`, indicadores de hosting y cualquier rama distinta de `dev/noticias-fase-1`; tampoco funciona en una carpeta desplegada sin el checkout de desarrollo.
- Escucha exclusivamente en `127.0.0.1`, valida Host y rechaza conexiones no loopback y cabeceras de proxy. Las escrituras exigen origen local correcto.
- Las sesiones usan cookies `news_demo_*` separadas de la integración real. Los tokens conocidos de los tests no conceden acceso a la demo.
- El transporte simulado está dentro del proceso: no hay un servidor Supabase simulado adicional ni llamadas de red a 55431. La URL virtual existe solo para reutilizar el contrato de la API.
- Se eliminan recursos externos de las páginas servidas y la CSP permite únicamente recursos locales. Se usan las fuentes disponibles en el equipo con los respaldos tipográficos del proyecto. Los enlaces externos están bloqueados durante la demostración.
- El sitio público real, sus credenciales y sus servicios no se utilizan. No hay Telegram, n8n, Gemini, notificaciones ni despliegues.

`npm run dev:noticias` mantiene intacto el modo de integración real con Supabase local y sigue mostrando un error si falta ese servicio. `npm start` conserva el backend habitual del proyecto: **no usarlo para esta demostración**. El acceso de demo no existe en esos servidores.

## Pruebas

```powershell
npm run test:news:demo
npm run test:noticias
```

Las pruebas usan el Chrome y Playwright ya disponibles en el runtime de este equipo. No se instalan programas para ejecutarlas. En otra máquina, los tests de navegador necesitan esas herramientas; el funcionamiento de la demo no depende de Playwright.

La prueba de demo usa una carpeta temporal separada y verifica acceso por botón, creación, edición, formato, portada y cambio de imagen, borrador, recuperación tras recarga, previsualización, revisión/aprobación/publicación, lectura pública y recuperación tras reiniciar el servidor. Comprueba bloqueo de producción, separación respecto al arranque real, cero peticiones externas y responsive a 320/390/768/1440 px. Los datos temporales de la prueba se limpian; **no se toca `.news-demo/` del usuario**.

Informe: `tests/noticias-output/report-demo.json`. Capturas: `demo-noticias.png`, `demo-editor.png` y `demo-movil.png`. La suite de fase 2 también se conserva y comprueba permisos, HTML inseguro, archivo e integración del administrador. Las regresiones estáticas de administración y publicación normativa se ejecutaron correctamente.

## Archivos de esta entrega

- `lib/news/simulated-transport.cjs`: transporte antes incluido en el fixture, ahora compartido; `tests/news-fixture.cjs` es un adaptador pequeño para conservar las pruebas.
- `lib/news/demo-guard.cjs`, `demo.cjs`: guardas, credenciales efímeras, ejemplos y persistencia local.
- `scripts/noticias-demo.cjs`: arranque explícito de demo.
- `scripts/noticias-local.cjs`, `lib/news/http.cjs`: señalización offline y sesión de demo, condicionadas al modo explícito.
- `noticias/demo-ui.js`, `demo.css`: aviso, acceso con botón y bloqueo de enlaces externos.
- `tests/noticias-demo.cjs`, `package.json`, `.gitignore` y esta documentación.

Esta modalidad permite probar la interfaz y su flujo editorial. No valida PostgreSQL, RLS ni Storage reales; esa integración sigue preparada para una fase posterior. No se avanzó a ninguna automatización.
