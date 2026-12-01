BEGIN;
CREATE TABLE IF NOT EXISTS lne_operational_20261111.news_articles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), document jsonb NOT NULL,
 slug text NOT NULL UNIQUE, author_id uuid NOT NULL,
 state text NOT NULL DEFAULT 'borrador' CHECK(state IN ('borrador','revision','aprobado','publicado','despublicado','archivado','papelera')),
 revision integer NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(), published_at timestamptz
);
CREATE TABLE IF NOT EXISTS lne_operational_20261111.news_publications (
 article_id uuid PRIMARY KEY REFERENCES lne_operational_20261111.news_articles(id) ON DELETE CASCADE,
 slug text NOT NULL UNIQUE, document jsonb NOT NULL, revision integer NOT NULL,
 published_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS lne_operational_20261111.news_assets (
 path text PRIMARY KEY, owner_id uuid NOT NULL, mime text NOT NULL,
 content bytea NOT NULL CHECK(octet_length(content) BETWEEN 1 AND 5242880)
);
CREATE INDEX IF NOT EXISTS news_articles_state_updated ON lne_operational_20261111.news_articles(state,updated_at DESC);
CREATE INDEX IF NOT EXISTS news_publications_date ON lne_operational_20261111.news_publications(published_at DESC);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['news_articles','news_publications','news_assets'] LOOP
 EXECUTE format('ALTER TABLE lne_operational_20261111.%I ENABLE ROW LEVEL SECURITY',t);
 IF NOT EXISTS(SELECT FROM pg_policies WHERE schemaname='lne_operational_20261111' AND tablename=t AND policyname='lne_admin_runtime_access') THEN
 EXECUTE format('CREATE POLICY lne_admin_runtime_access ON lne_operational_20261111.%I TO lne_admin_runtime USING(true) WITH CHECK(true)',t);
 END IF;
 EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON lne_operational_20261111.%I TO lne_admin_runtime',t);
 END LOOP;
END $$;
-- Add only missing News grants to the existing standard editorial profiles.
UPDATE lne_operational_20261111.admin_user_permissions p SET permissions =
 (CASE WHEN profile='reviewer' THEN '{"news_approve":true,"news_publish":true}'::jsonb ELSE '{}'::jsonb END)
 || '{"news_access":true,"news_create":true,"news_edit":true,"news_submit":true}'::jsonb || p.permissions
WHERE profile IN ('writer','reviewer') AND NOT permissions ? 'news_access';
COMMIT;
