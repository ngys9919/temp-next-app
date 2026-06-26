import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SearchForm from "./SearchForm";

// Mock next/navigation
const mockPush = jest.fn();
jest.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

describe("SearchForm", () => {
  beforeEach(() => {
    mockPush.mockClear();
  });

  it("renders search input and mode radio buttons", () => {
    render(<SearchForm />);

    expect(screen.getByLabelText(/search books/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /search/i })).toBeInTheDocument();
    expect(screen.getByLabelText("All")).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toBeInTheDocument();
    expect(screen.getByLabelText("Author")).toBeInTheDocument();
    expect(screen.getByLabelText("ISBN")).toBeInTheDocument();
  });

  it("displays error when submitting empty query", async () => {
    render(<SearchForm />);

    fireEvent.click(screen.getByRole("button", { name: /search/i }));

    expect(
      screen.getByText("A search term of at least 1 character is required")
    ).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("displays error when submitting whitespace-only query", async () => {
    render(<SearchForm />);

    const input = screen.getByLabelText(/search books/i);
    await userEvent.type(input, "   ");
    fireEvent.click(screen.getByRole("button", { name: /search/i }));

    expect(
      screen.getByText("A search term of at least 1 character is required")
    ).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("navigates to search page with query on valid submit", async () => {
    render(<SearchForm />);

    const input = screen.getByLabelText(/search books/i);
    await userEvent.type(input, "Harry Potter");
    fireEvent.click(screen.getByRole("button", { name: /search/i }));

    expect(mockPush).toHaveBeenCalledWith("/search?q=Harry+Potter");
  });

  it("includes mode parameter when not 'all'", async () => {
    render(<SearchForm />);

    const input = screen.getByLabelText(/search books/i);
    await userEvent.type(input, "Tolkien");
    fireEvent.click(screen.getByLabelText("Author"));
    fireEvent.click(screen.getByRole("button", { name: /search/i }));

    expect(mockPush).toHaveBeenCalledWith("/search?q=Tolkien&mode=author");
  });

  it("does not include mode parameter when 'all' is selected", async () => {
    render(<SearchForm initialMode="all" />);

    const input = screen.getByLabelText(/search books/i);
    await userEvent.type(input, "fiction");
    fireEvent.click(screen.getByRole("button", { name: /search/i }));

    expect(mockPush).toHaveBeenCalledWith("/search?q=fiction");
  });

  it("trims query before navigating", async () => {
    render(<SearchForm />);

    const input = screen.getByLabelText(/search books/i);
    await userEvent.type(input, "  test book  ");
    fireEvent.click(screen.getByRole("button", { name: /search/i }));

    expect(mockPush).toHaveBeenCalledWith("/search?q=test+book");
  });

  it("clears error when user types", async () => {
    render(<SearchForm />);

    // First submit empty to trigger error
    fireEvent.click(screen.getByRole("button", { name: /search/i }));
    expect(
      screen.getByText("A search term of at least 1 character is required")
    ).toBeInTheDocument();

    // Type something - error should clear
    const input = screen.getByLabelText(/search books/i);
    await userEvent.type(input, "a");
    expect(
      screen.queryByText("A search term of at least 1 character is required")
    ).not.toBeInTheDocument();
  });

  it("initializes with provided query and mode", () => {
    render(<SearchForm initialQuery="test" initialMode="title" />);

    const input = screen.getByLabelText(/search books/i) as HTMLInputElement;
    expect(input.value).toBe("test");
    expect(
      (screen.getByLabelText("Title") as HTMLInputElement).checked
    ).toBe(true);
  });

  it("sets aria-invalid when there is an error", () => {
    render(<SearchForm />);

    fireEvent.click(screen.getByRole("button", { name: /search/i }));

    const input = screen.getByLabelText(/search books/i);
    expect(input).toHaveAttribute("aria-invalid", "true");
  });
});
