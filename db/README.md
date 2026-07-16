# ShopNow database

MongoDB Atlas supplies the replica-set deployment Prisma needs for transactions
and relation-safe writes. `User.email`, category names/slugs, and product slugs
are unique so authentication and catalog lookups remain deterministic.
`CartItem` has a compound unique index on user, product, and selected color so
repeated additions increment one variant-specific line. Prices are integer cents
to avoid floating-point rounding, while product colors and images are arrays
because every seeded product has at least one of each.

Allow your development IP in Atlas, copy `.env.example` to `.env`, add your Atlas
connection string, then run:

```sh
npm run db:setup
```

That one command applies the Prisma schema and idempotently seeds the catalog.
Use a separate development database because `prisma db push` changes indexes to
match the checked-in schema.

The demo login is `demo@shopnow.dev` / `ShopNow123!`.
