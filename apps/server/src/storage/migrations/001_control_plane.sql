create table if not exists settings (
  key text primary key,
  value_json text not null,
  updated_at text not null
);

create table if not exists audit_events (
  id text primary key,
  occurred_at text not null,
  payload_json text not null
);

create table if not exists operations (
  operation_id text primary key,
  started_at text not null,
  payload_json text not null
);

create table if not exists agent_drafts (
  agent_id text primary key,
  payload_json text not null,
  updated_at text not null
);
