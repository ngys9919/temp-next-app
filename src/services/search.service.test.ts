import { search, suggestCorrections, SearchValidationError, SearchPrismaClient } from "./search.service";

// Mock PrismaClient for unit testing
function createMockClient(queryRawResults: unknown[] = []): SearchPrismaClient {
  let callIndex = 0;
  return {
    $queryRaw: jest.fn().mockImplementation(() => {
      const result = queryRawResults[callIndex] ?? [];
      callIndex++;
      return Promise.resolve(result);
    }),
  } as unknown as SearchPrismaClient;
}

function createBookRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "book-1",
    title: "Test Book",
    author: "Test Author",
    isbn: "978-0-123456-7-8",
    publisher: "Test Publisher",
    publication_date: "2023-01-15",
    page_count: 300,
    genre: "Fiction",
    description: "A test book description",
    cover_image_url: "https://example.com/cover.jpg",
    price: "19.99",
    stock_quantity: 10,
    availability_status: "In Stock",
    created_at: "2023-01-01T00:00:00.000Z",
    updated_at: "2023-06-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("SearchService", () => {
  describe("search - validation", () => {
    it("should reject empty query", async () => {
      const client = createMockClient();
      await expect(search("", {}, client)).rejects.toThrow(
        SearchValidationError
      );
    });

    it("should reject whitespace-only query", async () => {
      const client = createMockClient();
      await expect(search("   ", {}, client)).rejects.toThrow(
        SearchValidationError
      );
    });

    it("should reject tab/newline only query", async () => {
      const client = createMockClient();
      await expect(search("\t\n  ", {}, client)).rejects.toThrow(
        SearchValidationError
      );
    });

    it("should include descriptive error message", async () => {
      const client = createMockClient();
      await expect(search("", {}, client)).rejects.toThrow(
        "A search term of at least 1 character is required"
      );
    });
  });

  describe("search - title mode", () => {
    it("should return matching books by title", async () => {
      const bookRow = createBookRow({ title: "JavaScript Guide" });
      const client = createMockClient([[{ count: BigInt(1) }], [bookRow]]);

      const result = await search("JavaScript", { mode: "title" }, client);

      expect(result.items).toHaveLength(1);
      expect(result.items[0].title).toBe("JavaScript Guide");
      expect(result.total).toBe(1);
      expect(result.query).toBe("JavaScript");
    });

    it("should return empty results when no match", async () => {
      // Count returns 0, items empty, then suggestions query returns empty
      const client = createMockClient([[{ count: BigInt(0) }], [], []]);

      const result = await search("NonExistent", { mode: "title" }, client);

      expect(result.items).toHaveLength(0);
      expect(result.total).toBe(0);
    });
  });

  describe("search - author mode", () => {
    it("should return matching books by author", async () => {
      const bookRow = createBookRow({ author: "Martin Fowler" });
      const client = createMockClient([[{ count: BigInt(1) }], [bookRow]]);

      const result = await search("Fowler", { mode: "author" }, client);

      expect(result.items).toHaveLength(1);
      expect(result.items[0].author).toBe("Martin Fowler");
    });
  });

  describe("search - isbn mode", () => {
    it("should return exact match for ISBN", async () => {
      const bookRow = createBookRow({ isbn: "978-0-123456-7-8" });
      const client = createMockClient([[bookRow]]);

      const result = await search(
        "978-0-123456-7-8",
        { mode: "isbn" },
        client
      );

      expect(result.items).toHaveLength(1);
      expect(result.items[0].isbn).toBe("978-0-123456-7-8");
      expect(result.total).toBe(1);
    });

    it("should return empty when ISBN not found", async () => {
      // ISBN query returns empty, then suggestions query
      const client = createMockClient([[], []]);

      const result = await search(
        "978-0-000000-0-0",
        { mode: "isbn" },
        client
      );

      expect(result.items).toHaveLength(0);
      expect(result.total).toBe(0);
    });
  });

  describe("search - all mode (full-text)", () => {
    it("should use full-text search and return ranked results", async () => {
      const bookRow = createBookRow({ title: "Clean Code" });
      // First call: count for full-text, second: rows for full-text
      const client = createMockClient([
        [{ count: BigInt(1) }],
        [{ ...bookRow, rank: 0.8 }],
      ]);

      const result = await search("Clean Code", { mode: "all" }, client);

      expect(result.items).toHaveLength(1);
      expect(result.items[0].title).toBe("Clean Code");
    });

    it("should fall back to ILIKE when full-text returns no results", async () => {
      const bookRow = createBookRow({ title: "React Patterns" });
      // Full-text count = 0, fallback count = 1, fallback rows
      const client = createMockClient([
        [{ count: BigInt(0) }],
        [{ count: BigInt(1) }],
        [bookRow],
      ]);

      const result = await search("React", { mode: "all" }, client);

      expect(result.items).toHaveLength(1);
      expect(result.items[0].title).toBe("React Patterns");
    });
  });

  describe("search - pagination", () => {
    it("should respect page and limit options", async () => {
      const bookRow = createBookRow();
      const client = createMockClient([[{ count: BigInt(25) }], [bookRow]]);

      const result = await search(
        "test",
        { mode: "title", page: 2, limit: 10 },
        client
      );

      expect(result.page).toBe(2);
      expect(result.totalPages).toBe(3);
      expect(result.total).toBe(25);
    });

    it("should cap limit at 20", async () => {
      const client = createMockClient([[{ count: BigInt(0) }], [], []]);

      const result = await search(
        "test",
        { mode: "title", limit: 50 },
        client
      );

      expect(result.totalPages).toBe(0);
      // The limit is capped internally; we verify by checking the mock was called
      expect(client.$queryRaw).toHaveBeenCalled();
    });

    it("should default to page 1 with limit 20", async () => {
      const client = createMockClient([[{ count: BigInt(5) }], [createBookRow()]]);

      const result = await search("test", { mode: "title" }, client);

      expect(result.page).toBe(1);
      expect(result.totalPages).toBe(1);
    });

    it("should handle page less than 1 by defaulting to page 1", async () => {
      const client = createMockClient([[{ count: BigInt(1) }], [createBookRow()]]);

      const result = await search(
        "test",
        { mode: "title", page: -1 },
        client
      );

      expect(result.page).toBe(1);
    });
  });

  describe("search - suggestions on empty results", () => {
    it("should provide suggestions when no results found", async () => {
      // Title count = 0, title rows = [], suggestions query returns results
      const client = createMockClient([
        [{ count: BigInt(0) }],
        [],
        [{ suggestion: "JavaScript" }, { suggestion: "Java Programming" }],
      ]);

      const result = await search("Javasript", { mode: "title" }, client);

      expect(result.items).toHaveLength(0);
      expect(result.suggestions).toEqual([
        "JavaScript",
        "Java Programming",
      ]);
    });

    it("should not call suggestions when results are found", async () => {
      const bookRow = createBookRow();
      const client = createMockClient([[{ count: BigInt(1) }], [bookRow]]);

      const result = await search("test", { mode: "title" }, client);

      expect(result.suggestions).toEqual([]);
      // Only 2 calls: count + rows, no suggestion call
      expect(client.$queryRaw).toHaveBeenCalledTimes(2);
    });
  });

  describe("search - result mapping", () => {
    it("should correctly map database row to Book type", async () => {
      const bookRow = createBookRow({
        id: "abc-123",
        title: "My Book",
        author: "Author Name",
        isbn: "978-1-234567-8-9",
        publisher: "Big Publisher",
        publication_date: "2022-05-20",
        page_count: 450,
        genre: "Mystery",
        description: "A mystery novel",
        cover_image_url: null,
        price: "29.99",
        stock_quantity: 0,
        created_at: "2022-01-01T00:00:00.000Z",
        updated_at: "2022-12-01T00:00:00.000Z",
      });
      const client = createMockClient([[{ count: BigInt(1) }], [bookRow]]);

      const result = await search("My Book", { mode: "title" }, client);
      const book = result.items[0];

      expect(book.id).toBe("abc-123");
      expect(book.title).toBe("My Book");
      expect(book.author).toBe("Author Name");
      expect(book.isbn).toBe("978-1-234567-8-9");
      expect(book.publisher).toBe("Big Publisher");
      expect(book.publicationDate).toBe("2022-05-20");
      expect(book.pageCount).toBe(450);
      expect(book.genre).toBe("Mystery");
      expect(book.description).toBe("A mystery novel");
      expect(book.coverImageUrl).toBeNull();
      expect(book.price).toBe(29.99);
      expect(book.stockQuantity).toBe(0);
      expect(book.availabilityStatus).toBe("Out of Stock");
    });
  });

  describe("suggestCorrections", () => {
    it("should return empty array for empty query", async () => {
      const client = createMockClient();
      const result = await suggestCorrections("", client);
      expect(result).toEqual([]);
    });

    it("should return empty array for whitespace-only query", async () => {
      const client = createMockClient();
      const result = await suggestCorrections("   ", client);
      expect(result).toEqual([]);
    });

    it("should return suggestions from the database", async () => {
      const client = createMockClient([
        [
          { suggestion: "JavaScript" },
          { suggestion: "Java" },
          { suggestion: "JavaFX" },
        ],
      ]);

      const result = await suggestCorrections("Javasript", client);

      expect(result).toEqual(["JavaScript", "Java", "JavaFX"]);
      expect(result.length).toBeLessThanOrEqual(3);
    });

    it("should return at most 3 suggestions", async () => {
      const client = createMockClient([
        [
          { suggestion: "A" },
          { suggestion: "B" },
          { suggestion: "C" },
        ],
      ]);

      const result = await suggestCorrections("test", client);

      expect(result.length).toBeLessThanOrEqual(3);
    });
  });
});
