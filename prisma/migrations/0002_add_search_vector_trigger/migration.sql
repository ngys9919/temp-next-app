-- Create function to update search_vector
CREATE OR REPLACE FUNCTION books_search_vector_update() RETURNS trigger AS $$
BEGIN
  NEW.search_vector := to_tsvector('english', NEW.title || ' ' || NEW.author || ' ' || COALESCE(NEW.description, ''));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to auto-update search_vector on insert or update
CREATE TRIGGER books_search_vector_trigger
  BEFORE INSERT OR UPDATE OF title, author, description
  ON "books"
  FOR EACH ROW
  EXECUTE FUNCTION books_search_vector_update();

-- Backfill existing rows (if any)
UPDATE "books"
SET
    search_vector = to_tsvector (
        'english',
        title || ' ' || author || ' ' || COALESCE(description, '')
    );