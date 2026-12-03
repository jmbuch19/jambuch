-- The Open-projects voucher at checkout (owner, 3 Dec 2026): a director's ₹500 voucher comes off the advance of a
-- story of their own. Only the login that earned it can use it; vouchers add up; one is not given back if the advance
-- is refunded. A small order with no advance keeps its voucher for the final payment.
--
-- Each payment records which vouchers it used and how much they took off; the vouchers are marked used (used_at,
-- used_request, already in 20261205000000) only once the payment is confirmed.

alter table public.creator_payments add column if not exists voucher_codes text[] not null default '{}';
alter table public.creator_payments add column if not exists voucher_inr integer not null default 0 check (voucher_inr >= 0);
