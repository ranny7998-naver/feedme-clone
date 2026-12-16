-- Saved articles: converted articles a signed-in user keeps, owner-only.
create table public.saved_articles (
  id uuid not null default gen_random_uuid() primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The address the user entered, without the #fragment. One row per user and address.
  source_url text not null,
  title text not null default '',
  author text not null default '',
  site text not null default '',
  domain text not null default '',
  word_count integer not null default 0,
  markdown text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, source_url)
);

-- The list shows the newest save first for one user.
create index saved_articles_user_updated_idx
  on public.saved_articles (user_id, updated_at desc);

alter table public.saved_articles enable row level security;

create policy "saved_articles_select_own" on public.saved_articles
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "saved_articles_delete_own" on public.saved_articles
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Users read and delete their rows directly. Writes go through save_article()
-- below so the 200-article limit cannot be bypassed by calling the API directly.
revoke all on public.saved_articles from anon, authenticated;
grant select, delete on public.saved_articles to authenticated;

-- Save an article for the caller. Returns 'created' or 'updated'.
-- Saving an address the caller already saved replaces that row, even at the limit.
create function public.save_article(
  p_source_url text,
  p_title text,
  p_author text,
  p_site text,
  p_domain text,
  p_word_count integer,
  p_markdown text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
  v_count integer;
begin
  if v_user is null then
    raise exception 'not_authenticated';
  end if;
  if coalesce(p_source_url, '') = '' or coalesce(p_markdown, '') = '' then
    raise exception 'invalid_article';
  end if;

  -- Serialize one user's saves so two parallel requests cannot pass the limit together.
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

  update public.saved_articles
     set title = coalesce(p_title, ''),
         author = coalesce(p_author, ''),
         site = coalesce(p_site, ''),
         domain = coalesce(p_domain, ''),
         word_count = coalesce(p_word_count, 0),
         markdown = p_markdown,
         updated_at = now()
   where user_id = v_user and source_url = p_source_url
  returning id into v_id;
  if v_id is not null then
    return 'updated';
  end if;

  select count(*) into v_count from public.saved_articles where user_id = v_user;
  if v_count >= 200 then
    raise exception 'saved_articles_limit';
  end if;

  insert into public.saved_articles
    (user_id, source_url, title, author, site, domain, word_count, markdown)
  values
    (v_user, p_source_url, coalesce(p_title, ''), coalesce(p_author, ''), coalesce(p_site, ''),
     coalesce(p_domain, ''), coalesce(p_word_count, 0), p_markdown);
  return 'created';
end;
$$;

revoke execute on function public.save_article(text, text, text, text, text, integer, text)
  from public, anon;
grant execute on function public.save_article(text, text, text, text, text, integer, text)
  to authenticated;
