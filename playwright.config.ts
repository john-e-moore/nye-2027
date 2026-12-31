import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3137";

export default defineConfig({
  testDir: "./tests",
  use: { baseURL },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3137",
    url: baseURL + "/photos",
    env: {
      PHOTO_PARTY_CODE: "test-code",
      PHOTO_HOST_PASSWORD: "test-host",
      PHOTO_SESSION_SECRET: "test-session",
      PHOTO_BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_test_dummy",
      VERCEL_BLOB_API_URL: "http://localhost:3138",
      VERCEL_BLOB_RETRIES: "0",
      NEXT_PUBLIC_VERCEL_BLOB_API_URL: "http://localhost:3138",
    },
  },
});
