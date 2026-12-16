-- Note rapide per categoria: a note with rows here is offered only on dishes
-- of those categories; a note with none is offered everywhere (the default,
-- so the house's existing notes keep showing until someone narrows them).
-- Cascades both ways: deleting a category just widens its notes back.
create table line_note_categories (
  note_id uuid not null references line_notes(id) on delete cascade,
  category_id uuid not null references categories(id) on delete cascade,
  primary key (note_id, category_id)
);

create index line_note_categories_category_idx on line_note_categories (category_id);
