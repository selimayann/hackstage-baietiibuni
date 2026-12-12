-- WAVEZ - tabelele pentru varianta VECHE cu Supabase (aplicația folosește acum backend-ul nostru, vezi hardware/README.md)
-- Ruleaza in Supabase: SQL Editor -> New query -> Paste -> Run
--
-- Securitate (issue #59): cheia anon e publică (stă în firmware și se poate citi de pe placă), deci:
--   - anon NU poate citi gate_events (fan_name = date personale);
--   - anon poate doar insera, și doar evenimente valide, pe porțile cunoscute;
--   - numele se citesc doar de personal (JWT cu role = 'staff'), publicul vede doar agregate, fără nume.

create table if not exists gate_events (
  id         bigserial primary key,
  created_at timestamptz not null default now(),
  fan_id     int,
  fan_name   text,
  event      text not null check (event in ('intrat', 'iesit', 'trecere_fara_scanare')),
  gate       text not null,
  zone       text
);

create table if not exists crowd_counts (
  id         bigserial primary key,
  created_at timestamptz not null default now(),
  zone       text,
  passes     int check (passes >= 0)
);

alter table gate_events  enable row level security;
alter table crowd_counts enable row level security;

-- Plăcile (cheia anon) pot doar să adauge, cu formatul fix din firmware.
-- fan_id și zone le completează serverul, nu placa.
create policy "placa insert gate" on gate_events for insert to anon with check (
  event in ('intrat', 'iesit', 'trecere_fara_scanare')
  and gate in ('Poarta 1', 'Iesirea principala')
  and char_length(coalesce(fan_name, '')) between 1 and 40
  and (event <> 'trecere_fara_scanare' or fan_name = 'necunoscut')
  and fan_id is null
  and zone is null
);

-- Numele fanilor: doar personalul (JWT cu role = 'staff').
create policy "personal read gate" on gate_events for select to authenticated
  using (auth.jwt() ->> 'role' = 'staff');

-- crowd_counts are doar cifre, fără nume: citirea publică e permisă, insert-ul doar cu valori valide.
create policy "placa insert crowd" on crowd_counts for insert to anon with check (passes >= 0 and zone is not null);
create policy "public read crowd"  on crowd_counts for select to anon using (true);

-- Pentru afișaje publice: doar agregate, fără nume.
create or replace view gate_totals with (security_invoker = false) as
  select gate, event, count(*) as total
  from gate_events
  group by gate, event;
grant select on gate_totals to anon;

-- Aplicatia primeste evenimentele in timp real (doar cine are drept de citire le vede)
alter publication supabase_realtime add table gate_events;
alter publication supabase_realtime add table crowd_counts;
