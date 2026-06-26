import { render, screen } from "@testing-library/react";
import SearchPage from "./page";

// Mock the search service
jest.mock("@/services/search.service", () => ({
  search: jest.fn(),
  SearchValidationError: class SearchValidationError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "SearchValidationError";
    }
  },
}));

// Mock next/link
jest.mock("next/link", () => {
  return function MockLink({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) {
    return <a href={href}>{children}</a>;
  };
});

// Mock next/navigation for SearchForm
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

import { search } from "@/services/search.service";

const mockSearch = search as jest.MockedFunction<typeof search>;

describe("SearchPage", () => {
  beforeEach(() => {
    mockSearch.mockClear();
  });

  it("shows search prompt when no query provided", async () => {
    const page = await SearchPage({ searchParams: {} });
    render(page);

    expect(
      screen.getByText(
        "Enter a search term to find books by title, author, or ISBN."
      )
    ).toBeInTheDocument();
  });

  it("shows search prompt for empty query string", async () => {
    const page = await SearchPage({ searchParams: { q: "" } });
    render(page);

    expect(
      screen.getByText(
        "Enter a search term to find books by title, author, or ISBN."
      )
    ).toBeInTheDocument();
    expect(mockSearch).not.toHaveBeenCalled();
  });

  it("shows search prompt for whitespace-only query", async () => {
    const page = await SearchPage({ searchParams: { q: "   " } });
    render(page);

    expect(
      screen.getByText(
        "Enter a search term to find books by title, author, or ISBN."
      )
    ).toBeInTheDocument();
    expect(mockSearch).not.toHaveBeenCalled();
  });

  it("displays search results as book cards", async () => {
    mockSearch.mockResolvedValue({
      items: [
        {
          id: "1",
          title: "The Great Gatsby",
          author: "F. Scott Fitzgerald",
          isbn: "978-0743273565",
          publisher: "Scribner",
          publicationDate: "2004-09-30",
          pageCount: 180,
          genre: "Fiction",
          description: "A novel about the American Dream",
          coverImageUrl: null,
          price: 12.99,
          stockQuantity: 5,
          availabilityStatus: "In Stock",
          createdAt: "2024-01-01T00:00:00Z",
          updatedAt: "2024-01-01T00:00:00Z",
        },
      ],
      total: 1,
      page: 1,
      totalPages: 1,
      query: "gatsby",
      suggestions: [],
    });

    const page = await SearchPage({ searchParams: { q: "gatsby" } });
    render(page);

    expect(screen.getByText("The Great Gatsby")).toBeInTheDocument();
    expect(screen.getByText("F. Scott Fitzgerald")).toBeInTheDocument();
    expect(screen.getByText("$12.99")).toBeInTheDocument();
    expect(screen.getByText(/1 of 1 results/)).toBeInTheDocument();
  });

  it("displays no results message when search returns empty", async () => {
    mockSearch.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      totalPages: 0,
      query: "xyznonexistent",
      suggestions: [],
    });

    const page = await SearchPage({
      searchParams: { q: "xyznonexistent" },
    });
    render(page);

    expect(
      screen.getByText(/No results found for/)
    ).toBeInTheDocument();
    expect(
      screen.getByText("Try adjusting your search term or changing the search mode.")
    ).toBeInTheDocument();
  });

  it("displays spelling correction suggestions when no results", async () => {
    mockSearch.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      totalPages: 0,
      query: "gatsy",
      suggestions: ["The Great Gatsby", "F. Scott Fitzgerald"],
    });

    const page = await SearchPage({ searchParams: { q: "gatsy" } });
    render(page);

    expect(screen.getByText("Did you mean:")).toBeInTheDocument();
    expect(screen.getByText("The Great Gatsby")).toBeInTheDocument();
    expect(screen.getByText("F. Scott Fitzgerald")).toBeInTheDocument();
  });

  it("displays suggestions as clickable links", async () => {
    mockSearch.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      totalPages: 0,
      query: "gatsy",
      suggestions: ["The Great Gatsby"],
    });

    const page = await SearchPage({ searchParams: { q: "gatsy" } });
    render(page);

    const suggestionLink = screen.getByRole("link", {
      name: "The Great Gatsby",
    });
    expect(suggestionLink).toHaveAttribute(
      "href",
      "/search?q=The%20Great%20Gatsby"
    );
  });

  it("passes mode to search service", async () => {
    mockSearch.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      totalPages: 0,
      query: "tolkien",
      suggestions: [],
    });

    await SearchPage({
      searchParams: { q: "tolkien", mode: "author" },
    });

    expect(mockSearch).toHaveBeenCalledWith(
      "tolkien",
      { mode: "author", page: 1 }
    );
  });

  it("passes page number to search service", async () => {
    mockSearch.mockResolvedValue({
      items: [],
      total: 0,
      page: 2,
      totalPages: 3,
      query: "fiction",
      suggestions: [],
    });

    await SearchPage({
      searchParams: { q: "fiction", page: "2" },
    });

    expect(mockSearch).toHaveBeenCalledWith(
      "fiction",
      { mode: "all", page: 2 }
    );
  });

  it("defaults to mode 'all' for invalid mode parameter", async () => {
    mockSearch.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      totalPages: 0,
      query: "test",
      suggestions: [],
    });

    await SearchPage({
      searchParams: { q: "test", mode: "invalid" },
    });

    expect(mockSearch).toHaveBeenCalledWith(
      "test",
      { mode: "all", page: 1 }
    );
  });

  it("displays error message when search throws", async () => {
    const err = new Error("A search term of at least 1 character is required");
    err.name = "SearchValidationError";
    mockSearch.mockRejectedValue(err);

    const page = await SearchPage({ searchParams: { q: "a" } });
    render(page);

    expect(
      screen.getByText("A search term of at least 1 character is required")
    ).toBeInTheDocument();
  });

  it("shows browse all books link when no results", async () => {
    mockSearch.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      totalPages: 0,
      query: "nothing",
      suggestions: [],
    });

    const page = await SearchPage({ searchParams: { q: "nothing" } });
    render(page);

    const browseLink = screen.getByRole("link", { name: /browse all books/i });
    expect(browseLink).toHaveAttribute("href", "/books");
  });
});
