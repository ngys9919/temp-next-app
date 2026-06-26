"use client";

import { useRouter } from "next/navigation";
import { useState, FormEvent } from "react";
import { SearchMode } from "@/services/search.service";

interface SearchFormProps {
  initialQuery?: string;
  initialMode?: SearchMode;
}

export default function SearchForm({
  initialQuery = "",
  initialMode = "all",
}: SearchFormProps) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [mode, setMode] = useState<SearchMode>(initialMode);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();

    if (!query || query.trim().length === 0) {
      setError("A search term of at least 1 character is required");
      return;
    }

    setError(null);
    const params = new URLSearchParams();
    params.set("q", query.trim());
    if (mode !== "all") {
      params.set("mode", mode);
    }
    router.push(`/search?${params.toString()}`);
  }

  const modes: { value: SearchMode; label: string }[] = [
    { value: "all", label: "All" },
    { value: "title", label: "Title" },
    { value: "author", label: "Author" },
    { value: "isbn", label: "ISBN" },
  ];

  return (
    <form onSubmit={handleSubmit} className="w-full" role="search">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="relative flex-1">
          <label htmlFor="search-input" className="sr-only">
            Search books
          </label>
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
            <svg
              className="h-5 w-5 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </div>
          <input
            id="search-input"
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Search by title, author, or ISBN..."
            className="block w-full rounded-lg border border-gray-300 py-2.5 pl-10 pr-4 text-sm text-gray-900 placeholder-gray-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            aria-describedby={error ? "search-error" : undefined}
            aria-invalid={error ? "true" : undefined}
          />
          {error && (
            <p id="search-error" className="mt-1 text-sm text-red-600" role="alert">
              {error}
            </p>
          )}
        </div>
        <button
          type="submit"
          className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
        >
          Search
        </button>
      </div>
      <fieldset className="mt-3">
        <legend className="sr-only">Search mode</legend>
        <div className="flex flex-wrap gap-4">
          {modes.map((m) => (
            <label
              key={m.value}
              className="flex items-center gap-1.5 text-sm text-gray-700 cursor-pointer"
            >
              <input
                type="radio"
                name="search-mode"
                value={m.value}
                checked={mode === m.value}
                onChange={() => setMode(m.value)}
                className="h-4 w-4 border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              {m.label}
            </label>
          ))}
        </div>
      </fieldset>
    </form>
  );
}
