-- The rights holder's permission letter (Jaydeep, 8 Dec 2026). A writer who declares someone else's work "with written
-- permission" may upload the letter at once, or carry on and send it within 30 days (by upload or by email; the
-- owner marks an emailed one received). One letter may be owed at a time: a writer who owes one must upload the next
-- request's letter to go on, and one whose letter is over 30 days late can't start another such request until it
-- arrives. Rules in src/lib/creators/permission-letters.ts.
alter table public.creator_requests add column if not exists permission_letter_key text; -- private R2, kept as evidence
alter table public.creator_requests add column if not exists permission_due_at timestamptz; -- set when the writer carries on without it
alter table public.creator_requests add column if not exists permission_received_at timestamptz;
alter table public.creator_requests add column if not exists permission_via text
  check (permission_via is null or permission_via in ('upload', 'email'));
alter table public.creator_requests add column if not exists permission_reminded_at timestamptz;

create index if not exists creator_requests_permission_owed
  on public.creator_requests (user_id)
  where permission_due_at is not null and permission_received_at is null;
