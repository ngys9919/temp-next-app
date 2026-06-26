import Link from "next/link";

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  baseUrl: string;
  queryParams?: Record<string, string>;
}

export default function Pagination({
  currentPage,
  totalPages,
  baseUrl,
  queryParams = {},
}: PaginationProps) {
  if (totalPages <= 1) return null;

  function buildUrl(page: number): string {
    const params = new URLSearchParams(queryParams);
    params.set("page", String(page));
    return `${baseUrl}?${params.toString()}`;
  }

  // Generate page numbers to display
  const pages: (number | "ellipsis")[] = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    pages.push(1);
    if (currentPage > 3) pages.push("ellipsis");
    for (
      let i = Math.max(2, currentPage - 1);
      i <= Math.min(totalPages - 1, currentPage + 1);
      i++
    ) {
      pages.push(i);
    }
    if (currentPage < totalPages - 2) pages.push("ellipsis");
    pages.push(totalPages);
  }

  return (
    <nav aria-label="Search results pagination" className="mt-8 flex justify-center">
      <ul className="flex items-center gap-1">
        <li>
          {currentPage > 1 ? (
            <Link
              href={buildUrl(currentPage - 1)}
              className="rounded-md px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
              aria-label="Previous page"
            >
              Previous
            </Link>
          ) : (
            <span
              className="rounded-md px-3 py-2 text-sm font-medium text-gray-300"
              aria-disabled="true"
            >
              Previous
            </span>
          )}
        </li>
        {pages.map((page, index) =>
          page === "ellipsis" ? (
            <li key={`ellipsis-${index}`}>
              <span className="px-2 py-2 text-sm text-gray-500">…</span>
            </li>
          ) : (
            <li key={page}>
              {page === currentPage ? (
                <span
                  className="rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white"
                  aria-current="page"
                >
                  {page}
                </span>
              ) : (
                <Link
                  href={buildUrl(page)}
                  className="rounded-md px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
                >
                  {page}
                </Link>
              )}
            </li>
          )
        )}
        <li>
          {currentPage < totalPages ? (
            <Link
              href={buildUrl(currentPage + 1)}
              className="rounded-md px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
              aria-label="Next page"
            >
              Next
            </Link>
          ) : (
            <span
              className="rounded-md px-3 py-2 text-sm font-medium text-gray-300"
              aria-disabled="true"
            >
              Next
            </span>
          )}
        </li>
      </ul>
    </nav>
  );
}
