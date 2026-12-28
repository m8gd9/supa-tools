# supa-tools

browser-based developer and data tools: json/yaml/xml formatters,
csv ↔ json, base64, url, jwt, hashes, passwords, uuid, regular expressions, markdown,
text diff and sorting, unix time, unit converter, cron, ip subnets,
colors and gradients, qr codes, favicon and image conversion.

## what's inside

- svelte 5 + vite + typescript.
- all computations run in the browser; no server, accounts or database are required.
- `web/tools-catalog.ts` — tool catalog and sections.
- `web/tools-core.ts`, `web/tools-data.ts`, `web/tools-images.ts` — implementations.
- `web/tools.svelte` — catalog and individual tool ui.
- `shared/client.ts` — theme, language (ru/en), notifications and markdown preview.

## running

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm run build    # static files in dist/
npm run preview
npm run check    # svelte-check
```

for production, serve `dist/` with any static server. tool routes
(`/json`, `/base64`, …) are client-side: configure an spa fallback for all paths to `index.html`.
when hosting under a subdirectory, set `base` in `vite.config.ts`.

## limitations

this repository does not include the server-side features of the original suite: music recognition,
media conversion via ffmpeg, network checks, file/link sharing and account sync.
the sources are distributed without personal data or internal settings.
