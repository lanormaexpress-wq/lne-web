-- LOCAL DEVELOPMENT ONLY. Applied by news:setup to its own local Supabase project.
-- This is a migration source: news:setup asks the CLI to generate the migration filename.
begin;
create schema if not exists news_private;
revoke all on schema news_private from public, anon, authenticated;

-- Same protected permission contract used by the existing administrator.
create table if not exists public.admin_user_permissions (
    user_id uuid primary key references auth.users(id) on delete cascade,
    profile text not null default 'custom', permissions jsonb not null default '{}'::jsonb
);
alter table public.admin_user_permissions enable row level security;
revoke all on public.admin_user_permissions from anon;
revoke insert, update, delete on public.admin_user_permissions from authenticated;
grant select on public.admin_user_permissions to authenticated;
create policy news_local_read_own_permissions on public.admin_user_permissions for select to authenticated
    using (user_id = (select auth.uid()));

create function public.news_can(action text) returns boolean language sql stable security invoker set search_path = '' as $$
    select (auth.jwt()->'app_metadata'->>'role' = 'owner') or (
        auth.jwt()->'app_metadata'->>'role' = 'editor' and exists (
            select 1 from public.admin_user_permissions p
            where p.user_id = (select auth.uid()) and p.permissions->action = 'true'::jsonb
        )
    );
$$;
revoke all on function public.news_can(text) from public, anon;
grant execute on function public.news_can(text) to authenticated;

create table public.news_articles (
    id uuid primary key default gen_random_uuid(),
    document jsonb not null,
    title text generated always as (document->>'title') stored,
    slug text generated always as (document->>'slug') stored unique,
    summary text generated always as (document->>'summary') stored,
    category text generated always as (document->>'category') stored,
    author_id uuid not null default auth.uid() references auth.users(id),
    state text not null default 'borrador' check (state in ('borrador','revision','aprobado','publicado')),
    revision integer not null default 1,
    created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
    approved_by uuid references auth.users(id), published_by uuid references auth.users(id), published_at timestamptz,
    constraint news_document_shape check (jsonb_typeof(document) = 'object' and document ?& array['version','title','slug','content','sources'] and document->>'title' is not null and document->>'slug' is not null and document->>'version' = '1'
        and length(document->>'title') between 1 and 240 and document->>'slug' ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
        and length(document->>'slug') <= 140 and document->>'slug' <> 'archivo' and jsonb_typeof(document->'content') = 'array'
        and jsonb_typeof(document->'sources') = 'array' and octet_length(document::text) <= 350000)
);
create index news_articles_updated_idx on public.news_articles(updated_at desc, id desc);
create index news_articles_author_idx on public.news_articles(author_id);
create index news_articles_state_idx on public.news_articles(state, updated_at desc);
create table public.news_assets (
    path text primary key check (path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(png|jpg|webp)$'),
    owner_id uuid not null default auth.uid() references auth.users(id),
    mime text not null check (mime in ('image/png','image/jpeg','image/webp')),
    size integer not null check (size between 1 and 5242880), created_at timestamptz not null default now()
);
create index news_assets_owner_idx on public.news_assets(owner_id);
create table public.news_publications (
    article_id uuid primary key references public.news_articles(id),
    slug text not null unique, document jsonb not null, revision integer not null,
    asset_paths text[] not null default '{}', published_at timestamptz not null
);
create index news_publications_recent_idx on public.news_publications(published_at desc, article_id desc);
create index news_publications_assets_idx on public.news_publications using gin(asset_paths);
alter table public.news_articles enable row level security;
alter table public.news_assets enable row level security;
alter table public.news_publications enable row level security;
revoke all on public.news_articles, public.news_assets from authenticated;
grant select, insert, update on public.news_articles to authenticated;
grant select, insert, delete on public.news_assets to authenticated;
grant select on public.news_publications to anon, authenticated;
revoke all on public.news_articles, public.news_assets from anon;
revoke insert, update, delete on public.news_publications from anon, authenticated;
create policy news_editor_read on public.news_articles for select to authenticated using ((select public.news_can('news_access')));
create policy news_editor_create on public.news_articles for insert to authenticated with check (
    (select public.news_can('news_create')) and author_id = (select auth.uid()) and state = 'borrador');
create policy news_editor_update on public.news_articles for update to authenticated
    using ((select public.news_can('news_access')) and (author_id = (select auth.uid()) or (select public.news_can('news_approve')) or (select public.news_can('news_publish'))))
    with check ((select public.news_can('news_access')) and (author_id = (select auth.uid()) or (select public.news_can('news_approve')) or (select public.news_can('news_publish'))));
create policy news_assets_read on public.news_assets for select to authenticated using ((select public.news_can('news_access')));
create policy news_assets_create on public.news_assets for insert to authenticated with check (
    (select public.news_can('news_edit')) and owner_id = (select auth.uid()) and split_part(path,'/',1) = (select auth.uid())::text);
create policy news_assets_delete on public.news_assets for delete to authenticated using (
    (select public.news_can('news_edit')) and owner_id = (select auth.uid())
    and not exists(select 1 from public.news_publications p where p.asset_paths @> array[path]));
create policy news_published_read on public.news_publications for select to anon, authenticated using (true);

create function news_private.guard_article() returns trigger language plpgsql security invoker set search_path = '' as $$
declare changed boolean; img text;
begin
    if auth.uid() is null then raise exception 'Administrative session required' using errcode = '42501'; end if;
    if TG_OP = 'INSERT' then
        if new.state <> 'borrador' or not public.news_can('news_create') or new.author_id <> auth.uid() then raise exception 'Draft creation denied' using errcode='42501'; end if;
        new.revision := 1; new.created_at := now(); new.updated_at := now(); new.published_at := null; new.approved_by := null; new.published_by := null;
    else
        if new.id <> old.id or new.author_id <> old.author_id or new.created_at <> old.created_at then raise exception 'Immutable article identity'; end if;
        if old.published_at is not null and new.document->>'slug' <> old.document->>'slug' then raise exception 'Published slug is permanent'; end if;
        changed := new.document is distinct from old.document;
        if changed then
            if not public.news_can('news_edit') then raise exception 'Editing denied' using errcode='42501'; end if;
            if new.state <> 'borrador' then raise exception 'Edits must return to draft'; end if;
            new.approved_by := null;
        elsif new.state <> old.state then
            if new.state = 'revision' and old.state = 'borrador' and public.news_can('news_submit') then null;
            elsif new.state = 'aprobado' and old.state = 'revision' and public.news_can('news_approve') then new.approved_by := auth.uid();
            elsif new.state = 'publicado' and old.state = 'aprobado' and public.news_can('news_publish') then new.approved_by := old.approved_by; new.published_by := auth.uid(); new.published_at := now();
            elsif new.state = 'borrador' and public.news_can('news_edit') then new.approved_by := null;
            else raise exception 'Editorial transition denied' using errcode='42501'; end if;
        end if;
        if new.state not in ('aprobado','publicado') then new.approved_by := null; end if;
        if not (new.state = 'publicado' and old.state = 'aprobado') then new.published_at := old.published_at; new.published_by := old.published_by; end if;
        if new.state = old.state and not changed then new.approved_by := old.approved_by; end if;
        new.revision := old.revision + 1; new.updated_at := now();
    end if;
    -- Every asset must be a registered local object; no external image URLs.
    for img in select new.document->'cover'->>'path' where new.document->'cover'->>'path' is not null
        union select b->'image'->>'path' from jsonb_array_elements(new.document->'content') b where b->>'type' = 'image'
    loop
        if img is null or not exists(select 1 from public.news_assets a where a.path = img)
            or not exists(select 1 from storage.objects o where o.bucket_id = 'news-images' and o.name = img) then raise exception 'Unknown local image'; end if;
    end loop;
    if new.state in ('aprobado','publicado') then
        if length(coalesce(new.document->>'summary','')) = 0 or length(coalesce(new.document->>'category','')) = 0
            or length(coalesce(new.document->>'introduction','')) = 0 or length(coalesce(new.document->>'impact','')) = 0
            or length(coalesce(new.document->>'author_name','')) = 0 or length(coalesce(new.document->'cover'->>'alt','')) = 0
            or jsonb_array_length(new.document->'content') = 0 or jsonb_array_length(new.document->'sources') = 0 then raise exception 'Complete the article before approval'; end if;
    end if;
    return new;
end $$;
create trigger news_guard before insert or update on public.news_articles for each row execute function news_private.guard_article();

-- Privileged only to write the public snapshot. Not exposed through PostgREST,
-- not executable by clients, and guarded again by a verified JWT role/permission.
create function news_private.publish_snapshot() returns trigger language plpgsql security definer set search_path = '' as $$
declare assets text[];
begin
    if new.state = 'publicado' and old.state = 'aprobado' then
        if auth.uid() is null or not public.news_can('news_publish') then raise exception 'Publication denied' using errcode='42501'; end if;
        select coalesce(array_agg(distinct p), '{}'::text[]) into assets from (
            select new.document->'cover'->>'path' p union all
            select b->'image'->>'path' from jsonb_array_elements(new.document->'content') b where b->>'type' = 'image'
        ) x where p is not null;
        insert into public.news_publications(article_id,slug,document,revision,asset_paths,published_at)
        values(new.id,new.document->>'slug',new.document,new.revision,assets,new.published_at)
        on conflict(article_id) do update set document=excluded.document, revision=excluded.revision, asset_paths=excluded.asset_paths, published_at=excluded.published_at;
    end if;
    return new;
end $$;
create trigger news_publish after update on public.news_articles for each row execute function news_private.publish_snapshot();
revoke all on function news_private.guard_article(), news_private.publish_snapshot() from public, anon, authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('news-images','news-images',false,5242880,array['image/png','image/jpeg','image/webp'])
on conflict(id) do nothing;
create policy news_storage_public_read on storage.objects for select to anon, authenticated using (
    bucket_id = 'news-images' and exists(select 1 from public.news_publications p where p.asset_paths @> array[name]));
create policy news_storage_editor_read on storage.objects for select to authenticated using (
    bucket_id = 'news-images' and (select public.news_can('news_access')));
create policy news_storage_upload on storage.objects for insert to authenticated with check (
    bucket_id = 'news-images' and (select public.news_can('news_edit')) and (storage.foldername(name))[1] = (select auth.uid())::text);
-- Objects are immutable; replacing an image creates a new UUID, never an upsert.
create policy news_storage_cleanup on storage.objects for delete to authenticated using (
    bucket_id = 'news-images' and (select public.news_can('news_edit')) and (storage.foldername(name))[1] = (select auth.uid())::text
    and not exists(select 1 from public.news_publications p where p.asset_paths @> array[name]));
commit;
