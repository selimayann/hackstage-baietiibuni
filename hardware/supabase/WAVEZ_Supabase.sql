-- =====================================================================================================
-- WAVEZ pe Supabase: toată baza aplicației (Owner: Petru, hardware/supabase/)
-- =====================================================================================================
--
-- Ce e: schema completă a bazei WAVEZ (cele 23 de tabele din backend/app/core/db.py), pentru un proiect
-- Supabase. Supabase e PostgreSQL, deci backend-ul FastAPI merge pe el fără nicio linie de cod schimbată:
-- se pune doar DATABASE_URL (vezi „Cum se leagă” mai jos).
--
-- Partea 1 (tabelele) e generată din metadata SQLAlchemy din db.py, coloană cu coloană, cu aceleași nume de
-- indexuri. De aceea `create_all()` și `migrate()` din backend găsesc totul la locul lui și nu mai adaugă nimic.
-- Dacă Ayan adaugă o coloană în db.py, backend-ul o pune singur la pornire (migrate), deci fișierul ăsta nu
-- trebuie ținut la zi pentru ca aplicația să meargă; se regenerează doar ca documentație.
--
-- Partea 2: legăturile care lipsesc din db.py (chei străine în plus, toate ON DELETE SET NULL, ca să nu
--           blocheze niciodată o ștergere).
-- Partea 3: indexuri pentru întrebările pe care aplicația le pune des.
-- Partea 4: securitate. Supabase publică automat schema `public` prin API-ul REST (PostgREST), cu cheia
--           publică `anon`. Fără RLS, oricine cu cheia ar citi parolele (hash), sesiunile și locațiile.
--           Aici RLS e pornit pe toate tabelele și NU există nicio policy pentru `anon` / `authenticated`:
--           prin REST nu se vede nimic. Backend-ul se leagă ca `postgres` (proprietarul tabelelor), care
--           trece de RLS, deci aplicația vede tot, iar verificarea accesului rămâne în backend
--           (părintele își vede doar copiii, organizatorul doar agregate, fiecare fan doar istoricul lui).
-- Partea 5: schema `wavez_stats`, cu view-uri agregate pentru organizator și pentru demo (solduri, cine e
--           în festival acum, intrări pe oră, vânzări). Schema nu e publicată prin REST.
--
-- Cum se rulează: Supabase → SQL Editor → lipești tot fișierul → Run. Se poate rula de mai multe ori
-- (IF NOT EXISTS peste tot), nu șterge nimic.
--
-- Cum se leagă aplicația (o face Ayan, în pagina Render, nu în repo):
--   Supabase → Project Settings → Database → Connection string → „Transaction pooler” (portul 6543) sau
--   „Session pooler” (5432). Valoarea merge în DATABASE_URL. `normalize_url()` din db.py transformă singur
--   `postgresql://` în `postgresql+psycopg://`. Parola bazei NU se scrie în repo, în issue-uri sau în commit-uri.
--
-- Datele vechi (conturi, comenzi, bilete) nu se mută singure: pg_dump --data-only din baza Render, apoi
-- restaurare în Supabase, apoi blocul „după import” de la final (resetează contoarele SERIAL).
--
-- Conturile demo (ioana, mama, andrei, lena, artist, organizator @wavez.demo) le creează backend-ul la
-- pornire, cu parola din DEMO_PASSWORD. Aici nu se pun parole.
-- =====================================================================================================

BEGIN;

-- -----------------------------------------------------------------------------------------------------
-- Partea 1: tabelele (identice cu backend/app/core/db.py)
-- -----------------------------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS bus_positions (
	run_id VARCHAR(60) NOT NULL,
	lat FLOAT NOT NULL,
	lng FLOAT NOT NULL,
	heading FLOAT,
	speed FLOAT,
	at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (run_id)
);

CREATE TABLE IF NOT EXISTS bus_seats (
	run_id VARCHAR(60) NOT NULL,
	seat VARCHAR(8) NOT NULL,
	ticket_code VARCHAR(16),
	user_id INTEGER,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (run_id, seat)
);
CREATE INDEX IF NOT EXISTS ix_bus_seats_ticket_code ON bus_seats (ticket_code);

CREATE TABLE IF NOT EXISTS carts (
	id VARCHAR(32) NOT NULL,
	data JSON NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS docs (
	collection VARCHAR(60) NOT NULL,
	key VARCHAR(120) NOT NULL,
	data JSON NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (collection, key)
);

CREATE TABLE IF NOT EXISTS friend_groups (
	id SERIAL NOT NULL,
	name VARCHAR(40) NOT NULL,
	code VARCHAR(12) NOT NULL,
	owner_id INTEGER,
	meet_zone VARCHAR(60),
	meet_lat FLOAT,
	meet_lng FLOAT,
	meet_note VARCHAR(120),
	meet_by INTEGER,
	meet_at TIMESTAMP WITH TIME ZONE,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	UNIQUE (code)
);

CREATE TABLE IF NOT EXISTS meta (
	key VARCHAR(40) NOT NULL,
	value VARCHAR(255) NOT NULL,
	PRIMARY KEY (key)
);

CREATE TABLE IF NOT EXISTS otp_codes (
	email VARCHAR(254) NOT NULL,
	code_hash VARCHAR(64) NOT NULL,
	expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
	sent_at TIMESTAMP WITH TIME ZONE NOT NULL,
	attempts INTEGER NOT NULL,
	PRIMARY KEY (email)
);

CREATE TABLE IF NOT EXISTS stock (
	sku VARCHAR(60) NOT NULL,
	qty INTEGER NOT NULL,
	PRIMARY KEY (sku)
);

CREATE TABLE IF NOT EXISTS users (
	id SERIAL NOT NULL,
	email VARCHAR(254) NOT NULL,
	password_hash VARCHAR(255) NOT NULL,
	first_name VARCHAR(60) NOT NULL,
	last_name VARCHAR(60) NOT NULL,
	phone VARCHAR(20),
	verified BOOLEAN NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	role VARCHAR(20) DEFAULT 'fan' NOT NULL,
	artist_slug VARCHAR(60),
	birth_date VARCHAR(10),
	language VARCHAR(8) DEFAULT 'ro' NOT NULL,
	country VARCHAR(2),
	PRIMARY KEY (id),
	UNIQUE (email)
);

CREATE TABLE IF NOT EXISTS discounts (
	code VARCHAR(16) NOT NULL,
	user_id INTEGER NOT NULL,
	round INTEGER NOT NULL,
	percent INTEGER NOT NULL,
	reason VARCHAR(200),
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
	used_at TIMESTAMP WITH TIME ZONE,
	used_order VARCHAR(32),
	PRIMARY KEY (code),
	CONSTRAINT uq_discounts_user_round UNIQUE (user_id, round),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_discounts_user_id ON discounts (user_id);

CREATE TABLE IF NOT EXISTS family_invites (
	code VARCHAR(12) NOT NULL,
	parent_id INTEGER NOT NULL,
	expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (code),
	FOREIGN KEY(parent_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_family_invites_parent_id ON family_invites (parent_id);

CREATE TABLE IF NOT EXISTS family_links (
	parent_id INTEGER NOT NULL,
	child_id INTEGER NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (parent_id, child_id),
	FOREIGN KEY(parent_id) REFERENCES users (id) ON DELETE CASCADE,
	FOREIGN KEY(child_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_family_links_child_id ON family_links (child_id);

CREATE TABLE IF NOT EXISTS gate_events (
	id SERIAL NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	user_id INTEGER,
	fan_name VARCHAR(80) NOT NULL,
	event VARCHAR(30) NOT NULL,
	gate VARCHAR(60) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ix_gate_events_created_at ON gate_events (created_at);
CREATE INDEX IF NOT EXISTS ix_gate_events_user_id ON gate_events (user_id);

CREATE TABLE IF NOT EXISTS group_members (
	group_id INTEGER NOT NULL,
	user_id INTEGER NOT NULL,
	joined_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (group_id, user_id),
	FOREIGN KEY(group_id) REFERENCES friend_groups (id) ON DELETE CASCADE,
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_group_members_user_id ON group_members (user_id);

CREATE TABLE IF NOT EXISTS locations (
	user_id INTEGER NOT NULL,
	sharing BOOLEAN NOT NULL,
	lat FLOAT,
	lng FLOAT,
	accuracy FLOAT,
	zone VARCHAR(60),
	source VARCHAR(12),
	label VARCHAR(80),
	seen_at TIMESTAMP WITH TIME ZONE,
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (user_id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notifications (
	id SERIAL NOT NULL,
	user_id INTEGER NOT NULL,
	kind VARCHAR(20) NOT NULL,
	title VARCHAR(160) NOT NULL,
	body TEXT NOT NULL,
	link VARCHAR(200),
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	read BOOLEAN NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_notifications_user_id ON notifications (user_id);

CREATE TABLE IF NOT EXISTS orders (
	number VARCHAR(32) NOT NULL,
	user_id INTEGER,
	email VARCHAR(254) NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	grand_total FLOAT NOT NULL,
	data JSON NOT NULL,
	PRIMARY KEY (number),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ix_orders_email ON orders (email);
CREATE INDEX IF NOT EXISTS ix_orders_user_id ON orders (user_id);

CREATE TABLE IF NOT EXISTS points_ledger (
	id SERIAL NOT NULL,
	user_id INTEGER NOT NULL,
	reason VARCHAR(20) NOT NULL,
	amount INTEGER NOT NULL,
	description VARCHAR(200) NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	once_key VARCHAR(60),
	PRIMARY KEY (id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_points_ledger_user_id ON points_ledger (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_points_ledger_once_key ON points_ledger (once_key);

CREATE TABLE IF NOT EXISTS sessions (
	token_hash VARCHAR(64) NOT NULL,
	user_id INTEGER NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (token_hash),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_sessions_user_id ON sessions (user_id);

CREATE TABLE IF NOT EXISTS subscriptions (
	user_id INTEGER NOT NULL,
	artist_slug VARCHAR(60) NOT NULL,
	tier_id VARCHAR(40) NOT NULL,
	since TIMESTAMP WITH TIME ZONE NOT NULL,
	active BOOLEAN NOT NULL,
	PRIMARY KEY (user_id, artist_slug),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_subscriptions_artist_slug ON subscriptions (artist_slug);

CREATE TABLE IF NOT EXISTS wallet_tx (
	id SERIAL NOT NULL,
	user_id INTEGER NOT NULL,
	type VARCHAR(20) NOT NULL,
	amount FLOAT NOT NULL,
	description VARCHAR(200) NOT NULL,
	vendor VARCHAR(80),
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_wallet_tx_user_id ON wallet_tx (user_id);

CREATE TABLE IF NOT EXISTS wristbands (
	user_id INTEGER NOT NULL,
	display_name VARCHAR(60) NOT NULL,
	name_key VARCHAR(60) NOT NULL,
	ble_id INTEGER NOT NULL,
	rfid_uid VARCHAR(32),
	PRIMARY KEY (user_id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE,
	UNIQUE (name_key),
	UNIQUE (ble_id)
);

CREATE TABLE IF NOT EXISTS tickets (
	code VARCHAR(16) NOT NULL,
	order_number VARCHAR(32) NOT NULL,
	sku VARCHAR(60) NOT NULL,
	status VARCHAR(20) NOT NULL,
	holder_name VARCHAR(120),
	valid_on VARCHAR(60),
	checked_in_at VARCHAR(40),
	assigned_to INTEGER,
	run_id VARCHAR(60),
	seat VARCHAR(8),
	PRIMARY KEY (code),
	FOREIGN KEY(order_number) REFERENCES orders (number) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_tickets_order_number ON tickets (order_number);


-- -----------------------------------------------------------------------------------------------------
-- Partea 2: legăturile în plus (coloane care țin un cont, dar în db.py n-au cheie străină)
-- -----------------------------------------------------------------------------------------------------
-- Toate sunt ON DELETE SET NULL: ștergerea unui cont (de exemplu un șofer, app/core/staff.py) nu e blocată,
-- doar golește referința. Lipsesc intenționat, pentru că aplicația le scrie în altă tranzacție, înaintea
-- rândului la care ar trimite: bus_seats.ticket_code (locul se ia înainte de bilet) și
-- discounts.used_order (reducerea se marchează înainte de comandă).

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_tickets_assigned_to') THEN
    ALTER TABLE tickets ADD CONSTRAINT fk_tickets_assigned_to
      FOREIGN KEY (assigned_to) REFERENCES users (id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_friend_groups_owner_id') THEN
    ALTER TABLE friend_groups ADD CONSTRAINT fk_friend_groups_owner_id
      FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_friend_groups_meet_by') THEN
    ALTER TABLE friend_groups ADD CONSTRAINT fk_friend_groups_meet_by
      FOREIGN KEY (meet_by) REFERENCES users (id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_bus_seats_user_id') THEN
    ALTER TABLE bus_seats ADD CONSTRAINT fk_bus_seats_user_id
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL;
  END IF;
END $$;

-- -----------------------------------------------------------------------------------------------------
-- Partea 3: indexuri pentru întrebările dese (numele încep cu wz_, ca să nu se ciocnească cu ix_ din db.py)
-- -----------------------------------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS wz_tickets_assigned_to   ON tickets (assigned_to) WHERE assigned_to IS NOT NULL;  -- biletele date copilului
CREATE INDEX IF NOT EXISTS wz_tickets_run_id        ON tickets (run_id) WHERE run_id IS NOT NULL;            -- biletele de autobuz pe cursă
CREATE INDEX IF NOT EXISTS wz_tickets_sku           ON tickets (sku);                                       -- vânzări pe tip de bilet
CREATE INDEX IF NOT EXISTS wz_notifications_unread  ON notifications (user_id, created_at DESC) WHERE NOT read;
CREATE INDEX IF NOT EXISTS wz_gate_events_user_time ON gate_events (user_id, created_at DESC);              -- ultima trecere a copilului
CREATE INDEX IF NOT EXISTS wz_gate_events_gate_time ON gate_events (gate, created_at);                      -- intrări pe poartă și oră
CREATE INDEX IF NOT EXISTS wz_wallet_tx_user_time   ON wallet_tx (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS wz_points_user_time      ON points_ledger (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS wz_locations_sharing     ON locations (zone) WHERE sharing;                      -- cine e în ce zonă
CREATE INDEX IF NOT EXISTS wz_sessions_expires_at   ON sessions (expires_at);                               -- curățarea sesiunilor vechi
CREATE INDEX IF NOT EXISTS wz_orders_created_at     ON orders (created_at);
CREATE INDEX IF NOT EXISTS wz_docs_updated_at       ON docs (collection, updated_at DESC);
CREATE INDEX IF NOT EXISTS wz_users_role            ON users (role) WHERE role <> 'fan';

-- -----------------------------------------------------------------------------------------------------
-- Partea 4: securitate (RLS pe tot, nimic deschis prin REST)
-- -----------------------------------------------------------------------------------------------------

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'users', 'otp_codes', 'sessions', 'carts', 'orders', 'tickets', 'stock', 'meta', 'docs', 'notifications',
    'family_links', 'family_invites', 'wristbands', 'gate_events', 'wallet_tx', 'points_ledger', 'subscriptions',
    'locations', 'friend_groups', 'group_members', 'discounts', 'bus_positions', 'bus_seats'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    -- rolurile API din Supabase; pe un PostgreSQL simplu nu există, deci blocul le sare
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE format('REVOKE ALL ON public.%I FROM authenticated', t);
    END IF;
  END LOOP;
END $$;

-- Tabelele create mai târziu de backend (o coloană sau un tabel nou în db.py) nu primesc drepturi pentru API.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM authenticated;
  END IF;
END $$;

-- -----------------------------------------------------------------------------------------------------
-- Partea 5: wavez_stats, view-uri agregate (doar pentru SQL Editor / organizator; nu sunt publicate prin REST)
-- -----------------------------------------------------------------------------------------------------

CREATE SCHEMA IF NOT EXISTS wavez_stats;
REVOKE ALL ON SCHEMA wavez_stats FROM PUBLIC;

-- Soldul portofelului (bani SIMULAȚI) și punctele, pe cont.
CREATE OR REPLACE VIEW wavez_stats.balances AS
SELECT u.id AS user_id, u.first_name, u.last_name, u.role,
       COALESCE(w.balance, 0) AS wallet_balance,
       COALESCE(p.points, 0)  AS points
FROM users u
LEFT JOIN (SELECT user_id, SUM(amount) AS balance FROM wallet_tx GROUP BY user_id) w ON w.user_id = u.id
LEFT JOIN (SELECT user_id, SUM(amount) AS points FROM points_ledger GROUP BY user_id) p ON p.user_id = u.id;

-- Ultima trecere prin poartă a fiecărui cont cu brățară: e în festival dacă ultimul eveniment e „intrat”.
CREATE OR REPLACE VIEW wavez_stats.inside_now AS
SELECT DISTINCT ON (g.user_id)
       g.user_id, w.display_name, g.event AS last_event, g.gate, g.created_at AS at,
       (g.event = 'intrat') AS inside
FROM gate_events g
JOIN wristbands w ON w.user_id = g.user_id
WHERE g.user_id IS NOT NULL AND g.event IN ('intrat', 'iesit')
ORDER BY g.user_id, g.created_at DESC;

-- Intrări, ieșiri și treceri fără scanare, pe poartă și pe oră (ce vede organizatorul).
CREATE OR REPLACE VIEW wavez_stats.gate_hourly AS
SELECT gate, date_trunc('hour', created_at) AS hour,
       COUNT(*) FILTER (WHERE event = 'intrat')               AS entries,
       COUNT(*) FILTER (WHERE event = 'iesit')                AS exits,
       COUNT(*) FILTER (WHERE event = 'trecere_fara_scanare') AS unscanned
FROM gate_events
GROUP BY gate, date_trunc('hour', created_at);

-- Copiii fiecărui părinte, cu ultima trecere prin poartă și locul împărțit (exact ce vede părintele în app).
CREATE OR REPLACE VIEW wavez_stats.family_overview AS
SELECT f.parent_id, pu.first_name AS parent, f.child_id, cu.first_name AS child,
       i.last_event, i.gate, i.at AS gate_at,
       CASE WHEN l.sharing THEN l.zone END    AS zone,
       CASE WHEN l.sharing THEN l.seen_at END AS seen_at
FROM family_links f
JOIN users pu ON pu.id = f.parent_id
JOIN users cu ON cu.id = f.child_id
LEFT JOIN wavez_stats.inside_now i ON i.user_id = f.child_id
LEFT JOIN locations l ON l.user_id = f.child_id;

-- Bilete pe tip: vândute, validate la intrare, anulate, plus stocul rămas.
CREATE OR REPLACE VIEW wavez_stats.ticket_sales AS
SELECT t.sku,
       COUNT(*) FILTER (WHERE t.status <> 'cancelled')        AS sold,
       COUNT(*) FILTER (WHERE t.checked_in_at IS NOT NULL)    AS checked_in,
       COUNT(*) FILTER (WHERE t.status = 'cancelled')         AS cancelled,
       s.qty AS stock_left
FROM tickets t
LEFT JOIN stock s ON s.sku = t.sku
GROUP BY t.sku, s.qty;

-- Comenzi și încasări (SIMULATE) pe zi.
CREATE OR REPLACE VIEW wavez_stats.orders_daily AS
SELECT date_trunc('day', created_at) AS day, COUNT(*) AS orders, ROUND(SUM(grand_total)::numeric, 2) AS revenue
FROM orders
GROUP BY date_trunc('day', created_at);

-- Câți fani are fiecare artist, pe abonament.
CREATE OR REPLACE VIEW wavez_stats.artist_fans AS
SELECT artist_slug, tier_id, COUNT(*) FILTER (WHERE active) AS active_fans, COUNT(*) AS all_time
FROM subscriptions
GROUP BY artist_slug, tier_id;

-- Grupurile de prieteni: membrii, câți își împart locul și unde s-au dat întâlnire.
CREATE OR REPLACE VIEW wavez_stats.groups AS
SELECT g.id, g.name, g.code, o.first_name AS owner, g.meet_zone, g.meet_at,
       COUNT(m.user_id) AS members,
       COUNT(m.user_id) FILTER (WHERE l.sharing) AS sharing_location
FROM friend_groups g
LEFT JOIN users o ON o.id = g.owner_id
LEFT JOIN group_members m ON m.group_id = g.id
LEFT JOIN locations l ON l.user_id = m.user_id
GROUP BY g.id, o.first_name;

-- Ocuparea curselor de autobuz: locuri numerotate luate și ultima poziție.
CREATE OR REPLACE VIEW wavez_stats.bus_runs AS
SELECT s.run_id, COUNT(*) AS seats_taken, p.lat, p.lng, p.speed, p.at AS position_at
FROM bus_seats s
LEFT JOIN bus_positions p ON p.run_id = s.run_id
GROUP BY s.run_id, p.lat, p.lng, p.speed, p.at;

-- Reducerile date de Helios: câte pe rundă și câte folosite.
CREATE OR REPLACE VIEW wavez_stats.discount_rounds AS
SELECT round, COUNT(*) AS given, COUNT(used_at) AS used, ROUND(AVG(percent), 1) AS avg_percent
FROM discounts
GROUP BY round;

COMMIT;

-- =====================================================================================================
-- După import (doar dacă ai adus date cu pg_dump --data-only): contoarele SERIAL pornesc de după ultimul id.
-- =====================================================================================================
-- SELECT setval(pg_get_serial_sequence('users', 'id'),         COALESCE(MAX(id), 1)) FROM users;
-- SELECT setval(pg_get_serial_sequence('notifications', 'id'), COALESCE(MAX(id), 1)) FROM notifications;
-- SELECT setval(pg_get_serial_sequence('gate_events', 'id'),   COALESCE(MAX(id), 1)) FROM gate_events;
-- SELECT setval(pg_get_serial_sequence('wallet_tx', 'id'),     COALESCE(MAX(id), 1)) FROM wallet_tx;
-- SELECT setval(pg_get_serial_sequence('points_ledger', 'id'), COALESCE(MAX(id), 1)) FROM points_ledger;
-- SELECT setval(pg_get_serial_sequence('friend_groups', 'id'), COALESCE(MAX(id), 1)) FROM friend_groups;
--
-- Exemple:
--   SELECT * FROM wavez_stats.inside_now WHERE inside;          -- cine e în festival acum
--   SELECT * FROM wavez_stats.gate_hourly ORDER BY hour DESC;   -- fluxul la porți
--   SELECT * FROM wavez_stats.family_overview;                  -- părinte → copii
