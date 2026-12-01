BEGIN;
SET LOCAL search_path = lne_operational_20261111, pg_catalog;

CREATE TABLE IF NOT EXISTS news_articles (
    id uuid PRIMARY KEY,
    author_id uuid NOT NULL,
    slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]{1,140}$'),
    document jsonb NOT NULL,
    state text NOT NULL DEFAULT 'borrador'
        CHECK (state IN ('borrador','revision','aprobado','publicado','despublicado','archivado','papelera')),
    revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    published_at timestamptz,
    history jsonb NOT NULL DEFAULT '[]'::jsonb
);
CREATE TABLE IF NOT EXISTS news_publications (
    article_id uuid PRIMARY KEY REFERENCES news_articles(id) ON DELETE CASCADE,
    slug text NOT NULL UNIQUE,
    document jsonb NOT NULL,
    revision integer NOT NULL,
    published_at timestamptz NOT NULL,
    asset_paths text[] NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS news_publication_order ON news_publications (published_at DESC,article_id DESC);
CREATE INDEX IF NOT EXISTS news_publication_assets ON news_publications USING gin (asset_paths);
CREATE TABLE IF NOT EXISTS news_assets (
    path text PRIMARY KEY,
    owner_id uuid NOT NULL,
    mime text NOT NULL CHECK (mime IN ('image/png','image/jpeg','image/webp')),
    content bytea NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 5242880)
);

ALTER TABLE news_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE news_publications ENABLE ROW LEVEL SECURITY;
ALTER TABLE news_assets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS lne_news_runtime ON news_articles;
DROP POLICY IF EXISTS lne_news_runtime ON news_publications;
DROP POLICY IF EXISTS lne_news_runtime ON news_assets;
CREATE POLICY lne_news_runtime ON news_articles TO lne_admin_runtime USING (true) WITH CHECK (true);
CREATE POLICY lne_news_runtime ON news_publications TO lne_admin_runtime USING (true) WITH CHECK (true);
CREATE POLICY lne_news_runtime ON news_assets TO lne_admin_runtime USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE, DELETE ON news_articles, news_publications TO lne_admin_runtime;
GRANT SELECT, INSERT ON news_assets TO lne_admin_runtime;
COMMIT;
