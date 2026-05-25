-- The student link follows the event's name. Links shared before a rename keep working.
alter table events add column old_slugs text[] not null default '{}';

-- Events renamed before this existed still have their first link. Skip any whose new link would clash.
with named as (
  select id, slug, trim('-' from left(trim('-' from regexp_replace(normalize(lower(name), NFKD), '[^a-z0-9]+', '-', 'g')), 60)) base from events
)
update events e set slug = n.base, old_slugs = array[e.slug] from named n
where e.id = n.id and n.base <> '' and n.slug !~ ('^' || n.base || '(-[0-9]{1,2})?$')
  and not exists (select 1 from named other where other.id <> n.id and n.base in (other.slug, other.base));
