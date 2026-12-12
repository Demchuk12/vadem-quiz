-- A single server-side authority for timed phases, including the overall Landlord limit.
alter table public.rooms add column estate_winner_id uuid;

-- Preserve the winner recorded by finished games before this column existed.
update public.rooms r set estate_winner_id = (
  select e.player_id from public.estate_events e
  where e.room_id = r.id and e.code = 'finished'
  order by e.id desc limit 1
)
where r.mode = 'estate' and r.state = 'finished';

create function private.assert_phase_open(p_deadline timestamptz) returns void
language plpgsql set search_path = '' as $$
begin
  if clock_timestamp() >= p_deadline then
    raise exception 'phase_expired';
  end if;
end $$;

create or replace function public.buzz(p_room_id uuid, p_player_id uuid, p_token text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_won boolean;
begin
  if not exists (
    select from private.player_secrets s
    join public.players p on p.id = s.player_id
    where s.player_id = p_player_id
      and s.token_hash = private.hash_token(p_token)
      and p.room_id = p_room_id
  ) then
    raise exception 'not_authorized';
  end if;

  -- The single UPDATE still decides the winner: concurrent calls queue on the row lock and
  -- re-check the WHERE clause, so exactly one succeeds.
  update public.rooms
  set state = 'buzzed',
    buzz_winner_player_id = p_player_id,
    buzzed_at = clock_timestamp(),
    late_presses = '[]'
  where id = p_room_id
    and state = 'buzzing_open'
    and (phase_ends_at is null or phase_ends_at > clock_timestamp())
    and buzz_winner_player_id is null
    and not (p_player_id = any (spent_player_ids));

  if found then
    return true;
  end if;

  -- Too late: noted once per player, for those who could still have answered, ten at most.
  update public.rooms
  set late_presses = late_presses || jsonb_build_array(jsonb_build_object(
    'player_id', p_player_id,
    'ms', greatest(1, round(extract(epoch from clock_timestamp() - buzzed_at) * 1000))::int
  ))
  where id = p_room_id
    and state = 'buzzed'
    and buzzed_at is not null
    and buzz_winner_player_id <> p_player_id
    and not (p_player_id = any (spent_player_ids))
    and jsonb_array_length(late_presses) < 10
    and not late_presses @> jsonb_build_array(jsonb_build_object('player_id', p_player_id));

  select buzz_winner_player_id = p_player_id into v_won
  from public.rooms where id = p_room_id;
  return coalesce(v_won, false);
end $$;

create or replace function public.bluff_submit(p_room_id uuid, p_player_id uuid, p_token text, p_text text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_room public.rooms;
  v_text text := private.bluff_clean(p_text);
begin
  perform private.assert_player(p_room_id, p_player_id, p_token);
  if char_length(v_text) not between 1 and 80 then
    raise exception 'invalid_bluff';
  end if;
  v_room := private.lock_room(p_room_id);
  if v_room.state <> 'bluff_writing' then
    raise exception 'invalid_state';
  end if;
  perform private.assert_phase_open(v_room.phase_ends_at);

  insert into private.bluff_answers (room_id, round, player_id, text)
  values (p_room_id, v_room.round, p_player_id, v_text)
  on conflict (room_id, round, player_id) do update set text = excluded.text;

  if not (p_player_id = any (v_room.bluff_done)) then
    update public.rooms set bluff_done = bluff_done || p_player_id
    where id = p_room_id
    returning * into v_room;
  end if;
  if private.everyone_done(v_room) then
    perform private.bluff_start_voting(v_room);
  end if;
end $$;

create or replace function public.bluff_vote(p_room_id uuid, p_player_id uuid, p_token text, p_option_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_room public.rooms;
  v_option private.bluff_options;
  v_own text;
begin
  perform private.assert_player(p_room_id, p_player_id, p_token);
  v_room := private.lock_room(p_room_id);
  if v_room.state <> 'bluff_voting' then
    raise exception 'invalid_state';
  end if;
  perform private.assert_phase_open(v_room.phase_ends_at);

  select * into v_option from private.bluff_options o
  where o.id = p_option_id and o.room_id = p_room_id and o.round = v_room.round;
  if not found then
    raise exception 'option_not_found';
  end if;

  select a.text into v_own from private.bluff_answers a
  where a.room_id = p_room_id and a.round = v_room.round and a.player_id = p_player_id;
  if v_own is not null and private.bluff_key(v_option.text) = private.bluff_key(v_own) then
    raise exception 'own_option';
  end if;

  insert into private.bluff_votes (room_id, round, player_id, option_id)
  values (p_room_id, v_room.round, p_player_id, p_option_id)
  on conflict (room_id, round, player_id) do update set option_id = excluded.option_id;

  if not (p_player_id = any (v_room.bluff_done)) then
    update public.rooms set bluff_done = bluff_done || p_player_id
    where id = p_room_id
    returning * into v_room;
  end if;
  if private.everyone_done(v_room) then
    perform private.bluff_finish_round(v_room);
  end if;
end $$;

create or replace function public.guess_submit(
  p_room_id uuid, p_player_id uuid, p_token text, p_value numeric
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_room public.rooms;
begin
  perform private.assert_player(p_room_id, p_player_id, p_token);
  -- NaN and the infinities sort above every number, so they fail here too.
  if p_value is null or not p_value between -1000000000000 and 1000000000000 then
    raise exception 'invalid_guess';
  end if;
  v_room := private.lock_room(p_room_id);
  if v_room.state <> 'guess_open' then
    raise exception 'invalid_state';
  end if;
  perform private.assert_phase_open(v_room.phase_ends_at);

  insert into private.guesses (room_id, round, player_id, value)
  values (p_room_id, v_room.round, p_player_id, p_value)
  on conflict (room_id, round, player_id) do update set value = excluded.value;

  if not (p_player_id = any (v_room.guess_done)) then
    update public.rooms set guess_done = guess_done || p_player_id
    where id = p_room_id
    returning * into v_room;
  end if;
  -- Everyone has answered: no need to wait for the clock.
  if not exists (
    select from public.players p
    where p.room_id = p_room_id and not (p.id = any (v_room.guess_done))
  ) then
    perform private.guess_finish_round(v_room);
  end if;
end $$;

create or replace function private.estate_finish(p_room_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_winner uuid;
begin
  perform private.estate_settle(p_room_id);
  select p.id into v_winner from public.players p
  where p.room_id = p_room_id and p.turn_order is not null and not p.bankrupt
  order by p.score desc, p.turn_order limit 1;

  delete from public.estate_offers where room_id = p_room_id;
  update public.rooms set
    state = 'finished', estate_step = null, estate_next = null, estate_turn = null,
    estate_debts = null, estate_auction = null, phase_ends_at = null, estate_winner_id = v_winner
  where id = p_room_id;
  perform private.estate_log(p_room_id, v_winner, 'finished', '{}');
end $$;

create or replace function private.estate_bankrupt(p_room public.rooms, p_player_id uuid, p_creditor uuid)
returns void
language plpgsql set search_path = '' as $$
declare
  v_houses int;
  v_debts jsonb;
begin
  select coalesce(sum(c.level * c.house_cost / 2), 0) into v_houses
  from public.estate_cells c where c.room_id = p_room.id and c.owner_id = p_player_id;

  if p_creditor is not null then
    update public.players set money = money + v_houses + greatest(
      (select money from public.players where id = p_player_id), 0
    ) where id = p_creditor;
    update public.estate_cells set owner_id = p_creditor, level = 0
    where room_id = p_room.id and owner_id = p_player_id;
  else
    update public.estate_cells set owner_id = null, level = 0, mortgaged = false
    where room_id = p_room.id and owner_id = p_player_id;
  end if;
  update public.players set bankrupt = true, money = 0, cnap_tries = null where id = p_player_id;
  delete from public.estate_offers
  where room_id = p_room.id and (from_id = p_player_id or to_id = p_player_id);
  if (p_room.estate_auction ->> 'leader')::uuid = p_player_id then
    update public.rooms set estate_auction = estate_auction || '{"bid": 0, "leader": null}'
    where id = p_room.id;
  end if;
  -- A player who leaves forfeits claims. Keep any other creditors and bank charges.
  if p_room.estate_debts is not null then
    select jsonb_agg(d.debt order by d.n) into v_debts
    from jsonb_array_elements(p_room.estate_debts) with ordinality as d(debt, n)
    where (d.debt ->> 'to')::uuid is distinct from p_player_id;
    update public.rooms set estate_debts = v_debts where id = p_room.id;
  end if;
  perform private.estate_log(p_room.id, p_player_id, 'bankrupt',
    jsonb_build_object('to', p_creditor));

  if p_room.estate_turn = p_player_id then
    perform private.estate_next_turn(p_room.id);
  elsif (
    select count(*) from public.players p
    where p.room_id = p_room.id and p.turn_order is not null and not p.bankrupt
  ) <= 1 then
    perform private.estate_finish(p_room.id);
  elsif p_room.estate_step = 'debt' and v_debts is null then
    perform private.estate_resume(p_room.id);
  else
    perform private.estate_settle(p_room.id);
  end if;
end $$;

create or replace function private.estate_my_turn(
  p_room_id uuid, p_player_id uuid, p_token text, p_steps text[]
) returns public.rooms
language plpgsql set search_path = '' as $$
declare
  v_room public.rooms;
begin
  perform private.assert_player(p_room_id, p_player_id, p_token);
  v_room := private.lock_room(p_room_id);
  if v_room.state <> 'estate_playing' then
    raise exception 'invalid_state';
  end if;
  if v_room.estate_turn is distinct from p_player_id then
    raise exception 'not_your_turn';
  end if;
  if not (v_room.estate_step = any (p_steps)) then
    raise exception 'invalid_state';
  end if;
  perform private.assert_phase_open(least(v_room.phase_ends_at, v_room.estate_ends_at));
  return v_room;
end $$;

create or replace function private.estate_my_game(p_room_id uuid, p_player_id uuid, p_token text)
returns public.rooms
language plpgsql set search_path = '' as $$
declare
  v_room public.rooms;
begin
  perform private.assert_player(p_room_id, p_player_id, p_token);
  v_room := private.lock_room(p_room_id);
  if v_room.state <> 'estate_playing' or exists (
    select from public.players p
    where p.id = p_player_id and (p.bankrupt or p.turn_order is null)
  ) then
    raise exception 'invalid_state';
  end if;
  perform private.assert_phase_open(v_room.estate_ends_at);
  return v_room;
end $$;

create or replace function public.estate_bid(p_room_id uuid, p_player_id uuid, p_token text, p_amount int)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_room public.rooms;
begin
  v_room := private.estate_my_game(p_room_id, p_player_id, p_token);
  if v_room.estate_step <> 'auction' then
    raise exception 'invalid_state';
  end if;
  perform private.assert_phase_open(v_room.phase_ends_at);
  if p_amount is null or p_amount < (v_room.estate_auction ->> 'bid')::int + 10 then
    raise exception 'invalid_bid';
  end if;
  if (select money from public.players where id = p_player_id) < p_amount then
    raise exception 'not_enough_money';
  end if;
  update public.rooms set
    estate_auction = estate_auction
      || jsonb_build_object('bid', p_amount, 'leader', p_player_id),
    phase_ends_at = clock_timestamp() + interval '10 seconds'
  where id = p_room_id;
end $$;

create or replace function private.estate_set_step(p_room_id uuid, p_step text) returns void
language sql set search_path = '' as $$
  update public.rooms set
    estate_step = p_step,
    phase_ends_at = case
      when p_step = 'auction' then clock_timestamp() + interval '10 seconds'
      when estate_turn_seconds is null then null
      else clock_timestamp() + make_interval(secs => estate_turn_seconds)
    end
  where id = p_room_id
$$;

-- Lock the room before reading the clock. A stale or repeated report cannot close a later phase
-- early, and a press that already won stays in the answering state.
create function private.expire_phase(p_room_id uuid, p_token text, p_estate_only boolean)
returns boolean
language plpgsql set search_path = '' as $$
declare
  v_room public.rooms;
begin
  if not exists (
    select from private.room_secrets s
    where s.room_id = p_room_id and s.host_token_hash = private.hash_token(p_token)
  ) and not exists (
    select from private.player_secrets s join public.players p on p.id = s.player_id
    where p.room_id = p_room_id and s.token_hash = private.hash_token(p_token)
  ) then
    raise exception 'not_authorized';
  end if;

  v_room := private.lock_room(p_room_id);
  if p_estate_only and v_room.mode <> 'estate' then
    return true;
  end if;

  if v_room.state = 'estate_playing' and v_room.estate_ends_at <= clock_timestamp() then
    perform private.estate_finish(p_room_id);
    return true;
  end if;
  if v_room.state not in ('buzzing_open', 'bluff_writing', 'bluff_voting', 'guess_open', 'estate_playing') then
    return true;
  end if;
  if v_room.phase_ends_at is null then
    return v_room.state <> 'estate_playing' or v_room.estate_ends_at is null;
  end if;
  if v_room.phase_ends_at > clock_timestamp() then
    return false;
  end if;

  case v_room.state
    when 'buzzing_open' then perform private.reveal_answer(v_room);
    when 'bluff_writing' then perform private.bluff_start_voting(v_room);
    when 'bluff_voting' then perform private.bluff_finish_round(v_room);
    when 'guess_open' then perform private.guess_finish_round(v_room);
    when 'estate_playing' then
      case v_room.estate_step
        when 'roll' then perform private.estate_do_roll(v_room);
        when 'decide' then perform private.estate_open_auction(v_room);
        when 'auction' then perform private.estate_close_auction(v_room);
        when 'act' then perform private.estate_next_turn(p_room_id);
        when 'debt' then
          perform private.estate_bankrupt(
            v_room, v_room.estate_turn, private.estate_creditor(v_room, v_room.estate_turn)
          );
      end case;
  end case;
  return true;
end $$;

create function public.expire_phase(p_room_id uuid, p_token text) returns boolean
language sql security definer set search_path = '' as $$
  select private.expire_phase(p_room_id, p_token, false)
$$;

-- Keep older clients working while they update.
create or replace function public.estate_timeout(p_room_id uuid, p_token text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.expire_phase(p_room_id, p_token, true);
end $$;

revoke all on function private.assert_phase_open(timestamptz),
  private.expire_phase(uuid, text, boolean), public.expire_phase(uuid, text)
from public, anon, authenticated;
grant execute on function public.expire_phase(uuid, text) to anon, authenticated;
