This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Photo slideshow

The invitation links to `/photos` for guest uploads. The host can manage uploads at
`/photos/host` and open the TV player at `/slideshow`. The same host session works on both
pages. The player displays each photo for 10 seconds and shuffles the photos between loops.
It checks for new photos every three seconds and plays them before resuming the current
queue. Guests can scan the QR code beside the photo to open `/photos` on the same deployment.

Use separate **private** Blob stores for Preview and Production. The feature activates
when all four variables are set for the deployment. Scope the production values to
Production and the test values to the Preview branches that need them.

| Variable | Value |
| --- | --- |
| `PHOTO_BLOB_READ_WRITE_TOKEN` | Read/write token for that environment’s private store |
| `PHOTO_PARTY_CODE` | Shared code for guest uploads |
| `PHOTO_HOST_PASSWORD` | Separate password for photo management and the slideshow |
| `PHOTO_SESSION_SECRET` | Random secret used to sign guest and host sessions |

For local testing, put the same four variables in an ignored `.env.local` file and restart
the dev server. Uploads go directly to Blob, so local testing can use the private Preview
store without a public callback URL.

Guests can send JPEG, PNG, WebP, AVIF, and HEIC/HEIF photos, up to 20 MiB per photo.
After upload, the app prepares a resized JPEG with camera metadata stripped and saves the
guest’s display name alongside it in private Blob storage. The photo enters the slideshow
automatically. The host can remove it from `/photos/host`. Photos approved in earlier
Previews still play without a credit. Earlier pending uploads remain available for removal.

The uploader runs two transfers at once on phones and four on desktop. Failed requests
get up to three automatic retries. A retry checks the existing upload before resending
the file. In production, Blob also sends a signed notification to
`/api/photos/upload/recover` on `VERCEL_PROJECT_PRODUCTION_URL`. This lets the server
finish photos already in storage if the browser goes away.

After sign-in, the browser saves the selected files, uploader name and stable IDs in
IndexedDB before starting transfers. Each confirmed upload is removed. Unfinished
entries expire after 24 hours and are deleted on the next queue check. Guests can
clear pending uploads on the form. No party code or upload token is stored in the queue.

The upload page resumes the batch in the same browser on return or reconnection.
An expired session requires the party code again. A service worker attempts to keep
sending queued photos when the page is hidden. Background execution depends on the
browser and device. If local storage is unavailable, the form warns guests to stay
on the page. Use `npm run dev` and `npm run build` to generate the worker before Next.js starts.

Run `npx playwright install chromium` once, then `npx playwright test` for the upload
checks. These start a local Next.js dev server and simulate storage without using
party credentials or writing to a live slideshow.
