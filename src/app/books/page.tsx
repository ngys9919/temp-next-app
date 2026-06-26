import { getBooks, getCategories } from "@/services/catalog.service";
import BookCard from "@/components/BookCard";
import Pagination from "@/components/Pagination";
import Breadcrumbs from "@/components/Breadcrumbs";
import Link from "next/link";

interface BooksPageProps {
  searchParams: {
    page?: string;
    category?: string;
    sortBy?: string;
  };
}

const SORT_OPTIONS = [
  { value: "relevance", label: "Relevance" },
  { value: "title", label: "Title (A-Z)" },
  { value: "price", label: "Price (Low to High)" },
  { value: "date", label: "Date (Newest First)" },
] as const;

export default async function BooksPage({ searchParams }: BooksPageProps) {
  const page = Math.max(1, parseInt(searchParams.page || "1", 10) || 1);
  const category = searchParams.category || undefined;
  const sortBy = (searchParams.sortBy || "relevance") as
    | "title"
    | "price"
    | "date"
    | "relevance";

  const [booksResult, categories] = await Promise.all([
    getBooks({ page, category, sortBy }),
    getCategories(),
  ]);

  // Build query params for pagination (excluding page, which Pagination adds)
  const paginationQueryParams: Record<string, string> = {};
  if (category) paginationQueryParams.category = category;
  if (sortBy !== "relevance") paginationQueryParams.sortBy = sortBy;

  function buildCategoryHref(slug?: string): string {
    const params = new URLSearchParams();
    if (slug) params.set("category", slug);
    if (sortBy !== "relevance") params.set("sortBy", sortBy);
    const qs = params.toString();
    return `/books${qs ? `?${qs}` : ""}`;
  }

  function buildSortHref(sort: string): string {
    const params = new URLSearchParams();
    if (category) params.set("category", category);
    if (sort !== "relevance") params.set("sortBy", sort);
    const qs = params.toString();
    return `/books${qs ? `?${qs}` : ""}`;
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumbs items={[{ label: "Books" }]} />
      <h1 className="text-3xl font-bold text-gray-900 mb-8">Book Catalog</h1>

      <div className="flex flex-col lg:flex-row gap-8">
        {/* Category filter sidebar */}
        <aside className="w-full lg:w-64 flex-shrink-0" aria-label="Category filters">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Categories</h2>
          <nav aria-label="Category navigation">
            <ul className="space-y-1">
              <li>
                <Link
                  href={buildCategoryHref()}
                  className={`block rounded-md px-3 py-2 text-sm font-medium transition ${
                    !category
                      ? "bg-blue-100 text-blue-800"
                      : "text-gray-700 hover:bg-gray-100"
                  }`}
                  aria-current={!category ? "page" : undefined}
                >
                  All Books
                </Link>
              </li>
              {categories.map((cat) => (
                <li key={cat.id}>
                  <Link
                    href={buildCategoryHref(cat.slug)}
                    className={`block rounded-md px-3 py-2 text-sm font-medium transition ${
                      category === cat.slug
                        ? "bg-blue-100 text-blue-800"
                        : "text-gray-700 hover:bg-gray-100"
                    }`}
                    aria-current={category === cat.slug ? "page" : undefined}
                  >
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        {/* Main content */}
        <div className="flex-1">
          {/* Sort dropdown */}
          <div className="flex items-center justify-between mb-6">
            <p className="text-sm text-gray-600">
              {booksResult.total} {booksResult.total === 1 ? "book" : "books"} found
            </p>
            <div className="flex items-center gap-2">
              <label htmlFor="sort-select" className="text-sm text-gray-600">
                Sort by:
              </label>
              <SortDropdown
                currentSort={sortBy}
                category={category}
                buildSortHref={buildSortHref}
              />
            </div>
          </div>

          {/* Book grid or empty state */}
          {booksResult.items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <svg
                className="h-16 w-16 text-gray-300 mb-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
                />
              </svg>
              <p className="text-lg font-medium text-gray-900">
                No books found for this category
              </p>
              <p className="mt-2 text-sm text-gray-600">
                Try selecting a different category or{" "}
                <Link href="/books" className="text-blue-600 hover:underline">
                  browse all books
                </Link>
                .
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {booksResult.items.map((book) => (
                  <BookCard key={book.id} book={book} />
                ))}
              </div>

              <Pagination
                currentPage={booksResult.page}
                totalPages={booksResult.totalPages}
                baseUrl="/books"
                queryParams={paginationQueryParams}
              />
            </>
          )}
        </div>
      </div>
    </main>
  );
}

function SortDropdown({
  currentSort,
  buildSortHref,
}: {
  currentSort: string;
  category?: string;
  buildSortHref: (sort: string) => string;
}) {
  return (
    <nav aria-label="Sort options">
      <ul className="flex gap-1">
        {SORT_OPTIONS.map((option) => (
          <li key={option.value}>
            <Link
              href={buildSortHref(option.value)}
              className={`inline-flex items-center rounded-md px-3 py-1.5 text-xs font-medium transition ${
                currentSort === option.value
                  ? "bg-blue-600 text-white"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
              aria-current={currentSort === option.value ? "page" : undefined}
            >
              {option.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
