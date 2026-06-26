import { getBooks, getBookById, getCategories } from "./catalog.service";

// Mock Prisma client
jest.mock("@/lib/prisma", () => ({
  __esModule: true,
  default: {
    book: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
    },
    category: {
      findMany: jest.fn(),
    },
  },
}));

import prisma from "@/lib/prisma";

const mockPrisma = prisma as jest.Mocked<typeof prisma>;

function createMockBook(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "book-1",
    title: "Test Book",
    author: "Test Author",
    isbn: "978-0-123456-0-0",
    publisher: "Test Publisher",
    publicationDate: new Date("2024-01-15"),
    pageCount: 320,
    genre: "Fiction",
    description: "A great book",
    coverImageUrl: "https://example.com/cover.jpg",
    price: 19.99,
    stockQuantity: 10,
    availabilityStatus: "In Stock",
    createdAt: new Date("2024-01-01"),
    updatedAt: new Date("2024-01-01"),
    categories: [
      {
        category: { id: "cat-1", name: "Fiction", slug: "fiction" },
      },
    ],
    ...overrides,
  };
}

describe("Catalog Service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getBooks", () => {
    it("should return paginated books with default options", async () => {
      const mockBooks = [createMockBook()];
      (mockPrisma.book.findMany as jest.Mock).mockResolvedValue(mockBooks);
      (mockPrisma.book.count as jest.Mock).mockResolvedValue(1);

      const result = await getBooks();

      expect(result.page).toBe(1);
      expect(result.limit).toBe(20);
      expect(result.total).toBe(1);
      expect(result.totalPages).toBe(1);
      expect(result.items).toHaveLength(1);
      expect(result.items[0].title).toBe("Test Book");
    });

    it("should cap limit at 20", async () => {
      (mockPrisma.book.findMany as jest.Mock).mockResolvedValue([]);
      (mockPrisma.book.count as jest.Mock).mockResolvedValue(0);

      await getBooks({ limit: 50 });

      expect(mockPrisma.book.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 20 })
      );
    });

    it("should enforce minimum limit of 1", async () => {
      (mockPrisma.book.findMany as jest.Mock).mockResolvedValue([]);
      (mockPrisma.book.count as jest.Mock).mockResolvedValue(0);

      await getBooks({ limit: 0 });

      expect(mockPrisma.book.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 1 })
      );
    });

    it("should enforce minimum page of 1", async () => {
      (mockPrisma.book.findMany as jest.Mock).mockResolvedValue([]);
      (mockPrisma.book.count as jest.Mock).mockResolvedValue(0);

      await getBooks({ page: -1 });

      expect(mockPrisma.book.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 0 })
      );
    });

    it("should calculate correct skip for pagination", async () => {
      (mockPrisma.book.findMany as jest.Mock).mockResolvedValue([]);
      (mockPrisma.book.count as jest.Mock).mockResolvedValue(0);

      await getBooks({ page: 3, limit: 10 });

      expect(mockPrisma.book.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 20, take: 10 })
      );
    });

    it("should filter by category slug", async () => {
      (mockPrisma.book.findMany as jest.Mock).mockResolvedValue([]);
      (mockPrisma.book.count as jest.Mock).mockResolvedValue(0);

      await getBooks({ category: "fiction" });

      expect(mockPrisma.book.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            categories: {
              some: {
                category: { slug: "fiction" },
              },
            },
          },
        })
      );
    });

    it("should sort by title ascending", async () => {
      (mockPrisma.book.findMany as jest.Mock).mockResolvedValue([]);
      (mockPrisma.book.count as jest.Mock).mockResolvedValue(0);

      await getBooks({ sortBy: "title" });

      expect(mockPrisma.book.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: [{ title: "asc" }],
        })
      );
    });

    it("should sort by price ascending", async () => {
      (mockPrisma.book.findMany as jest.Mock).mockResolvedValue([]);
      (mockPrisma.book.count as jest.Mock).mockResolvedValue(0);

      await getBooks({ sortBy: "price" });

      expect(mockPrisma.book.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: [{ price: "asc" }],
        })
      );
    });

    it("should sort by date descending", async () => {
      (mockPrisma.book.findMany as jest.Mock).mockResolvedValue([]);
      (mockPrisma.book.count as jest.Mock).mockResolvedValue(0);

      await getBooks({ sortBy: "date" });

      expect(mockPrisma.book.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: [{ publicationDate: "desc" }],
        })
      );
    });

    it("should default to createdAt desc for relevance sort", async () => {
      (mockPrisma.book.findMany as jest.Mock).mockResolvedValue([]);
      (mockPrisma.book.count as jest.Mock).mockResolvedValue(0);

      await getBooks({ sortBy: "relevance" });

      expect(mockPrisma.book.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: [{ createdAt: "desc" }],
        })
      );
    });

    it("should compute availability as 'In Stock' when stockQuantity > 0", async () => {
      const mockBooks = [createMockBook({ stockQuantity: 5 })];
      (mockPrisma.book.findMany as jest.Mock).mockResolvedValue(mockBooks);
      (mockPrisma.book.count as jest.Mock).mockResolvedValue(1);

      const result = await getBooks();

      expect(result.items[0].availabilityStatus).toBe("In Stock");
    });

    it("should compute availability as 'Out of Stock' when stockQuantity is 0", async () => {
      const mockBooks = [createMockBook({ stockQuantity: 0 })];
      (mockPrisma.book.findMany as jest.Mock).mockResolvedValue(mockBooks);
      (mockPrisma.book.count as jest.Mock).mockResolvedValue(1);

      const result = await getBooks();

      expect(result.items[0].availabilityStatus).toBe("Out of Stock");
    });

    it("should calculate totalPages correctly", async () => {
      (mockPrisma.book.findMany as jest.Mock).mockResolvedValue([]);
      (mockPrisma.book.count as jest.Mock).mockResolvedValue(45);

      const result = await getBooks({ limit: 20 });

      expect(result.totalPages).toBe(3);
    });
  });

  describe("getBookById", () => {
    it("should return a book when found", async () => {
      const mockBook = createMockBook();
      (mockPrisma.book.findUnique as jest.Mock).mockResolvedValue(mockBook);

      const result = await getBookById("book-1");

      expect(result).not.toBeNull();
      expect(result!.id).toBe("book-1");
      expect(result!.title).toBe("Test Book");
      expect(result!.price).toBe(19.99);
    });

    it("should return null when book is not found", async () => {
      (mockPrisma.book.findUnique as jest.Mock).mockResolvedValue(null);

      const result = await getBookById("nonexistent");

      expect(result).toBeNull();
    });

    it("should include categories in the query", async () => {
      (mockPrisma.book.findUnique as jest.Mock).mockResolvedValue(null);

      await getBookById("book-1");

      expect(mockPrisma.book.findUnique).toHaveBeenCalledWith({
        where: { id: "book-1" },
        include: {
          categories: {
            include: {
              category: true,
            },
          },
        },
      });
    });

    it("should compute availability from stockQuantity", async () => {
      const outOfStock = createMockBook({ stockQuantity: 0 });
      (mockPrisma.book.findUnique as jest.Mock).mockResolvedValue(outOfStock);

      const result = await getBookById("book-1");

      expect(result!.availabilityStatus).toBe("Out of Stock");
    });
  });

  describe("getCategories", () => {
    it("should return all categories", async () => {
      const mockCategories = [
        { id: "cat-1", name: "Fiction", slug: "fiction" },
        { id: "cat-2", name: "Non-Fiction", slug: "non-fiction" },
      ];
      (mockPrisma.category.findMany as jest.Mock).mockResolvedValue(
        mockCategories
      );

      const result = await getCategories();

      expect(result).toHaveLength(2);
      expect(result[0].name).toBe("Fiction");
      expect(result[1].slug).toBe("non-fiction");
    });

    it("should order categories by name ascending", async () => {
      (mockPrisma.category.findMany as jest.Mock).mockResolvedValue([]);

      await getCategories();

      expect(mockPrisma.category.findMany).toHaveBeenCalledWith({
        orderBy: { name: "asc" },
      });
    });

    it("should return empty array when no categories exist", async () => {
      (mockPrisma.category.findMany as jest.Mock).mockResolvedValue([]);

      const result = await getCategories();

      expect(result).toEqual([]);
    });
  });
});
