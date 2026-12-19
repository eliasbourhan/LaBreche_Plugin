-- TANDEM — synchro entre les deux téléphones
-- À exécuter une fois dans Supabase (SQL Editor).
-- La table n'est PAS accessible directement : on passe par deux fonctions
-- qui exigent le « code duo » (secret partagé entre Isaac et Justine).

create table if not exists public.tandem_players (
  duo        text not null check (char_length(duo) between 6 and 40),
  player     text not null check (player in ('isaac', 'justine')),
  data       jsonb not null default '{}'::jsonb,
  challenges jsonb not null default '[]'::jsonb,
  feed       jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (duo, player)
);
alter table public.tandem_players enable row level security;
-- aucune policy : l'API publique ne peut ni lire ni écrire la table directement

create or replace function public.tandem_push(p_duo text, p_player text, p_data jsonb, p_challenges jsonb, p_feed jsonb)
returns void language sql security definer set search_path = public as $$
  insert into tandem_players (duo, player, data, challenges, feed, updated_at)
  values (p_duo, p_player, p_data, p_challenges, p_feed, now())
  on conflict (duo, player) do update
    set data = excluded.data, challenges = excluded.challenges, feed = excluded.feed, updated_at = now();
$$;

create or replace function public.tandem_pull(p_duo text, p_player text)
returns setof tandem_players language sql security definer set search_path = public as $$
  select * from tandem_players where duo = p_duo and player = p_player;
$$;

revoke all on function public.tandem_push(text, text, jsonb, jsonb, jsonb) from public;
revoke all on function public.tandem_pull(text, text) from public;
grant execute on function public.tandem_push(text, text, jsonb, jsonb, jsonb) to anon;
grant execute on function public.tandem_pull(text, text) to anon;
