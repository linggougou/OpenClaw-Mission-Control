create extension if not exists pgcrypto;
create extension if not exists vector;

create table if not exists entities (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id text not null,
  label text not null,
  summary text,
  metadata jsonb not null default '{}'::jsonb,
  last_indexed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (entity_type, entity_id)
);

create table if not exists relations (
  id uuid primary key default gen_random_uuid(),
  subject_entity_uid uuid not null references entities(id) on delete cascade,
  predicate text not null,
  object_entity_uid uuid references entities(id) on delete cascade,
  object_literal text,
  weight numeric(5,4) not null default 1,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (object_entity_uid is not null or object_literal is not null)
);

create table if not exists open_loops (
  id uuid primary key default gen_random_uuid(),
  loop_key text not null unique,
  scope_entity_uid uuid not null references entities(id) on delete cascade,
  title text not null,
  status text not null check (status in ('open', 'watch', 'blocked')),
  tone text not null,
  owner text not null,
  updated_at timestamptz not null,
  next_action text not null,
  related_entities jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists episodes (
  id uuid primary key default gen_random_uuid(),
  episode_key text not null unique,
  scope_entity_uid uuid not null references entities(id) on delete cascade,
  kind text not null check (kind in ('session', 'decision', 'incident', 'fix', 'handoff', 'approval')),
  title text not null,
  summary text not null,
  tone text not null,
  source_layer text not null default 'episodic',
  occurred_at timestamptz not null,
  related_entities jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists episode_chunks (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references episodes(id) on delete cascade,
  chunk_index integer not null,
  body text not null,
  token_count integer,
  embedding vector(1536),
  created_at timestamptz not null default now(),
  unique (episode_id, chunk_index)
);

create table if not exists facts (
  id uuid primary key default gen_random_uuid(),
  fact_key text not null unique,
  scope_entity_uid uuid not null references entities(id) on delete cascade,
  title text not null,
  summary text not null,
  confidence numeric(5,4) not null check (confidence >= 0 and confidence <= 1),
  source_layer text not null default 'semantic',
  updated_at timestamptz not null,
  related_entities jsonb not null default '[]'::jsonb,
  embedding vector(1536),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists artifacts (
  id uuid primary key default gen_random_uuid(),
  artifact_key text not null unique,
  scope_entity_uid uuid references entities(id) on delete cascade,
  title text not null,
  summary text not null,
  storage_uri text not null,
  media_type text,
  updated_at timestamptz not null,
  related_entities jsonb not null default '[]'::jsonb,
  embedding vector(1536),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists recall_events (
  id uuid primary key default gen_random_uuid(),
  recall_key text not null unique,
  scope_entity_uid uuid references entities(id) on delete set null,
  title text not null,
  summary text not null,
  selected_count integer not null default 0,
  query text not null,
  status text not null default 'connected',
  ranking_factors jsonb not null default '[]'::jsonb,
  context_pack jsonb not null default '{}'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists recall_items (
  id uuid primary key default gen_random_uuid(),
  recall_event_id uuid not null references recall_events(id) on delete cascade,
  rank integer not null,
  suppressed boolean not null default false,
  item_id text not null,
  item_type text not null,
  title text not null,
  summary text not null,
  score numeric(5,4) not null check (score >= 0 and score <= 1),
  layer text not null,
  source_label text not null,
  updated_at timestamptz not null,
  related_entities jsonb not null default '[]'::jsonb,
  action_target text,
  metadata jsonb not null default '{}'::jsonb
);

create table if not exists ingestion_events (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  event_type text not null,
  source text not null,
  scope_entity_uid uuid references entities(id) on delete set null,
  scope_entity_type text not null,
  scope_entity_id text not null,
  scope_label text not null,
  title text not null,
  summary text not null,
  occurred_at timestamptz not null,
  related_entities jsonb not null default '[]'::jsonb,
  tags jsonb not null default '[]'::jsonb,
  payload jsonb not null default '{}'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists ingestion_compactions (
  id uuid primary key default gen_random_uuid(),
  ingestion_event_uid uuid not null unique references ingestion_events(id) on delete cascade,
  event_key text not null unique,
  status text not null check (status in ('compacted', 'skipped')),
  episode_key text,
  fact_key text,
  relation_count integer not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  compacted_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists memory_promotions (
  id uuid primary key default gen_random_uuid(),
  promotion_key text not null unique,
  target_type text not null,
  target_id text not null,
  decision text not null check (decision in ('pending', 'approved', 'rejected')),
  comment text,
  provenance jsonb not null default '{}'::jsonb,
  decided_by text,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists review_records (
  id uuid primary key default gen_random_uuid(),
  review_id text not null unique,
  task_id text not null,
  lane text not null,
  review_level text not null check (review_level in ('L1', 'L2', 'L3')),
  rubric_id text not null,
  status text not null check (status in ('requested', 'completed')),
  source text not null check (source in ('openclaw', 'mission_control', 'manual')),
  request jsonb not null,
  scorecard jsonb,
  verdict jsonb,
  verdict_markdown text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_entities_scope on entities(entity_type, entity_id);
create index if not exists idx_relations_subject on relations(subject_entity_uid, predicate);
create index if not exists idx_relations_object on relations(object_entity_uid);
create index if not exists idx_open_loops_scope on open_loops(scope_entity_uid, updated_at desc);
create index if not exists idx_open_loops_status on open_loops(status, updated_at desc);
create index if not exists idx_episodes_scope on episodes(scope_entity_uid, occurred_at desc);
create index if not exists idx_episodes_ingestion_event_key
  on episodes ((metadata ->> 'ingestionEventKey'))
  where metadata ? 'ingestionEventKey';
create index if not exists idx_facts_scope on facts(scope_entity_uid, updated_at desc);
create index if not exists idx_facts_ingestion_event_key
  on facts ((metadata ->> 'ingestionEventKey'))
  where metadata ? 'ingestionEventKey';
create index if not exists idx_artifacts_scope on artifacts(scope_entity_uid, updated_at desc);
create index if not exists idx_recall_events_scope on recall_events(scope_entity_uid, created_at desc);
create index if not exists idx_recall_items_recall on recall_items(recall_event_id, suppressed, rank);
create index if not exists idx_ingestion_events_scope on ingestion_events(scope_entity_uid, occurred_at desc);
create index if not exists idx_ingestion_events_type on ingestion_events(event_type, occurred_at desc);
create index if not exists idx_ingestion_compactions_status on ingestion_compactions(status, compacted_at desc);
create index if not exists idx_ingestion_compactions_event on ingestion_compactions(ingestion_event_uid, compacted_at desc);
create index if not exists idx_memory_promotions_target on memory_promotions(target_type, target_id);
create index if not exists idx_memory_promotions_decision on memory_promotions(decision, created_at desc);
create index if not exists idx_memory_promotions_pending_queue
  on memory_promotions(target_type, created_at asc)
  where decision = 'pending';
create index if not exists idx_review_records_task on review_records(task_id, coalesce(reviewed_at, updated_at) desc);
create index if not exists idx_review_records_lane on review_records(lane, coalesce(reviewed_at, updated_at) desc);
create index if not exists idx_review_records_status on review_records(status, updated_at desc);
