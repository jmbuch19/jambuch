-- Creator's Space (Studio Saathi): GST invoices and credit notes (owner, 1 Dec 2026; GSTIN valid from 1 Dec 2026).
-- Supplier details, rate and series live in src/config/gst.ts; the database holds what was issued.
--
-- Rules kept here, not only in the code:
--   * one invoice per Razorpay payment, one credit note per refund (unique keys), even if the webhook comes twice;
--   * numbers consecutive per series and financial year, never reused or skipped: the counter row is locked and the
--     document inserted in ONE transaction (create_invoice / create_credit_note), so a failure rolls both back;
--   * an issued document is never edited or deleted (trigger); only its PDF key and email time are filled in later;
--   * documents are kept when a request or an account is deleted (links are set to null, the snapshot stays).
-- Razorpay test mode uses its own series ("TEST-SS", "TEST-SSCN"), marked test, left out of the returns.

-- The writer's billing details, given before the first payment (name, state code, address, GSTIN).
alter table public.creator_requests add column if not exists billing jsonb;
-- Which Razorpay keys took the payment (the live site and the previews share this database): a test payment's invoice
-- is always in the TEST series, whichever server issues it. Null = made before this column (treated as test).
alter table public.creator_payments add column if not exists live boolean;

create table public.creator_doc_counters (
  series text not null,
  fy     text not null check (fy ~ '^[0-9]{4}-[0-9]{2}$'),
  last   integer not null default 0 check (last >= 0),
  primary key (series, fy)
);
alter table public.creator_doc_counters enable row level security; -- no policies: server only

create table public.creator_invoices (
  id                   bigint generated always as identity primary key,
  number               text not null unique,
  series               text not null,
  fy                   text not null,
  seq                  integer not null check (seq > 0),
  test                 boolean not null,
  invoice_date         date not null,
  issued_at            timestamptz not null default now(),
  razorpay_payment_id  text not null unique,                 -- one invoice per payment
  payment_id           bigint unique references public.creator_payments (id) on delete set null,
  request_id           uuid references public.creator_requests (id) on delete set null,
  user_id              uuid references auth.users (id) on delete set null,
  order_ref            text not null,                        -- the request id, kept when the request is deleted
  customer             jsonb not null,                       -- name, email, address, state, gstin (as given)
  place_of_supply      text not null check (place_of_supply ~ '^[0-9]{2}$'),
  tax_kind             text not null check (tax_kind in ('intra', 'inter', 'export_igst', 'export_lut')),
  sac                  text,
  description          text not null,
  rate                 numeric(5,2) not null,
  total_paise          integer not null check (total_paise > 0),
  taxable_paise        integer not null check (taxable_paise >= 0),
  cgst_paise           integer not null default 0,
  sgst_paise           integer not null default 0,
  igst_paise           integer not null default 0,
  lut                  text,
  pdf_key              text,                                 -- private bucket
  emailed_at           timestamptz,
  unique (series, fy, seq),
  check (taxable_paise + cgst_paise + sgst_paise + igst_paise = total_paise)
);
create index creator_invoices_date on public.creator_invoices (invoice_date);
create index creator_invoices_request on public.creator_invoices (request_id);

create table public.creator_credit_notes (
  id                   bigint generated always as identity primary key,
  number               text not null unique,
  series               text not null,
  fy                   text not null,
  seq                  integer not null check (seq > 0),
  test                 boolean not null,
  note_date            date not null,
  issued_at            timestamptz not null default now(),
  invoice_id           bigint not null references public.creator_invoices (id) on delete restrict,
  refund_id            bigint unique references public.creator_refunds (id) on delete set null,
  razorpay_refund_id   text unique,                          -- one credit note per refund
  request_id           uuid references public.creator_requests (id) on delete set null,
  user_id              uuid references auth.users (id) on delete set null,
  reason               text not null,
  customer             jsonb not null,
  place_of_supply      text not null,
  tax_kind             text not null,
  rate                 numeric(5,2) not null,
  total_paise          integer not null check (total_paise > 0),
  taxable_paise        integer not null check (taxable_paise >= 0),
  cgst_paise           integer not null default 0,
  sgst_paise           integer not null default 0,
  igst_paise           integer not null default 0,
  pdf_key              text,
  emailed_at           timestamptz,
  unique (series, fy, seq),
  check (taxable_paise + cgst_paise + sgst_paise + igst_paise = total_paise)
);
create index creator_credit_notes_date on public.creator_credit_notes (note_date);

alter table public.creator_invoices enable row level security;
alter table public.creator_credit_notes enable row level security;
create policy "creator invoices: own or admin" on public.creator_invoices
  for select to authenticated using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "creator credit notes: own or admin" on public.creator_credit_notes
  for select to authenticated using (user_id = (select auth.uid()) or (select private.is_admin()));

-- Issued documents are never edited or deleted. Allowed later: the PDF key, the email time, and links set to null
-- when the payment, refund, request or account they point to is deleted.
create or replace function private.creator_doc_frozen() returns trigger language plpgsql as $$
declare
  o jsonb;
  n jsonb;
begin
  if tg_op = 'DELETE' then
    raise exception 'An issued % cannot be deleted (issue a credit note instead).', tg_table_name;
  end if;
  o := to_jsonb(old) - array['pdf_key', 'emailed_at', 'payment_id', 'refund_id', 'request_id', 'user_id'];
  n := to_jsonb(new) - array['pdf_key', 'emailed_at', 'payment_id', 'refund_id', 'request_id', 'user_id'];
  if o is distinct from n then
    raise exception 'An issued % cannot be changed.', tg_table_name;
  end if;
  if (to_jsonb(new) ->> 'payment_id') is not null and (to_jsonb(new) ->> 'payment_id') is distinct from (to_jsonb(old) ->> 'payment_id')
     or (to_jsonb(new) ->> 'refund_id') is not null and (to_jsonb(new) ->> 'refund_id') is distinct from (to_jsonb(old) ->> 'refund_id')
     or (to_jsonb(new) ->> 'request_id') is not null and (to_jsonb(new) ->> 'request_id') is distinct from (to_jsonb(old) ->> 'request_id')
     or (to_jsonb(new) ->> 'user_id') is not null and (to_jsonb(new) ->> 'user_id') is distinct from (to_jsonb(old) ->> 'user_id') then
    raise exception 'A link on an issued % can only be cleared.', tg_table_name;
  end if;
  return new;
end $$;
create trigger creator_invoices_frozen before update or delete on public.creator_invoices
  for each row execute function private.creator_doc_frozen();
create trigger creator_credit_notes_frozen before update or delete on public.creator_credit_notes
  for each row execute function private.creator_doc_frozen();

-- The next number in a series: locks the counter row until the transaction ends.
create or replace function private.creator_next_seq(p_series text, p_fy text) returns integer language sql as $$
  insert into public.creator_doc_counters as c (series, fy, last) values (p_series, p_fy, 1)
  on conflict (series, fy) do update set last = c.last + 1
  returning last;
$$;

-- Issue an invoice for a payment, or return the one already issued (idempotent). `d` carries every column except
-- number/seq; `prefix` is "SS" or "TEST-SS". The number is "<prefix>/<fy>/<seq, 4 digits>".
create or replace function public.creator_create_invoice(d jsonb, prefix text) returns public.creator_invoices
language plpgsql security definer set search_path = '' as $$
declare
  r public.creator_invoices;
  s integer;
begin
  perform pg_advisory_xact_lock(hashtext('creator_invoice:' || (d ->> 'razorpay_payment_id')));
  select * into r from public.creator_invoices where razorpay_payment_id = d ->> 'razorpay_payment_id';
  if found then return r; end if;
  s := private.creator_next_seq(prefix, d ->> 'fy');
  insert into public.creator_invoices (number, series, fy, seq, test, invoice_date, razorpay_payment_id, payment_id, request_id,
      user_id, order_ref, customer, place_of_supply, tax_kind, sac, description, rate, total_paise, taxable_paise, cgst_paise,
      sgst_paise, igst_paise, lut)
    values (prefix || '/' || (d ->> 'fy') || '/' || lpad(s::text, 4, '0'), prefix, d ->> 'fy', s, (d ->> 'test')::boolean,
      (d ->> 'invoice_date')::date, d ->> 'razorpay_payment_id', (d ->> 'payment_id')::bigint, (d ->> 'request_id')::uuid,
      (d ->> 'user_id')::uuid, d ->> 'order_ref', d -> 'customer', d ->> 'place_of_supply', d ->> 'tax_kind', d ->> 'sac',
      d ->> 'description', (d ->> 'rate')::numeric, (d ->> 'total_paise')::integer, (d ->> 'taxable_paise')::integer,
      (d ->> 'cgst_paise')::integer, (d ->> 'sgst_paise')::integer, (d ->> 'igst_paise')::integer, d ->> 'lut')
    returning * into r;
  return r;
end $$;

-- The same for a refund's credit note (one per Razorpay refund). Its number uses the short year, "SSCN/26-27/0001",
-- to stay within the 16 characters GST allows ("SSCN/2026-27/0001" would be 17).
create or replace function public.creator_create_credit_note(d jsonb, prefix text) returns public.creator_credit_notes
language plpgsql security definer set search_path = '' as $$
declare
  r public.creator_credit_notes;
  s integer;
begin
  perform pg_advisory_xact_lock(hashtext('creator_credit_note:' || (d ->> 'razorpay_refund_id')));
  select * into r from public.creator_credit_notes where razorpay_refund_id = d ->> 'razorpay_refund_id';
  if found then return r; end if;
  s := private.creator_next_seq(prefix, d ->> 'fy');
  insert into public.creator_credit_notes (number, series, fy, seq, test, note_date, invoice_id, refund_id, razorpay_refund_id,
      request_id, user_id, reason, customer, place_of_supply, tax_kind, rate, total_paise, taxable_paise, cgst_paise, sgst_paise,
      igst_paise)
    values (prefix || '/' || substr(d ->> 'fy', 3) || '/' || lpad(s::text, 4, '0'), prefix, d ->> 'fy', s, (d ->> 'test')::boolean,
      (d ->> 'note_date')::date, (d ->> 'invoice_id')::bigint, (d ->> 'refund_id')::bigint, d ->> 'razorpay_refund_id',
      (d ->> 'request_id')::uuid, (d ->> 'user_id')::uuid, d ->> 'reason', d -> 'customer', d ->> 'place_of_supply',
      d ->> 'tax_kind', (d ->> 'rate')::numeric, (d ->> 'total_paise')::integer, (d ->> 'taxable_paise')::integer,
      (d ->> 'cgst_paise')::integer, (d ->> 'sgst_paise')::integer, (d ->> 'igst_paise')::integer)
    returning * into r;
  return r;
end $$;

-- Server only (service role).
revoke all on function public.creator_create_invoice(jsonb, text) from public, anon, authenticated;
revoke all on function public.creator_create_credit_note(jsonb, text) from public, anon, authenticated;
grant execute on function public.creator_create_invoice(jsonb, text) to service_role;
grant execute on function public.creator_create_credit_note(jsonb, text) to service_role;
