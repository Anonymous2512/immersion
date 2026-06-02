-- A renamed event's previous student link must stop working, so earlier slugs are no longer kept.
alter table events drop column old_slugs;
