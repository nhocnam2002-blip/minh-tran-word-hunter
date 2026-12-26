-- Add self-paced Decoding Lab to assignment/native attempt allowlists only.
-- No changes to membership, RLS, room modes or existing assignments.
begin;
alter table public.wh_classroom_assignments
  drop constraint if exists wh_classroom_assignments_mode_check;
alter table public.wh_classroom_assignments
  add constraint wh_classroom_assignments_mode_check
  check (mode in ('word','scan','studio','escape','decision','decoder'));
alter table public.wh_classroom_attempts
  drop constraint if exists wh_classroom_attempts_mode_check;
alter table public.wh_classroom_attempts
  add constraint wh_classroom_attempts_mode_check
  check (mode in ('word','scan','studio','escape','decision','decoder'));
commit;
