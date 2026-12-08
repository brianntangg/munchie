-- When each hall's menu was last loaded by the weekly menu sync (scraper/import_menus.py), so the Dining tab can say
-- how current the menu is. Null means the sync has not loaded this hall since the column was added.
alter table public.dining_halls add column menus_updated_at timestamptz;
-- Members already read halls (select is granted on the whole table); only the sync, with the service-role key, writes it.
