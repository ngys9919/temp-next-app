import type { Metadata } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import Header from "@/components/Header";
import "./globals.css";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: "Bookstore - Discover Your Next Great Read",
  description:
    "Browse a wide catalog of books, search by title, author, or ISBN, and have them shipped directly to your door.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased flex min-h-screen flex-col`}
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[100] focus:rounded focus:bg-blue-600 focus:px-4 focus:py-2 focus:text-white focus:outline-none"
        >
          Skip to main content
        </a>

        <Header />

        <main id="main-content" className="flex-1">
          {children}
        </main>

        <footer className="border-t border-gray-200 bg-gray-50">
          <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <h2 className="text-sm font-semibold text-gray-900">Shop</h2>
                <ul className="mt-3 space-y-2">
                  <li>
                    <Link
                      href="/books"
                      className="text-sm text-gray-600 hover:text-blue-600"
                    >
                      Browse Books
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/search"
                      className="text-sm text-gray-600 hover:text-blue-600"
                    >
                      Search
                    </Link>
                  </li>
                </ul>
              </div>
              <div>
                <h2 className="text-sm font-semibold text-gray-900">Account</h2>
                <ul className="mt-3 space-y-2">
                  <li>
                    <Link
                      href="/auth/login"
                      className="text-sm text-gray-600 hover:text-blue-600"
                    >
                      Login
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/auth/register"
                      className="text-sm text-gray-600 hover:text-blue-600"
                    >
                      Register
                    </Link>
                  </li>
                </ul>
              </div>
              <div>
                <h2 className="text-sm font-semibold text-gray-900">Help</h2>
                <ul className="mt-3 space-y-2">
                  <li>
                    <Link
                      href="/cart"
                      className="text-sm text-gray-600 hover:text-blue-600"
                    >
                      Shopping Cart
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
            <div className="mt-8 border-t border-gray-200 pt-6 text-center">
              <p className="text-sm text-gray-500">
                &copy; {new Date().getFullYear()} Bookstore. All rights reserved.
              </p>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
