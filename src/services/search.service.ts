import { Book } from "@/types";

// Type for the Prisma client interface we depend on
export interface SearchPrismaClient {
  $queryRaw<T = unknown>(
    query: TemplateStringsArray,
    ...values: unknown[]
  ): Promise<T>;
}

// Lazy-load prisma to avoid issues in test environments
function getDefaultClient(): SearchPrismaClient {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { default: prisma } = require("@/lib/prisma");
  return prisma;
}

export type SearchMode = "title" | "author" | "isbn" | "all";

export interface SearchOptions {
  mode?: SearchMode;
  page?: number;
  limit?: number;
}

export interface SearchResult {
  items: Book[];
  total: number;
  page: number;
  totalPages: number;
  query: string;
  suggestions: string[];
}

export class SearchValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SearchValidationError";
  }
}

function mapBookRow(row: Record<string, unknown>): Book {
  return {
    id: row.id as string,
    title: row.title as string,
    author: row.author as string,
    isbn: row.isbn as string,
    publisher: (row.publisher as string) ?? "",
    publicationDate: row.publication_date
      ? new Date(row.publication_date as string).toISOString().split("T")[0]
      : "",
    pageCount: (row.page_count as number) ?? 0,
    genre: (row.genre as string) ?? "",
    description: (row.description as string) ?? "",
    coverImageUrl: (row.cover_image_url as string) ?? null,
    price: Number(row.price),
    stockQuantity: row.stock_quantity as number,
    availabilityStatus:
      (row.stock_quantity as number) > 0 ? "In Stock" : "Out of Stock",
    createdAt: new Date(row.created_at as string).toISOString(),
    updatedAt: new Date(row.updated_at as string).toISOString(),
  };
}

/**
 * Validates that a search query is non-empty and not just whitespace.
 * Throws SearchValidationError if invalid.
 */
function validateQuery(query: string): void {
  if (!query || query.trim().length === 0) {
    throw new SearchValidationError(
      "A search term of at least 1 character is required"
    );
  }
}

/**
 * Search for books using PostgreSQL full-text search, ILIKE partial matching,
 * or exact ISBN match depending on the search mode.
 */
export async function search(
  query: string,
  options: SearchOptions = {},
  client: SearchPrismaClient = getDefaultClient()
): Promise<SearchResult> {
  validateQuery(query);

  const mode: SearchMode = options.mode ?? "all";
  const page = Math.max(1, options.page ?? 1);
  const limit = Math.min(20, Math.max(1, options.limit ?? 20));
  const offset = (page - 1) * limit;
  const trimmedQuery = query.trim();

  let items: Book[];
  let total: number;

  switch (mode) {
    case "title":
      ({ items, total } = await searchByTitle(
        trimmedQuery,
        limit,
        offset,
        client
      ));
      break;
    case "author":
      ({ items, total } = await searchByAuthor(
        trimmedQuery,
        limit,
        offset,
        client
      ));
      break;
    case "isbn":
      ({ items, total } = await searchByIsbn(trimmedQuery, client));
      break;
    case "all":
    default:
      ({ items, total } = await searchFullText(
        trimmedQuery,
        limit,
        offset,
        client
      ));
      break;
  }

  const totalPages = Math.ceil(total / limit);

  let suggestions: string[] = [];
  if (items.length === 0) {
    suggestions = await suggestCorrections(trimmedQuery, client);
  }

  return {
    items,
    total,
    page,
    totalPages,
    query: trimmedQuery,
    suggestions,
  };
}

/**
 * Search books by title using case-insensitive partial matching (ILIKE).
 */
async function searchByTitle(
  query: string,
  limit: number,
  offset: number,
  client: SearchPrismaClient
): Promise<{ items: Book[]; total: number }> {
  const pattern = `%${query}%`;

  const countResult = await client.$queryRaw<[{ count: bigint }]>`
    SELECT COUNT(*) as count FROM books WHERE title ILIKE ${pattern}
  `;
  const total = Number(countResult[0].count);

  const rows = await client.$queryRaw<Record<string, unknown>[]>`
    SELECT * FROM books WHERE title ILIKE ${pattern}
    ORDER BY title ASC
    LIMIT ${limit} OFFSET ${offset}
  `;

  return { items: rows.map(mapBookRow), total };
}

/**
 * Search books by author using case-insensitive partial matching (ILIKE).
 */
async function searchByAuthor(
  query: string,
  limit: number,
  offset: number,
  client: SearchPrismaClient
): Promise<{ items: Book[]; total: number }> {
  const pattern = `%${query}%`;

  const countResult = await client.$queryRaw<[{ count: bigint }]>`
    SELECT COUNT(*) as count FROM books WHERE author ILIKE ${pattern}
  `;
  const total = Number(countResult[0].count);

  const rows = await client.$queryRaw<Record<string, unknown>[]>`
    SELECT * FROM books WHERE author ILIKE ${pattern}
    ORDER BY author ASC
    LIMIT ${limit} OFFSET ${offset}
  `;

  return { items: rows.map(mapBookRow), total };
}

/**
 * Search books by ISBN using exact match.
 */
async function searchByIsbn(
  query: string,
  client: SearchPrismaClient
): Promise<{ items: Book[]; total: number }> {
  const rows = await client.$queryRaw<Record<string, unknown>[]>`
    SELECT * FROM books WHERE isbn = ${query}
  `;

  return { items: rows.map(mapBookRow), total: rows.length };
}

/**
 * Full-text search using PostgreSQL tsvector/tsquery for the "all" mode.
 * Falls back to ILIKE on title/author if tsquery yields no results.
 */
async function searchFullText(
  query: string,
  limit: number,
  offset: number,
  client: SearchPrismaClient
): Promise<{ items: Book[]; total: number }> {
  // Convert query to tsquery format: split words and join with &
  const tsQueryTerms = query
    .split(/\s+/)
    .filter((t) => t.length > 0)
    .map((t) => `${t}:*`)
    .join(" & ");

  // Try full-text search first
  const countResult = await client.$queryRaw<[{ count: bigint }]>`
    SELECT COUNT(*) as count FROM books
    WHERE search_vector @@ to_tsquery('english', ${tsQueryTerms})
  `;
  let total = Number(countResult[0].count);

  if (total > 0) {
    const rows = await client.$queryRaw<Record<string, unknown>[]>`
      SELECT *, ts_rank(search_vector, to_tsquery('english', ${tsQueryTerms})) as rank
      FROM books
      WHERE search_vector @@ to_tsquery('english', ${tsQueryTerms})
      ORDER BY rank DESC
      LIMIT ${limit} OFFSET ${offset}
    `;
    return { items: rows.map(mapBookRow), total };
  }

  // Fallback: ILIKE on title or author
  const pattern = `%${query}%`;
  const fallbackCount = await client.$queryRaw<[{ count: bigint }]>`
    SELECT COUNT(*) as count FROM books
    WHERE title ILIKE ${pattern} OR author ILIKE ${pattern}
  `;
  total = Number(fallbackCount[0].count);

  const rows = await client.$queryRaw<Record<string, unknown>[]>`
    SELECT * FROM books
    WHERE title ILIKE ${pattern} OR author ILIKE ${pattern}
    ORDER BY title ASC
    LIMIT ${limit} OFFSET ${offset}
  `;

  return { items: rows.map(mapBookRow), total };
}

/**
 * Suggest spelling corrections using pg_trgm similarity function.
 * Returns up to 3 suggestions of book titles or authors similar to the query.
 */
export async function suggestCorrections(
  query: string,
  client: SearchPrismaClient = getDefaultClient()
): Promise<string[]> {
  if (!query || query.trim().length === 0) {
    return [];
  }

  const trimmedQuery = query.trim();

  const suggestions = await client.$queryRaw<{ suggestion: string }[]>`
    SELECT DISTINCT title as suggestion FROM books
    WHERE similarity(title, ${trimmedQuery}) > 0.3
    UNION
    SELECT DISTINCT author as suggestion FROM books
    WHERE similarity(author, ${trimmedQuery}) > 0.3
    ORDER BY suggestion
    LIMIT 3
  `;

  return suggestions.map((s) => s.suggestion);
}
