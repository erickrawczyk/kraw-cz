# Yep it's a personal site

[Surprise.](https://eric.kraw.cz/) A single-page portfolio built with Vite, React,
TypeScript, Tailwind, and framer-motion. Page sections live in `src/components/sections/`;
the components they share sit beside them in `src/components/`.

- `pnpm install` — install dependencies (only versions at least a week old; see `pnpm-workspace.yaml`)
- `pnpm dev` — develop with hot reload
- `pnpm build` — typecheck + production build to `dist/`
- `pnpm preview` — serve the production build locally
- `./deploy.sh` — build and sync to S3

All site content lives in [`src/data/content.tsx`](src/data/content.tsx)