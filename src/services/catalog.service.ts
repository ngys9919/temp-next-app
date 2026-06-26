import prisma from "@/lib/prisma";
import type { Book, Category } from "@/types";

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface GetBooksOptions {
  page?: number;
  limit?: number;
  category?: string;
  sortBy?: "title" | "price" | "date" | "relevance";
  sortOrder?: "asc" | "desc";
}

type OrderByClause = Record<string, "asc" | "desc">;

function buildOrderBy(
  sortBy?: string,
  sortOrder?: "asc" | "desc"
): OrderByClause[] {
  switch (sortBy) {
    case "title":
      return [{ title: sortOrder ?? "asc" }];
    case "price":
      return [{ price: sortOrder ?? "asc" }];
    case "date":
      return [{ publicationDate: sortOrder ?? "desc" }];
    case "relevance":
    default:
      return [{ createdAt: "desc" }];
  }
}

function computeAvailabilityStatus(
  stockQuantity: number
): "In Stock" | "Out of Stock" {
  return stockQuantity > 0 ? "In Stock" : "Out of Stock";
}

function mapBookToDto(book: {
  id: string;
  title: string;
  author: string;
  isbn: string;
  publisher: string | null;
  publicationDate: Date | null;
  pageCount: number | null;
  genre: string | null;
  description: string | null;
  coverImageUrl: string | null;
  price: unknown;
  stockQuantity: number;
  availabilityStatus: string;
  createdAt: Date;
  updatedAt: Date;
  categories?: { category: { id: string; name: string; slug: string } }[];
}): Book {
  return {
    id: book.id,
    title: book.title,
    author: book.author,
    isbn: book.isbn,
    publisher: book.publisher ?? "",
    publicationDate: book.publicationDate
      ? book.publicationDate.toISOString().split("T")[0]
      : "",
    pageCount: book.pageCount ?? 0,
    genre: book.genre ?? "",
    description: book.description ?? "",
    coverImageUrl: book.coverImageUrl,
    price: Number(book.price),
    stockQuantity: book.stockQuantity,
    availabilityStatus: computeAvailabilityStatus(book.stockQuantity),
    createdAt: book.createdAt.toISOString(),
    updatedAt: book.updatedAt.toISOString(),
  };
}

export async function getBooks(
  options: GetBooksOptions = {}
): Promise<PaginatedResult<Book>> {
  const page = Math.max(1, options.page ?? 1);
  const limit = Math.min(20, Math.max(1, options.limit ?? 20));
  const skip = (page - 1) * limit;

  const orderBy = buildOrderBy(options.sortBy, options.sortOrder);

  const where: Record<string, unknown> = {};

  if (options.category) {
    where.categories = {
      some: {
        category: {
          slug: options.category,
        },
      },
    };
  }

  const [books, total] = await Promise.all([
    prisma.book.findMany({
      where,
      orderBy,
      skip,
      take: limit,
      include: {
        categories: {
          include: {
            category: true,
          },
        },
      },
    }),
    prisma.book.count({ where }),
  ]);

  const items = books.map(mapBookToDto);

  return {
    items,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  };
}

export async function getBookById(id: string): Promise<Book | null> {
  const book = await prisma.book.findUnique({
    where: { id },
    include: {
      categories: {
        include: {
          category: true,
        },
      },
    },
  });

  if (!book) {
    return null;
  }

  return mapBookToDto(book);
}

export async function getCategories(): Promise<Category[]> {
  const categories = await prisma.category.findMany({
    orderBy: { name: "asc" },
  });

  return categories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    slug: cat.slug,
  }));
}
