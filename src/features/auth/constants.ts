export const MOCK_SESSION_COOKIE = "dev_mock_session";
/** Seeded identities. They exist only in mock mode, on a local database. */
export const MOCK_ACCOUNTS = {
  customer: { email: "musteri@example.test", name: "Deniz Yılmaz" },
  admin: { email: "yonetici@example.test", name: "Ada Kaya" },
} as const;
