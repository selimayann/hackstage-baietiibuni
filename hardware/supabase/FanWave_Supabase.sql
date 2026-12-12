-- FanWave - tabelele pentru demo
-- Ruleaza in Supabase: SQL Editor -> New query -> Paste -> Run

create table if not exists gate_events (
  id         bigserial primary key,
  created_at timestamptz not null default now(),
  fan_id     int,
  fan_name   text,
  event      text,      -- intrat / iesit / semnal_pierdut / semnal_revenit
  gate       text,
  zone       text
);

create table if not exists crowd_counts (
  id         bigserial primary key,
  created_at timestamptz not null default now(),
  zone       text,
  passes     int
);

alter table gate_events  enable row level security;
alter table crowd_counts enable row level security;

-- DOAR PENTRU DEMO: placile pot scrie, aplicatia poate citi.
create policy "demo insert gate"  on gate_events  for insert to anon with check (true);
create policy "demo read gate"    on gate_events  for select to anon using (true);
create policy "demo insert crowd" on crowd_counts for insert to anon with check (true);
create policy "demo read crowd"   on crowd_counts for select to anon using (true);

-- Aplicatia primeste evenimentele in timp real
alter publication supabase_realtime add table gate_events;
alter publication supabase_realtime add table crowd_counts;
