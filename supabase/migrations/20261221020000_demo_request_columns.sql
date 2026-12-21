-- The website contact form saves "where you operate" and "products you are interested in". The hosted table was created without those two columns,
-- so every submission failed. Additive and idempotent: two nullable columns, no data change.
alter table public.vardren_demo_requests add column if not exists country text, add column if not exists interests text;
