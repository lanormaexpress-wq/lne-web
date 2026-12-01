# Noticias en producción

La aplicación usa el mismo PostgreSQL privado y la misma sesión administrativa que el resto de La Norma Express. Noticias guarda borradores, publicaciones e imágenes en tres tablas independientes del esquema `lne_operational_20261111`. La portada y el archivo consultan solo la tabla de publicaciones.

Aplica `migration/dublyobase-news.sql` en la base de La Norma Express con la cuenta que administra ese esquema. La migración es transaccional y se puede ejecutar de nuevo. Concede acceso únicamente al rol de ejecución existente. El despliegue usa la configuración de Dublyobase del servicio de Coolify.

Después del despliegue, verifica `GET /api/news/public` y el acceso al editor desde `/admin/noticias`. La respuesta del listado es un JSON con `articles` y `total`. Si todavía no hay publicaciones, el listado devuelve cero.

La prueba aislada del ciclo editorial está en `tests/noticias-dublyobase.cjs`. Para ejecutarla, instala `@electric-sql/pglite` fuera del proyecto, indica el módulo con `LNE_NEWS_TEST_PGLITE_MODULE` y ejecuta `node tests/noticias-dublyobase.cjs`. La prueba aplica la misma migración a PostgreSQL embebido sin usar las credenciales del servidor.
