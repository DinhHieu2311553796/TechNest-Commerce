# Prisma migrations

Migrations are versioned directories and must be committed with the schema change that introduced them.

- `202612150001_init/migration.sql` creates the baseline PostgreSQL enums, 21 tables, foreign keys and ordinary indexes.
- `202612150002_business_constraints/migration.sql` adds PostgreSQL CHECK constraints and partial unique indexes from `prisma/migration_constraints.sql`.

Run from `backend/` after setting `DATABASE_URL`:

```bash
npx prisma@7 validate
npx prisma@7 migrate deploy
npx prisma@7 generate
npx prisma@7 db seed
```

For an empty local development database use `npx prisma@7 migrate dev` instead of `migrate deploy`. Do not run `migration_constraints.sql` manually after the second migration, because those constraints and indexes are already versioned. The migrations have been authored from the checked-in Prisma schema; they still need to be applied and verified on your PostgreSQL 18 instance.
