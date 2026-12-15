// The service-role client, replaced by the in-memory database the test installs.
export function database() {
  if (!globalThis.__vardrenTestDb) throw new Error("No test database installed.");
  return globalThis.__vardrenTestDb;
}
