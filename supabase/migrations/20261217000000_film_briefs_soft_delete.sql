-- Film briefs can be deleted in the admin (canDelete), and every such table keeps deleted_at / deleted_by
-- (src/lib/admin-tables.ts). The 9 Dec table was made without them: "Could not load: column film_briefs.deleted_at
-- does not exist" (Jaydeep, 10 Dec 2026).
alter table public.film_briefs
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references auth.users (id) on delete set null;
