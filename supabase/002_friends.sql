-- No log permissions change. All social tables are private and deny direct access.
create schema tempo_club;
revoke all on schema tempo_club from public, anon, authenticated;
grant usage on schema tempo_club to authenticated;

create table tempo_club.people (
 id uuid primary key references auth.users(id) on delete cascade,
 handle text unique not null check (handle ~ '^[a-z0-9_]{3,24}$'),
 bio text not null default '' check(length(bio)<=140),
 avatar text not null default '' check(avatar='' or (length(avatar)<=24000 and avatar ~ '^data:image/jpeg;base64,[a-zA-Z0-9+/]+=*$')),
 requests boolean not null default false,
 reminders boolean not null default false
);
create table tempo_club.invites (
 token uuid primary key default gen_random_uuid(),
 creator uuid unique not null references tempo_club.people on delete cascade,
 expires timestamptz not null default now()+interval '7 days'
);
create table tempo_club.links (
 id uuid primary key default gen_random_uuid(),
 sender uuid not null references tempo_club.people on delete cascade,
 recipient uuid not null references tempo_club.people on delete cascade,
 accepted boolean not null default false,
 muted uuid[] not null default '{}',
 last_sender timestamptz, last_recipient timestamptz,
 check(sender<>recipient)
);
create unique index friend_pair on tempo_club.links(least(sender,recipient),greatest(sender,recipient));
create index link_sender on tempo_club.links(sender);
create index link_recipient on tempo_club.links(recipient);
create table tempo_club.posts (
 id uuid primary key default gen_random_uuid(),
 author uuid not null references tempo_club.people on delete cascade,
 kind text not null check(kind in ('Workout','Record','Week','Streak')),
 body text not null check(length(body) between 1 and 360),
 posted timestamptz not null default now()
);
create index post_author on tempo_club.posts(author,posted desc);
-- Audience is frozen at publication. Unfriending removes access even after re-adding.
create table tempo_club.audience (
 post uuid references tempo_club.posts on delete cascade,
 link uuid references tempo_club.links on delete cascade,
 primary key(post,link)
);
create index audience_link on tempo_club.audience(link);
create table tempo_club.responses (
 id uuid primary key default gen_random_uuid(),
 post uuid not null, link uuid not null,
 writer uuid not null references tempo_club.people on delete cascade,
 body text not null check(length(body) between 1 and 200),
 created timestamptz not null default now(),
 foreign key(post,link) references tempo_club.audience on delete cascade
);
create index response_post on tempo_club.responses(post,link);
create index response_writer on tempo_club.responses(writer);
create table tempo_club.teams (
 id uuid primary key default gen_random_uuid(),
 host uuid not null references tempo_club.people on delete cascade,
 title text not null check(length(title) between 1 and 50)
);
create index team_host on tempo_club.teams(host);
create table tempo_club.members (
 team uuid references tempo_club.teams on delete cascade,
 person uuid references tempo_club.people on delete cascade,
 joined boolean not null default false,
 primary key(team,person)
);
create index member_person on tempo_club.members(person);
create table tempo_club.events (
 id uuid primary key default gen_random_uuid(),
 team uuid not null references tempo_club.teams on delete cascade,
 title text not null check(length(title) between 1 and 72),
 kind text not null check(kind in ('session','consistency','strength')),
 begins timestamptz not null, zone text not null,
 routine jsonb, lift text check(length(lift) between 1 and 60),
 unique(id,team)
);
create index events_team on tempo_club.events(team,begins);
create table tempo_club.entries (
 event uuid, team uuid not null, person uuid,
 going boolean not null,
 target integer not null check(target between 1 and 7),
 result jsonb,
 primary key(event,person),
 foreign key(event,team) references tempo_club.events(id,team) on delete cascade,
 foreign key(team,person) references tempo_club.members on delete cascade
);
create index entry_member on tempo_club.entries(team,person);
create index entry_person on tempo_club.entries(person) where going;
do $$
declare tbl text;
begin
 foreach tbl in array array['people','invites','links','posts','audience','responses','teams','members','events','entries'] loop
   execute format('alter table tempo_club.%I enable row level security',tbl);
   execute format('revoke all on tempo_club.%I from public, anon, authenticated',tbl);
 end loop;
end $$;

-- Score only explicitly joined events. No raw log, calorie, body mass or notes in the result.
create function tempo_club.score(e tempo_club.events, goal int, history jsonb)
returns jsonb language plpgsql stable set search_path='' as $$
declare start_day date := (e.begins at time zone e.zone)::date; outval jsonb;
begin
 if e.kind='session' then
   return to_jsonb(exists(select 1 from jsonb_array_elements(history) h where h->>'eventId'=e.id::text));
 end if;
 if e.kind='strength' then
   select jsonb_build_object('kg',round(max((s->>'a')::numeric *
       case when h->>'unit'='lb' then 0.45359237 else 1 end),4))
   into outval from jsonb_array_elements(history) h,
       lateral jsonb_array_elements(h->'blocks') b, lateral jsonb_array_elements(b->'sets') s
   where (to_timestamp((h->>'end')::double precision/1000) at time zone e.zone)::date between start_day and start_day+27
     and (h->>'end')::double precision <= extract(epoch from now())*1000
     and b->>'name'=e.lift and b->>'mode'='lift' and s->>'warm'='false' and s->>'done'='true'
     and s->>'a' ~ '^[0-9]{1,6}([.][0-9]{1,3})?$' and (s->>'b')::numeric>0;
   return outval;
 end if;
 with training as (
   select distinct (to_timestamp((h->>'end')::double precision/1000) at time zone e.zone)::date - start_day as daynum
   from jsonb_array_elements(history) h where (h->>'end')::double precision<=extract(epoch from now())*1000
 ), weeks as (
   select w, count(daynum)::int as days from generate_series(0,3) w
   left join training on daynum between 7*w and 7*w+6 group by w
 )
 select jsonb_build_object('weeks',jsonb_agg(days order by w),
   'pct',round(avg(least(goal,days)*100.0/goal),2)) into outval from weeks;
 return outval;
end $$;
-- Update cached scores on sync, including corrections and deletions, through a two-day grace period.
create function tempo_club.refresh_scores(who uuid, history jsonb)
returns void language sql set search_path='' as $$
 update tempo_club.entries a set result=tempo_club.score(e,a.target,history)
 from tempo_club.events e where e.id=a.event and a.person=who and a.going
 and (e.kind='session' or now()<(((e.begins at time zone e.zone)::date+30)::timestamp at time zone e.zone))
$$;
create function tempo_club.on_sync() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and old.payload->'history' is not distinct from new.payload->'history' then return new; end if;
 if auth.uid()=new.owner_id and exists(select 1 from tempo_club.entries where person=new.owner_id and going) then
   perform tempo_club.refresh_scores(new.owner_id,new.payload->'history');
 end if;
 return new;
exception when others then
 -- Optional social scoring must never prevent a personal log from syncing.
 raise warning 'Tempo could not refresh challenge totals (%)',sqlstate;
 return new;
end $$;
create trigger tempo_club_sync after insert or update of payload on public.tempo_logs
 for each row execute function tempo_club.on_sync();

-- Copy only exercise names, modes, groups and rep/time targets. Never copy loads, notes or IDs from the source.
create function tempo_club.template(r jsonb) returns jsonb language sql immutable strict set search_path='' as $$
 select jsonb_build_object('name',r->>'name','unit',r->>'unit','blocks',
   (select jsonb_agg(jsonb_build_object('name',b->>'name','group',b->>'group','mode',b->>'mode','note','',
      'sets',(select jsonb_agg(jsonb_build_object('a','','b',s->>'b','warm',coalesce((s->>'warm')::boolean,false),'done',false) order by j)
              from jsonb_array_elements(b->'sets') with ordinality q(s,j))) order by i)
    from jsonb_array_elements(r->'blocks') with ordinality x(b,i)))
$$;
-- All helper functions run only inside the checked entry point below.
create function tempo_club.dashboard(me uuid) returns jsonb language sql stable set search_path=tempo_club,pg_temp as $$
 with mine as (
   select f.*,case when sender=me then recipient else sender end as peer
   from links f where me in (sender,recipient)
 ), visible as (
   select p.* from posts p where p.author=me or exists(
      select 1 from audience a join mine f on f.id=a.link where a.post=p.id and f.accepted and f.peer=p.author)
   order by posted desc limit 80
 )
 select jsonb_build_object(
 'me',(select to_jsonb(p) from people p where p.id=me),
 'invite',(select jsonb_build_object('token',token,'expires',expires) from invites where creator=me and expires>now()),
 'links',coalesce((select jsonb_agg(jsonb_build_object(
   'id',f.id,'peer',p.id,'handle',p.handle,'bio',case when f.accepted then p.bio end,
   'avatar',case when f.accepted then p.avatar end,'accepted',f.accepted,'incoming',f.recipient=me,
   'muted',me=any(f.muted),'canNudge',p.reminders and not(f.peer=any(f.muted)),
   'nudge',case when me=any(f.muted) then null when f.sender=me then last_recipient else last_sender end)
   order by p.handle) from mine f join people p on p.id=f.peer),'[]'),
 'posts',coalesce((select jsonb_agg(to_jsonb(v)||jsonb_build_object(
   'readers',(select count(*) from audience a where a.post=v.id),
   'responses',coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'writer',q.writer,
      'body',q.body,'created',q.created) order by q.created) from responses q where q.post=v.id
      and (v.author=me or exists(select 1 from mine f where f.id=q.link and f.accepted))),'[]')
 ) order by v.posted desc) from visible v),'[]'),
 'teams',coalesce((select jsonb_agg(jsonb_build_object(
   'id',t.id,'host',t.host,'title',t.title,'joined',m.joined,
   'members',case when m.joined then (select jsonb_agg(jsonb_build_object('id',p.id,'handle',p.handle,'joined',b.joined) order by p.handle)
     from members b join people p on p.id=b.person where b.team=t.id and (b.joined or t.host=me)) else '[]'::jsonb end,
   'events',case when m.joined then coalesce((select jsonb_agg(to_jsonb(e)||jsonb_build_object(
     'startDay',(e.begins at time zone e.zone)::date,
     'entries',coalesce((select jsonb_agg(jsonb_build_object('person',x.person,'going',x.going,
       'target',x.target,'result',x.result)) from entries x where x.event=e.id and (x.going or x.person=me)),'[]')
     ) order by e.begins desc)
     from events e where e.team=t.id),'[]') else '[]'::jsonb end) order by t.title)
     from teams t join members m on m.team=t.id where m.person=me),'[]'))
$$;

create function tempo_club.dispatch(action text, args jsonb)
returns jsonb language plpgsql security definer set search_path=tempo_club,pg_temp as $$
declare
 me uuid := auth.uid(); ref uuid := (args->>'id')::uuid;
 other uuid; group_id uuid; link_id uuid; ev events; r jsonb; u text;
 moment timestamptz; tz text; n int; post_id uuid; yes boolean;
begin
 if me is null then raise exception 'Sign in first.'; end if;
 if action='view' then return dashboard(me); end if;
 if action='profile' then
   insert into people(id,handle,bio,avatar,requests,reminders)
   values(me,lower(btrim(args->>'handle')),btrim(args->>'bio'),args->>'avatar',
         (args->>'requests')::boolean,(args->>'reminders')::boolean)
   on conflict(id) do update set handle=excluded.handle,bio=excluded.bio,avatar=excluded.avatar,
        requests=excluded.requests,reminders=excluded.reminders;
   return dashboard(me);
 end if;
 if not exists(select from people where id=me) then raise exception 'Set up a Friends profile first.'; end if;
 case action
 when 'invite' then
   insert into invites(creator) values(me) on conflict(creator) do update set token=gen_random_uuid(),expires=now()+interval '7 days';
 when 'revoke' then delete from invites where creator=me;
 when 'preview' then
   select p.handle into u from invites i join people p on p.id=i.creator where i.token=ref and i.expires>now() and i.creator<>me;
   if not found then raise exception 'Invitation expired, invalid or already used.'; end if;
   return jsonb_build_object('handle',u);
 when 'redeem' then
   delete from invites where token=ref and expires>now() and creator<>me returning creator into other;
   if not found then raise exception 'Invitation expired, invalid or already used.'; end if;
   delete from links where not accepted and me in(sender,recipient) and other in(sender,recipient);
   insert into links(sender,recipient,accepted) values(other,me,true);
 when 'request' then
   select id into other from people where handle=lower(btrim(args->>'handle')) and requests and id<>me;
   if not found then raise exception 'Check the username or ask for an invite link.'; end if;
   if (select count(*) from links where sender=me and not accepted)>=25 then raise exception 'Too many pending requests.'; end if;
   insert into links(sender,recipient) values(me,other);
 when 'accept' then
   update links set accepted=true where id=ref and recipient=me and not accepted;
   if not found then raise exception 'Request unavailable.'; end if;
 when 'remove' then
   select case when sender=me then recipient else sender end into other from links
     where id=ref and me in(sender,recipient) and accepted for update;
   if found then
      -- Remove the guest in hosted groups. Leave other groups shared with this friend.
      delete from members b using teams t where b.team=t.id and
        ((t.host=me and b.person=other) or (t.host=other and b.person=me)
         or (t.host not in(me,other) and b.person=me and exists(select from members z where z.team=t.id and z.person=other and z.joined)));
   end if;
   delete from links where id=ref and me in(sender,recipient);
 when 'mute' then
   update links set muted=case when me=any(muted) then array_remove(muted,me) else array_append(muted,me) end
    where id=ref and accepted and me in(sender,recipient);
 when 'nudge' then
   update links f set last_sender=case when sender=me then now() else last_sender end,
     last_recipient=case when recipient=me then now() else last_recipient end
     where f.id=ref and f.accepted and me in(sender,recipient)
      and exists(select from people p where p.id=case when sender=me then recipient else sender end
         and p.reminders and not(p.id=any(f.muted)))
      and coalesce(case when sender=me then last_sender else last_recipient end,'-infinity')<now()-interval '1 day';
   if not found then raise exception 'Nudges are muted or already sent in the last 24 hours.'; end if;
 when 'share' then
   insert into posts(author,kind,body) values(me,args->>'kind',btrim(args->>'body')) returning id into post_id;
   insert into audience(post,link) select post_id,id from links where accepted and me in(sender,recipient)
     and id::text in(select jsonb_array_elements_text(args->'audience'));
   get diagnostics n=row_count;
   if n=0 or n<>jsonb_array_length(args->'audience') then raise exception 'Refresh and choose your friends again.'; end if;
 when 'clear' then delete from posts where author=me;
 when 'withdraw' then update entries set going=false,result=null where event=ref and person=me;
 when 'unshare' then delete from posts where id=ref and author=me;
 when 'reply' then
   select a.link into link_id from audience a join links f on f.id=a.link
     where a.post=ref and f.accepted and me in(f.sender,f.recipient) and (args->>'peer')::uuid in(f.sender,f.recipient) and (args->>'peer')::uuid<>me;
   if not found then raise exception 'This post is unavailable.'; end if;
   insert into responses(post,link,writer,body) values(ref,link_id,me,btrim(args->>'body'));
 when 'erase' then delete from responses where id=ref and writer=me;
 when 'group' then
   insert into teams(host,title) values(me,btrim(args->>'title')) returning id into group_id;
   insert into members values(group_id,me,true);
 when 'add' then
   select case when sender=me then recipient else sender end into other from links
    where id=(args->>'link')::uuid and accepted and me in(sender,recipient) for update;
   if not found or not exists(select from teams where id=ref and host=me) then raise exception 'Only a host can invite friends.'; end if;
   insert into members(team,person) values(ref,other);
 when 'join' then
   update members set joined=true where team=ref and person=me;
   if not found then raise exception 'Invitation unavailable.'; end if;
 when 'leave' then
   other:=coalesce((args->>'person')::uuid,me);
   delete from members b using teams t where b.team=ref and b.person=other and t.id=b.team
    and (other=me or t.host=me) and other<>t.host;
 when 'disband' then delete from teams where id=ref and host=me;
 when 'event' then
   if not exists(select from teams where id=ref and host=me) then raise exception 'Only the host can schedule events.'; end if;
   tz:=args->>'zone';
   if not exists(select from pg_timezone_names where name=tz) then raise exception 'Choose a valid time zone.'; end if;
   moment:=(args->>'begins')::timestamptz;
   if not isfinite(moment) or (moment at time zone tz)::date> (now() at time zone tz)::date+730 or (moment at time zone tz)::date<(now() at time zone tz)::date then raise exception 'Choose a start within the next two years.'; end if;
   if args->>'kind'='session' then
     select template(q) into r from public.tempo_logs l, lateral jsonb_array_elements(l.payload->'routines') q
       where l.owner_id=me and q->>'id'=args->>'routine' limit 1;
     if r->>'blocks' is null then raise exception 'Sync your routine before scheduling.'; end if;
   elsif args->>'kind'='strength' then
     u:=nullif(btrim(args->>'lift'),'');
     if u is null then raise exception 'Choose an exercise.'; end if;
   end if;
   insert into events(team,title,kind,begins,zone,routine,lift)
    values(ref,btrim(args->>'title'),args->>'kind',moment,tz,r,u);
 when 'cancel' then
   delete from events e using teams t where e.id=ref and e.team=t.id and t.host=me;
 when 'enter' then
   select e.* into ev from events e join members b on b.team=e.team
    where e.id=ref and b.person=me and b.joined for update of e;
   if not found then raise exception 'Event unavailable.'; end if;
   yes:=coalesce((args->>'going')::boolean,true);
   if ev.kind<>'session' and ((now() at time zone ev.zone)::date>(ev.begins at time zone ev.zone)::date or not yes) then
     raise exception 'Challenge registration closes after the first day.'; end if;
   n:=case when ev.kind='consistency' then (args->>'target')::int else 1 end;
   insert into entries(event,team,person,going,target) values(ref,ev.team,me,yes,n)
    on conflict(event,person) do update set going=excluded.going,result=null;
   perform refresh_scores(me,(select payload->'history' from public.tempo_logs where owner_id=me));
 else raise exception 'Unknown Friends action.';
 end case;
 return dashboard(me);
end $$;
revoke execute on all functions in schema tempo_club from public,anon,authenticated;
grant execute on function tempo_club.dispatch(text,jsonb) to authenticated;
create function public.tempo_friends(action text,args jsonb default '{}')
returns jsonb language sql security invoker set search_path='' as $$
 select tempo_club.dispatch(action,args)
$$;
revoke all on function public.tempo_friends(text,jsonb) from public,anon;
grant execute on function public.tempo_friends(text,jsonb) to authenticated;
