import { Metadata } from "next";
import { search, SearchMode } from "@/services/search.service";
import BookCard from "@/components/BookCard";
import Pagination from "@/components/Pagination";
import SearchForm from "@/components/SearchForm";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Search Books - Online Bookstore",
  description: "Search our catalog by title, author, or ISBN",
};

interface SearchPageProps {
  searchParams: {
    q?: string;
    mode?: string;
    page?: string;
  };
}

function isValidMode(mode: string | undefined): mode is SearchMode {
  return mode === "title" || mode === "author" || mode === "isbn" || mode === "all";
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const query = searchParams.q ?? "";
  const mode: SearchMode = isValidMode(searchParams.mode)
    ? searchParams.mode
    : "all";
  const page = Math.max(1, parseInt(searchParams.page ?? "1", 10) || 1);

  const hasQuery = query.trim().length > 0;

  let results = null;
  let error: string | null = null;

  if (hasQuery) {
    try {
      results = await search(query, { mode, page });
    } catch (err) {
      if (err instanceof Error && err.name === "SearchValidationError") {
        error = err.message;
      } else {
        error = "An error occurred while searching. Please try again.";
      }
    }
  }

  // Build query params for pagination links
  const paginationParams: Record<string, string> = {};
  if (query) paginationParams.q = query;
  if (mode !== "all") paginationParams.mode = mode;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Search Books</h1>

      <SearchForm initialQuery={query} initialMode={mode} />

      <div className="mt-8" aria-live="polite" aria-atomic="true">
        {!hasQuery && !error && (
          <div className="text-center py-12">
            <svg
              className="mx-auto h-16 w-16 text-gray-300"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
            <p className="mt-4 text-gray-600">
              Enter a search term to find books by title, author, or ISBN.
            </p>
          </div>
        )}

        {error && (
          <div className="rounded-md bg-red-50 p-4" role="alert">
            <p className="text-sm text-red-700">{error}</p>
          </div>
        )}

        {results && results.items.length > 0 && (
          <>
            <p className="text-sm text-gray-600 mb-4">
              Showing {results.items.length} of {results.total} results for{" "}
              <span className="font-medium">&ldquo;{results.query}&rdquo;</span>
            </p>

            {results.suggestions.length > 0 && (
              <div className="mb-4 rounded-md bg-blue-50 p-3">
                <p className="text-sm text-blue-800">
                  Did you mean:{" "}
                  {results.suggestions.map((suggestion, index) => (
                    <span key={suggestion}>
                      <Link
                        href={`/search?q=${encodeURIComponent(suggestion)}${mode !== "all" ? `&mode=${mode}` : ""}`}
                        className="font-medium text-blue-600 hover:text-blue-800 underline"
                      >
                        {suggestion}
                      </Link>
                      {index < results!.suggestions.length - 1 && ", "}
                    </span>
                  ))}
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {results.items.map((book) => (
                <BookCard key={book.id} book={book} />
              ))}
            </div>

            <Pagination
              currentPage={results.page}
              totalPages={results.totalPages}
              baseUrl="/search"
              queryParams={paginationParams}
            />
          </>
        )}

        {results && results.items.length === 0 && (
          <div className="text-center py-12">
            <svg
              className="mx-auto h-16 w-16 text-gray-300"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <p className="mt-4 text-lg font-medium text-gray-900">
              No results found for &ldquo;{results.query}&rdquo;
            </p>
            <p className="mt-2 text-sm text-gray-600">
              Try adjusting your search term or changing the search mode.
            </p>

            {results.suggestions.length > 0 && (
              <div className="mt-4">
                <p className="text-sm text-gray-700">Did you mean:</p>
                <ul className="mt-2 flex flex-wrap justify-center gap-2">
                  {results.suggestions.map((suggestion) => (
                    <li key={suggestion}>
                      <Link
                        href={`/search?q=${encodeURIComponent(suggestion)}${mode !== "all" ? `&mode=${mode}` : ""}`}
                        className="inline-block rounded-full bg-blue-100 px-4 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-200"
                      >
                        {suggestion}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-6">
              <Link
                href="/books"
                className="text-sm font-medium text-blue-600 hover:text-blue-800"
              >
                Browse all books →
              </Link>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
