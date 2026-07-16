# ShopNow backend

TypeScript/Express REST API backed by MongoDB through Prisma. Authentication uses
Argon2 password hashes and signed JWT bearer tokens. Requests are protected by
Helmet, configurable CORS, rate limiting and Pino HTTP logging, with Zod
validation and one centralized JSON error handler.

## Quick start

Requires Node.js 20+, npm, and a MongoDB Atlas project.

```sh
cp .env.example .env
# Add your Atlas connection string and JWT secret to .env.
npm install
npm run db:setup
npm run dev
```

The API listens on `http://localhost:4000`. Demo credentials:
`demo@shopnow.dev` / `ShopNow123!`.

Prisma 6.19 is intentionally used because Prisma 7 does not currently support
the MongoDB connector. Seed configuration lives in `prisma.config.ts`.

## API

- `POST /api/auth/signup` — `{ name, email, password }`
- `POST /api/auth/login` — `{ email, password }`
- `GET /api/auth/me` — bearer token required
- `POST /api/auth/forgot-password` — `{ email }`; always returns a generic success response and includes `debugOtp` only for known users outside production
- `POST /api/auth/verify-otp` — `{ email, otp }` → `{ resetToken }`
- `POST /api/auth/reset-password` — `{ resetToken, password }`
- `GET /api/products` — `page`, `limit`, `category`, `search`, `minPrice`,
  `maxPrice`; price filters are integer cents
- `GET /api/products/categories`
- `GET /api/products/:id`
- `GET /api/products/:id/rating` — current authenticated user’s rating
- `POST /api/products/:id/rating` — `{ rating }`; authenticated, one review record per user/product
- `GET /api/cart` — bearer token required
- `POST /api/cart` — `{ productId, selectedColor, quantity }`
- `POST /api/cart/checkout` — atomically validates/decrements stock, creates an order, and clears the cart
- `PUT /api/cart/:itemId` — `{ quantity }`
- `DELETE /api/cart/:itemId`
- `GET /api/orders` — authenticated user’s order history
- `GET /api/wishlist`
- `POST /api/wishlist/:productId`
- `DELETE /api/wishlist/:productId`

Cart totals are integer cents. Shipping is free and tax is deterministically
rounded to the nearest cent at 5% of subtotal. Cart ownership always comes from
the verified JWT; client-supplied user IDs are ignored. Checkout runs in a
database transaction so stock, the order record, and cart clearing succeed or
fail together.

## Commands

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm run prisma:generate
npm run db:push
npm run db:seed
```

The integration tests exercise middleware, validation, authentication guards,
and error responses without querying Atlas. Database-backed endpoint testing
requires running `npm run db:setup` and is intentionally kept out of the default
test suite.

See `db/README.md` for Atlas and schema details.
