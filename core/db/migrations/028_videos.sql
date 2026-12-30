create table game_videos (
  game_id int not null references games on delete cascade,
  video_id text not null,
  label text,
  language text check (language in ('en','de')),
  title text,
  channel text,
  checked_at timestamptz,
  primary key (game_id, video_id),
  check ((language is null) <> (label is null))
);
create index game_videos_id on game_videos(video_id);
create table video_searches (
  game_id int not null references games on delete cascade,
  language text not null,
  asked_at timestamptz not null default now(),
  primary key (game_id,language)
);
create table hidden_videos (video_id text primary key);
