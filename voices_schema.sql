-- 「使った人の声」（感想欄）用テーブル定義（Supabase / PostgreSQL）
-- Supabase の SQL Editor でこのファイルの内容を実行してテーブルを作成する。
-- アプリ側は SUPABASE_URL / SUPABASE_SERVICE_KEY（service_role キー）で
-- PostgREST 経由で読み書きするため、RLS は有効化したうえで
-- service_role のみ通す前提（service_role は RLS をバイパスする）。

create table if not exists public.voices (
    id          bigint generated always as identity primary key,
    tool        text        not null,               -- novel/poetry/tanka/haiku/senryu/comments/consult/other
    rating      int         null check (rating between 1 and 5),
    name        text        not null default '匿名のユーザー',
    comment     text        not null,
    visibility  text        not null default 'public'
                check (visibility in ('public', 'private')),
    status      text        not null default 'pending'
                check (status in ('pending', 'held', 'approved', 'hidden')),
    created_at  timestamptz not null default now()
);

create index if not exists voices_public_idx
    on public.voices (status, visibility, created_at desc);

alter table public.voices enable row level security;
-- ポリシーは作らない（anon / authenticated からは直接アクセス不可。
-- 投稿・閲覧はすべてサーバ側 API が service_role キーで行う）。
