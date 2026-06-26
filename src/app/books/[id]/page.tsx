import { notFound } from "next/navigation";
import Image from "next/image";
import { getBookById } from "@/services/catalog.service";
import Breadcrumbs from "@/components/Breadcrumbs";

interface BookDetailPageProps {
  params: {
    id: string;
  };
}

export default async function BookDetailPage({ params }: BookDetailPageProps) {
  const book = await getBookById(params.id);

  if (!book) {
    notFound();
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumbs
        items={[
          { label: "Books", href: "/books" },
          { label: book.title },
        ]}
      />

      <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:gap-12">
        {/* Book cover */}
        <div className="relative aspect-[2/3] w-full max-w-md mx-auto overflow-hidden rounded-lg bg-gray-100">
          {book.coverImageUrl ? (
            <Image
              src={book.coverImageUrl}
              alt={`Cover of ${book.title}`}
              fill
              sizes="(max-width: 768px) 100vw, 50vw"
              className="object-cover"
              priority
            />
          ) : (
            <div
              className="flex h-full w-full flex-col items-center justify-center bg-gray-200"
              aria-label="No cover image available"
            >
              <svg
                className="h-24 w-24 text-gray-400"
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
              <span className="mt-2 text-sm text-gray-500">No cover image</span>
            </div>
          )}
        </div>

        {/* Book details */}
        <div>
          <h1 className="text-3xl font-bold text-gray-900">{book.title}</h1>
          <p className="mt-2 text-lg text-gray-600">by {book.author}</p>

          <div className="mt-4 flex items-center gap-4">
            <span className="text-2xl font-bold text-gray-900">
              ${book.price.toFixed(2)}
            </span>
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-medium ${
                book.availabilityStatus === "In Stock"
                  ? "bg-green-100 text-green-800"
                  : book.availabilityStatus === "Pre-order"
                    ? "bg-blue-100 text-blue-800"
                    : "bg-red-100 text-red-800"
              }`}
            >
              {book.availabilityStatus}
            </span>
          </div>

          {/* Add to Cart button */}
          <div className="mt-6">
            <button
              type="button"
              className="inline-flex items-center rounded-md bg-blue-600 px-6 py-3 text-base font-medium text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:bg-gray-400 disabled:cursor-not-allowed"
              disabled={book.availabilityStatus === "Out of Stock"}
              aria-label={
                book.availabilityStatus === "Out of Stock"
                  ? "Out of stock - cannot add to cart"
                  : `Add ${book.title} to cart`
              }
            >
              {book.availabilityStatus === "Out of Stock"
                ? "Out of Stock"
                : "Add to Cart"}
            </button>
          </div>

          {/* Description */}
          {book.description && (
            <div className="mt-8">
              <h2 className="text-lg font-semibold text-gray-900">Description</h2>
              <p className="mt-2 text-gray-700 leading-relaxed">
                {book.description}
              </p>
            </div>
          )}

          {/* Book details table */}
          <div className="mt-8">
            <h2 className="text-lg font-semibold text-gray-900">Book Details</h2>
            <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm font-medium text-gray-500">ISBN</dt>
                <dd className="mt-1 text-sm text-gray-900">{book.isbn}</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-gray-500">Publisher</dt>
                <dd className="mt-1 text-sm text-gray-900">
                  {book.publisher || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-gray-500">
                  Publication Date
                </dt>
                <dd className="mt-1 text-sm text-gray-900">
                  {book.publicationDate
                    ? new Date(book.publicationDate).toLocaleDateString("en-US", {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })
                    : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-gray-500">Page Count</dt>
                <dd className="mt-1 text-sm text-gray-900">
                  {book.pageCount > 0 ? `${book.pageCount} pages` : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-gray-500">Genre</dt>
                <dd className="mt-1 text-sm text-gray-900">
                  {book.genre || "—"}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </main>
  );
}
