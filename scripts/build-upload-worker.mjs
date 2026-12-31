import { build } from "esbuild";

// Bundle only browser dependencies. Never pass server credentials to the worker.
await build({
  entryPoints: ["app/photos/upload-worker.ts"],
  outfile: "public/upload-worker.js",
  bundle: true,
  minify: true,
  platform: "browser",
  target: "es2020",
  define: {
    "process.env": JSON.stringify({
      NEXT_PUBLIC_VERCEL_BLOB_API_URL: process.env.NEXT_PUBLIC_VERCEL_BLOB_API_URL,
    }),
  },
});
