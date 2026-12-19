# Babycon

Babycon is a mobile-first storefront for premium baby essentials. The frontend is
a Vite + React single-page app served by a Cloudflare Worker; the Worker also
provides the catalog, order, tracking, upload and admin APIs, backed by Neon
Postgres and Cloudinary.

## Stack — what each part is used for

| Technology | Used for |
| --- | --- |
| Vite 7 | Dev server on port 5173, production build, `/api` proxy |
| React 19 + TypeScript | Storefront UI and typed catalog/order data |
| Tailwind CSS 4 | Utility styling, theme tokens and fonts in `src/styles.css` |
| React Router 7 | Client-side routes with lazy-loaded pages |
| Cloudflare Worker (`worker.ts`) | REST API, admin auth, uploads and static SPA hosting |
| Neon Postgres (`@neondatabase/serverless`) | Catalog document, orders and admin profile |
| Cloudinary | Stores images/videos uploaded from the admin studio |
| lucide-react | Icon set |
| Fraunces + Quicksand | Display headings + body font (Google Fonts) |
| GitHub Actions | Builds `main` and deploys the Worker on every push |

## Storefront features

- Home page with hero video/poster, moving sentences, "Shop by age" circles,
  categories, campaign banners, testimonials and Instagram media.
- Shop and search with category, collection, price and age filters plus sorting.
- Product pages with image gallery, size/color variants, stock, reviews and
  related products.
- Cart and wishlist persisted in `localStorage`; slide-out cart drawer.
- Checkout with Razorpay online payment, coupon support, server-priced shipping and
  free-shipping threshold.
- Order confirmation, printable receipt and order tracking by order number,
  order ID or email.
- Demo customer accounts and order history stored in the browser.
- Contact details, shipping & returns policies, social links and newsletter capture.
- Shipping and returns copy, plus the Google review link, is editable from Admin > Contact us.
- Google review buttons on Contact, Footer and delivered order tracking; when an order
  is marked `DELIVERED` in Admin > Orders, the Worker emails the customer a Google review
  request once (via Resend, when `RESEND_API_KEY` is configured).
- Mobile-first premium pink design tested from 320px upward.

## Routes

| Route | Purpose |
| --- | --- |
| `/` | Home |
| `/shop` | Full catalog with filters and sorting |
| `/product/:slug` | Product detail |
| `/collections/:slug` | Collection landing page (`special-offers` redirects to `/shop`) |
| `/search` | Search results |
| `/cart` | Cart page |
| `/checkout` | Checkout form and payment choice |
| `/checkout/success` | Order confirmation and receipt |
| `/track-order` | Order lookup and status timeline |
| `/wishlist` | Saved products |
| `/login` | Demo account sign-in / registration |
| `/account` | Account details and orders |
| `/contact` | Contact information |
| `/admin` | Password-gated admin studio (not linked in the storefront) |

## Admin studio

Open `/admin` directly. The password is verified by the Worker against
`ADMIN_PASSWORD` (or the hashed password saved in the database) and a signed
8-hour session token is issued. No admin credentials are shipped in the frontend
bundle, and catalog, order, storage and upload endpoints require that token.

Admin sections: Overview, Moving sentences, Shop by age, Banner frames, Products,
Categories, Collections, Instagram feed, Orders & payments, Contact (details,
shipping policy and returns), Profile and Recently deleted. Deleted items stay
in the trash for 48 hours before being purged. Catalog changes are saved to
Postgres for all visitors; media uploads go to Cloudinary.

## API

| Endpoint | Used for |
| --- | --- |
| `GET /api/health` | Worker, database and Cloudinary status |
| `GET /api/catalog` | Public live catalog |
| `POST /api/orders` | Create an order from server-priced items |
| `POST /api/track-order` | Look up orders by number, ID or email |
| `GET /api/instagram` | Resolve cached Instagram embeds |
| `POST /api/admin/login` | Verify the admin password and issue a token |
| `GET /api/admin/session` | Validate the current admin token |
| `GET/PUT /api/admin/profile` | Read or update the admin profile |
| `POST /api/admin/password` | Change the admin password |
| `GET/PUT /api/admin/catalog` | Read or publish the catalog (auth required) |
| `GET/POST /api/admin/orders` | List or update orders (auth required) |
| `DELETE /api/admin/orders/:id` | Delete an order (auth required) |
| `GET /api/admin/storage` | Database and media storage stats |
| `POST /api/upload` | Upload an image/video to Cloudinary (auth required) |

## Project structure

| Path | Used for |
| --- | --- |
| `src/pages` | Storefront routes; `src/pages/admin` holds the studio sections |
| `src/components` | Header, footer, cart drawer, product cards, video backdrop, etc. |
| `src/store/shop.tsx` | Cart, wishlist and shop provider |
| `src/lib/api.ts` | API client, local fallbacks and formatting helpers |
| `src/lib/catalog-store.ts` | Catalog cache, media library and remote publishing |
| `src/lib/auth-client.ts` | Browser-stored demo customer accounts |
| `src/lib/admin-session.ts` | Admin token storage and auth headers |
| `src/lib/orders-server.ts` | Server order loading, saving and merging |
| `src/lib/commerce.ts` | Shipping, coupon and totals helpers |
| `src/lib/receipt.ts` | Printable order receipt |
| `worker.ts` | All Worker API routes, auth, Postgres and Cloudinary code |
| `data/catalog.json` | Bundled catalog seed / offline fallback |
| `public/images` | Local product, collection, banner and age imagery |
| `src/styles.css` | Palette tokens, fonts, buttons and shared component styles |

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:5173.

```bash
npm run build      # type-check + production bundle in dist/
npm run preview    # serve the production bundle locally
npm run typecheck  # TypeScript only
```

The dev server proxies `/api` to `BABYCON_API` (defaults to
`https://www.babycon.in`). Point it at another Worker when needed:

```bash
BABYCON_API=https://babycon.example.workers.dev npm run dev
```

For the Worker itself, create `.dev.vars` with the variables below and run
`npx wrangler@4 dev --config wrangler.vite.jsonc`.

## Environment variables

| Variable | Used for |
| --- | --- |
| `DATABASE_URL` | Neon Postgres connection string (catalog, orders, admin) |
| `ADMIN_PASSWORD` | Initial/fallback admin password checked by the Worker |
| `AUTH_SECRET` | HMAC key that signs admin session tokens |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud for uploads |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret for signed uploads |
| `CLOUDINARY_UPLOAD_PRESET` | Optional unsigned upload preset fallback |
| `RAZORPAY_KEY_ID` | Razorpay live/test key ID used by the Worker |
| `RAZORPAY_KEY_SECRET` | Razorpay key secret (Worker only, never in the repo) |
| `RESEND_API_KEY` | Resend API key for the post-delivery Google review email |
| `EMAIL_FROM` | Verified sender, e.g. `Babycon <reviews@babycon.in>` (defaults to Resend onboarding sender) |
| `BABYCON_API` | Dev-only Vite proxy target for `/api` |

## Deploy

Pushing to `main` runs `.github/workflows/deploy-vite-worker.yml`, which installs
dependencies, builds the app, deploys with
`npx wrangler@4 deploy --config wrangler.vite.jsonc` and syncs Worker secrets
from GitHub. Required repository secrets: `CLOUDFLARE_API_TOKEN`,
`DATABASE_URL`, `ADMIN_PASSWORD`, `AUTH_SECRET`, `CLOUDINARY_CLOUD_NAME`,
`CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `RAZORPAY_KEY_ID`,
`RAZORPAY_KEY_SECRET`, `RESEND_API_KEY` and `EMAIL_FROM` (and optionally
`CLOUDINARY_UPLOAD_PRESET` / `CLOUDINARY_URL`).

`wrangler.vite.jsonc` serves `dist/` as static assets with SPA fallback and sends
`/api/*` to `worker.ts` first.

## Design system

The theme lives in `src/styles.css`:

| Token | Hex | Used for |
| --- | --- | --- |
| `blush` | `#F8C8DC` | Header controls, highlights, soft fills |
| `cream` | `#FFF1F5` | Page and footer background |
| `rose` | `#EFA3BD` | Gradient accents |
| `berry` | `#B85C7A` | Buttons, links and active states |
| `sand` | `#FFF0D9` | Warm accents |
| `plum` / `navy` | `#514047` | Text and the dark promise band |

Headings use Fraunces, body copy uses Quicksand. The look is rounded, airy and
editorial, with blush gradients, doodles and soft product cards.

## Payments (Razorpay)

Razorpay is configured only through Worker secrets (`RAZORPAY_KEY_ID`,
`RAZORPAY_KEY_SECRET`). The key secret is never stored in the database, exposed
in the admin panel, or sent to the browser. While at least one key is missing,
checkout shows Cash on Delivery and asks the customer to use it.

1. The storefront asks the Worker to create a Razorpay order; the amount is
   recomputed on the server, so the browser cannot change the price.
2. Razorpay Checkout collects the payment.
3. The Worker verifies the HMAC signature **and** fetches the payment from
   Razorpay to confirm the amount before an order is marked `PAID`.

Cash on Delivery is no longer offered at storefront checkout. Until Razorpay is
configured, checkout shows online payment as “activation in progress” and the
place-order button stays disabled.

## Notes

- Customer accounts, cart, wishlist and newsletter signups live in the browser.
- If the live catalog is unavailable, the app falls back to
  `data/catalog.json`.
- The `/collections/special-offers` route is retired and redirects to `/shop`.
