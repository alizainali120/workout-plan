-- Foods remember the barcode they were scanned from, so scanning the same
-- product again finds it in your own list before asking Open Food Facts.
alter table public.foods add column if not exists barcode text
  check (barcode is null or barcode ~ '^[0-9]{6,14}$');
create index if not exists foods_user_barcode on public.foods (user_id, barcode) where barcode is not null;
