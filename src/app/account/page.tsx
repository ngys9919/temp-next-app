import { getProfile, getAddresses } from "./actions";
import AddressSection from "./AddressSection";

/**
 * Account management page.
 * Protected by middleware — only accessible to authenticated users.
 * Displays profile information and saved shipping addresses.
 *
 * Requirements: 5.5 — Saved address as pre-selected default during checkout.
 */
export default async function AccountPage() {
  const [profile, addresses] = await Promise.all([
    getProfile(),
    getAddresses(),
  ]);

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-8">My Account</h1>

      {/* Profile Section */}
      <section aria-labelledby="profile-heading" className="mb-10">
        <h2 id="profile-heading" className="text-xl font-semibold text-gray-900 mb-4">
          Profile Information
        </h2>
        <div className="rounded-lg border border-gray-200 p-6 shadow-sm">
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm font-medium text-gray-500">Name</dt>
              <dd className="mt-1 text-sm text-gray-900">{profile.name}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-gray-500">Email</dt>
              <dd className="mt-1 text-sm text-gray-900">{profile.email}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-gray-500">Member Since</dt>
              <dd className="mt-1 text-sm text-gray-900">
                {new Date(profile.createdAt).toLocaleDateString()}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Addresses Section */}
      <section aria-labelledby="addresses-heading">
        <AddressSection initialAddresses={addresses} />
      </section>
    </main>
  );
}
