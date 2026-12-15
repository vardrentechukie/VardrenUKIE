// Better Auth, replaced by an empty private auth store: no accounts, no temporary passwords, no devices.
const database = { all: async () => [], get: async () => undefined, run: async () => 0, transaction: async (work) => work(database) };
export async function getLocalAuth() { return { auth: { api: { getSession: async () => null } }, database }; }
