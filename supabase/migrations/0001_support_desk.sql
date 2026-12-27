-- Support desk: the AI reads an email, these rules decide, and a person approves what the rules won't.
-- Money is in cents. Clients can read; every change goes through a function that checks who is asking.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  role text not null check (role in ('agent', 'manager'))
);

create table public.orders (
  id bigint generated always as identity primary key,
  number text not null unique,
  email text not null,
  customer text not null,
  lines jsonb not null, -- [{ "name": text, "cents": int }]
  paid_cents int not null check (paid_cents >= 0),
  tracking text,
  shipped_at timestamptz,
  delivered_at timestamptz
);
create index on public.orders (lower(email));

create table public.policy (
  id boolean primary key default true check (id), -- one row
  auto_refund_cents int not null default 5000 check (auto_refund_cents between 0 and 20000),
  agent_refund_cents int not null default 10000 check (agent_refund_cents between 0 and 50000),
  return_days int not null default 30 check (return_days between 0 and 365),
  late_days int not null default 10 check (late_days between 1 and 60)
);

create table public.cases (
  id bigint generated always as identity primary key,
  message_id text not null unique, -- the mail server's id: a webhook sent twice is stored once
  from_email text not null,
  from_name text not null,
  subject text not null,
  body text not null,
  photos int not null default 0,
  received_at timestamptz not null default now(),
  reading jsonb not null, -- what the AI found, never what to do about it
  order_id bigint references public.orders (id),
  status text not null default 'waiting' check (status in ('waiting', 'automatic', 'approved', 'closed')),
  action text not null check (action in ('refund', 'decline', 'ask_photo', 'ask_order', 'send_tracking', 'send_invoice', 'none')),
  suggested_cents int not null default 0,
  reason text not null,
  suggested_reply text not null default '',
  sent_reply text,
  escalated boolean not null default false,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz
);
create index on public.cases (status, received_at desc);

create table public.refunds (
  id bigint generated always as identity primary key,
  case_id bigint not null unique references public.cases (id),
  order_id bigint not null references public.orders (id),
  cents int not null check (cents > 0),
  created_at timestamptz not null default now()
);
create index on public.refunds (order_id);

create table public.events (
  id bigint generated always as identity primary key,
  case_id bigint references public.cases (id),
  actor text not null,
  what text not null,
  at timestamptz not null default now()
);
create index on public.events (case_id);

-- Access: signed-in staff can read. Nobody writes to a table directly except a manager changing the rules.
alter table public.profiles enable row level security;
alter table public.orders enable row level security;
alter table public.policy enable row level security;
alter table public.cases enable row level security;
alter table public.refunds enable row level security;
alter table public.events enable row level security;

create function public.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid()
$$;

create policy "staff read" on public.profiles for select to authenticated using (public.my_role() is not null);
create policy "staff read" on public.orders for select to authenticated using (public.my_role() is not null);
create policy "staff read" on public.policy for select to authenticated using (public.my_role() is not null);
create policy "staff read" on public.cases for select to authenticated using (public.my_role() is not null);
create policy "staff read" on public.refunds for select to authenticated using (public.my_role() is not null);
create policy "staff read" on public.events for select to authenticated using (public.my_role() is not null);
create policy "managers change the rules" on public.policy for update to authenticated
  using (public.my_role() = 'manager') with check (public.my_role() = 'manager');

revoke all on public.profiles, public.orders, public.policy, public.cases, public.refunds, public.events from anon, authenticated;
grant select on public.profiles, public.orders, public.policy, public.cases, public.refunds, public.events to authenticated;
grant update on public.policy to authenticated;

-- The log can be added to, never rewritten.
create function public.keep_log() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'The log cannot be changed.';
end $$;
create trigger events_are_final before update or delete or truncate on public.events
  for each statement execute function public.keep_log();

create function public.dollars(cents int) returns text language sql immutable set search_path = '' as $$
  select '$' || trim(to_char(cents / 100.0, 'FM999,990.00'))
$$;

create function public.log_policy() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new is distinct from old then
    insert into public.events (actor, what) values (
      coalesce((select name from public.profiles where id = auth.uid()), 'System'),
      format('Changed the rules: automatic refunds up to %s, agents up to %s, returns within %s days, late after %s days',
        public.dollars(new.auto_refund_cents), public.dollars(new.agent_refund_cents), new.return_days, new.late_days));
  end if;
  return new;
end $$;
create trigger policy_is_logged after update on public.policy for each row execute function public.log_policy();

-- The store's rules. `automatic` is true only when nothing about the case needs a person.
create function public.apply_rules(c public.cases, p public.policy,
  out automatic boolean, out action text, out cents int, out reason text)
language plpgsql stable set search_path = '' as $$
declare
  o public.orders;
  kinds jsonb := c.reading -> 'intents';
  wanted text := c.reading ->> 'item';
  matches int;
begin
  automatic := false; action := 'none'; cents := 0;

  if (c.reading ->> 'suspicious')::boolean then reason := 'instructions'; return; end if;
  if kinds = '["other"]' or jsonb_array_length(kinds) = 0 then reason := 'other'; return; end if;

  select * into o from public.orders where id = c.order_id;
  if o.id is null then
    automatic := (c.reading ->> 'sure')::boolean; action := 'ask_order';
    reason := case when automatic then 'no_order' else 'unsure' end;
    return;
  end if;
  if lower(o.email) <> lower(c.from_email) then reason := 'other_sender'; return; end if;

  if kinds ? 'damaged' and c.photos = 0 then
    automatic := true; action := 'ask_photo'; reason := 'no_photo';
  elsif kinds ? 'damaged' or kinds ? 'refund' then
    select count(*), coalesce(min((line ->> 'cents')::int), 0) into matches, cents
      from jsonb_array_elements(o.lines) line
      where jsonb_array_length(o.lines) = 1 or position(lower(wanted) in lower(line ->> 'name')) > 0;
    action := 'refund';
    if o.delivered_at is null then action := 'none'; cents := 0; reason := 'not_delivered';
    elsif exists (select 1 from public.refunds r join public.cases k on k.id = r.case_id
                  where r.order_id = o.id and k.id <> c.id and k.received_at <= c.received_at) then
      action := 'none'; cents := 0; reason := 'refunded_before';
    elsif o.delivered_at < c.received_at - make_interval(days => p.return_days) then
      action := 'decline'; cents := 0; reason := 'too_old';
    elsif matches <> 1 then cents := 0; reason := 'which_item';
    elsif cents > p.auto_refund_cents then reason := 'over_limit';
    else automatic := true; reason := 'small_refund';
    end if;
  elsif kinds ? 'where_is_it' then
    action := 'send_tracking';
    if o.shipped_at is null or (o.delivered_at is null and o.shipped_at < c.received_at - make_interval(days => p.late_days)) then
      reason := case when o.shipped_at is null then 'not_shipped' else 'late' end;
    else automatic := true; reason := 'tracking';
    end if;
  elsif kinds ? 'invoice' then
    automatic := true; action := 'send_invoice'; reason := 'invoice';
  else
    reason := 'other';
  end if;

  if automatic and jsonb_array_length(kinds) > 1 then automatic := false; reason := 'several'; end if;
  if automatic and not (c.reading ->> 'sure')::boolean then automatic := false; reason := 'unsure'; end if;
end $$;

create function public.write_reply(c public.cases, action text, cents int, reason text, p public.policy) returns text
language plpgsql stable set search_path = '' as $$
declare
  o public.orders;
  first_name text := split_part(c.from_name, ' ', 1);
  words text;
begin
  select * into o from public.orders where id = c.order_id;
  words := case
    when action = 'refund' and cents > 0 and c.reading -> 'intents' ? 'damaged' then
      format(E'I''m sorry it arrived like that. We''ve refunded %s to the card you paid with. It usually shows up within 5 working days, and there''s no need to send anything back.', public.dollars(cents))
    when action = 'refund' and cents > 0 then
      format(E'Of course. We''ve refunded %s to the card you paid with, and it usually shows up within 5 working days. Please send the item back to us in its box within 14 days.', public.dollars(cents))
    when action = 'decline' then
      format(E'Thanks for getting in touch. Order %s arrived more than %s days ago, which is past our return window, so I can''t refund it. If something is wrong with it, reply with a photo and we''ll take another look.', o.number, p.return_days)
    when action = 'ask_photo' then
      format(E'I''m sorry order %s arrived that way. Could you reply with a photo of the damage? Once we have it we can sort this out for you.', o.number)
    when action = 'ask_order' then
      E'Thanks for writing. Could you send us the order number? It starts with PP and is in your confirmation email.'
    when action = 'send_tracking' and reason = 'late' then
      format(E'I''m sorry, order %s is taking longer than it should. I''m asking the carrier what happened and will write to you again tomorrow. The tracking number is %s.', o.number, o.tracking)
    when action = 'send_tracking' and o.delivered_at is not null then
      format(E'Order %s was delivered on %s. The tracking number is %s. If it isn''t with you, reply here and we''ll look into it.', o.number, to_char(o.delivered_at, 'FMMonth FMDD'), o.tracking)
    when action = 'send_tracking' and o.shipped_at is not null then
      format(E'Good news: order %s left us on %s and is on its way. The tracking number is %s.', o.number, to_char(o.shipped_at, 'FMMonth FMDD'), o.tracking)
    when action = 'send_invoice' then
      format(E'The invoice for order %s is attached. The total is %s.', o.number, public.dollars(o.paid_cents))
  end;
  if words is null then return ''; end if;
  if action <> 'send_invoice' and o.id is not null and c.reading -> 'intents' ? 'invoice' then
    words := words || format(E'\n\nThe invoice for order %s is attached too.', o.number);
  end if;
  return format(E'Hi %s,\n\n%s\n\nPottle & Pan', first_name, words);
end $$;

-- Called by the server for each email, never by a browser.
create function public.receive_email(message_id text, from_email text, from_name text, subject text, body text,
  photos int, reading jsonb, received_at timestamptz default now()) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  c public.cases;
  p public.policy;
  r record;
begin
  select * into p from public.policy;
  insert into public.cases (message_id, from_email, from_name, subject, body, photos, reading, received_at, action, reason, order_id)
  values (message_id, from_email, from_name, subject, body, photos, reading, received_at, 'none', 'other',
    case when reading ->> 'order_number' is not null
      then (select o.id from public.orders o where o.number = upper(reading ->> 'order_number'))
      -- No number given: use the sender's order only when there is exactly one.
      else (select min(o.id) from public.orders o where lower(o.email) = lower(from_email) having count(*) = 1)
    end)
  on conflict on constraint cases_message_id_key do nothing
  returning * into c;
  if c.id is null then
    return (select k.id from public.cases k where k.message_id = receive_email.message_id);
  end if;

  -- Two emails about one order wait for each other, so both can't be refunded automatically.
  perform 1 from public.orders o where o.id = c.order_id for update;
  select * into r from public.apply_rules(c, p);
  c.suggested_reply := public.write_reply(c, r.action, r.cents, r.reason, p);
  update public.cases k set action = r.action, suggested_cents = r.cents, reason = r.reason, suggested_reply = c.suggested_reply,
    status = case when r.automatic then 'automatic' else 'waiting' end,
    sent_reply = case when r.automatic then c.suggested_reply end,
    decided_at = case when r.automatic then c.received_at end
    where k.id = c.id;
  insert into public.events (case_id, actor, what, at) values
    (c.id, 'AI', 'Read the email from ' || c.from_name, c.received_at);
  if r.automatic and r.action = 'refund' then
    insert into public.refunds (case_id, order_id, cents, created_at) values (c.id, c.order_id, r.cents, c.received_at);
  end if;
  insert into public.events (case_id, actor, what, at) values (c.id, 'Rules',
    case when not r.automatic then 'Left it for a person'
      when r.action = 'refund' then format('Refunded %s and replied', public.dollars(r.cents))
      else 'Replied' end, c.received_at);
  return c.id;
end $$;
revoke execute on function public.receive_email from public, anon, authenticated;
grant execute on function public.receive_email to service_role;

-- A person's answer. A blank reply closes the case without writing back.
create function public.decide_case(case_id bigint, reply text, refund_cents int default 0) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles;
  c public.cases;
  o public.orders;
  p public.policy;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null then raise exception 'Sign in first.'; end if;
  select * into c from public.cases k where k.id = decide_case.case_id for update;
  if c.id is null then raise exception 'That email no longer exists.'; end if;
  if c.status <> 'waiting' then raise exception 'Someone already answered this email.'; end if;
  reply := trim(coalesce(reply, ''));
  refund_cents := coalesce(refund_cents, 0);
  if refund_cents < 0 then raise exception 'A refund can''t be negative.'; end if;

  if refund_cents > 0 then
    select * into p from public.policy;
    if reply = '' then raise exception 'Write a reply to go with the refund.'; end if;
    if me.role <> 'manager' and refund_cents > p.agent_refund_cents then
      raise exception 'Refunds over % need a manager.', public.dollars(p.agent_refund_cents);
    end if;
    select * into o from public.orders where id = c.order_id for update;
    if o.id is null then raise exception 'There is no order to refund.'; end if;
    if refund_cents > o.paid_cents - coalesce((select sum(r.cents) from public.refunds r where r.order_id = o.id), 0) then
      raise exception 'That is more than what is left to refund on order %.', o.number;
    end if;
    insert into public.refunds (case_id, order_id, cents) values (c.id, o.id, refund_cents);
  end if;

  update public.cases k set status = case when reply = '' then 'closed' else 'approved' end,
    sent_reply = nullif(reply, ''), decided_by = me.id, decided_at = now() where k.id = c.id;
  insert into public.events (case_id, actor, what) values (c.id, me.name,
    case when reply = '' then 'Closed it without a reply'
      when refund_cents > 0 then format('Refunded %s and replied', public.dollars(refund_cents))
      else 'Replied' end);
end $$;

create function public.escalate_case(case_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null then raise exception 'Sign in first.'; end if;
  update public.cases k set escalated = true where k.id = escalate_case.case_id and k.status = 'waiting' and not k.escalated;
  if found then insert into public.events (case_id, actor, what) values (case_id, me.name, 'Asked a manager to decide'); end if;
end $$;

-- How many of the emails on file these rules would answer alone. Changes nothing.
create function public.try_rules(auto_refund_cents int, return_days int, late_days int)
returns table (case_id bigint, automatic boolean)
language sql stable security invoker set search_path = '' as $$
  select c.id, (public.apply_rules(c, row(true, try_rules.auto_refund_cents, 0, try_rules.return_days, try_rules.late_days)::public.policy)).automatic
  from public.cases c
$$;

revoke execute on function public.decide_case, public.escalate_case, public.try_rules from public, anon;
grant execute on function public.decide_case, public.escalate_case, public.try_rules to authenticated;
