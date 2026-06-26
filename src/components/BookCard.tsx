import { Book } from "@/types";
import Link from "next/link";
import Image from "next/image";

interface BookCardProps {
  book: Book;
}

export default function BookCard({ book }: BookCardProps) {
  return (
    <Link
      href={`/books/${book.id}`}
      className="group block rounded-lg border border-gray-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-md bg-gray-100">
        {book.coverImageUrl ? (
          <Image
            src={book.coverImageUrl}
            alt={`Cover of ${book.title}`}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
            className="object-cover transition-transform group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gray-200 text-gray-400">
            <svg
              className="h-12 w-12"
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
          </div>
        )}
      </div>
      <div className="mt-3">
        <h3 className="text-sm font-semibold text-gray-900 line-clamp-2 group-hover:text-blue-600">
          {book.title}
        </h3>
        <p className="mt-1 text-sm text-gray-600">{book.author}</p>
        <div className="mt-2 flex items-center justify-between">
          <span className="text-base font-bold text-gray-900">
            ${book.price.toFixed(2)}
          </span>
          <span
            className={`text-xs font-medium ${
              book.availabilityStatus === "In Stock"
                ? "text-green-600"
                : book.availabilityStatus === "Pre-order"
                  ? "text-blue-600"
                  : "text-red-600"
            }`}
          >
            {book.availabilityStatus}
          </span>
        </div>
      </div>
    </Link>
  );
}
