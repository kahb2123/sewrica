# Deploying sewrica-cafe-backend

This file explains deployment options and required secrets.

Recommended: Render (managed) or connect repository to Vercel for full-stack deploy. Alternatively, use Docker image from GitHub Container Registry.

Required secrets for full automation (GitHub repository Settings → Secrets):

- `RENDER_API_KEY` (if using Render deploy action)
- `RENDER_SERVICE_ID` (service id for your Render service)

Optional: GitHub Packages / GHCR auth is handled by the workflow using `GITHUB_TOKEN`.

Manual steps (Render):
1. Create a Render Web Service, connect your GitHub repo.
2. Create a MySQL database and set `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`,
   `MYSQL_PASSWORD`, and `MYSQL_DATABASE` together with `JWT_SECRET` and
   `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, and
   `NODE_ENV=production` in the Render dashboard. Store Cloudinary values as
   deployment secrets; never commit them to the repository.
3. Deploy.

Creating the first Railway admin:
1. Generate a random 32-byte token, for example with
   `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
2. Set it as `ADMIN_BOOTSTRAP_TOKEN` on the Railway backend service and deploy.
3. Send a `POST` to `/api/setup/bootstrap-admin` with the
   `x-admin-bootstrap-token` header and a JSON body containing `name`, `email`,
   `phone`, and a unique password of at least 12 characters. If the email
   belongs to an existing customer, also provide `currentPassword`; the route
   verifies it, promotes that account, and replaces its password. Do not send
   this request from the frontend or share the token/password.
4. The endpoint only creates or promotes an account if no admin exists. After
   a successful response, remove `ADMIN_BOOTSTRAP_TOKEN` from Railway and redeploy.

Legacy `/api/setup` routes are not mounted. The only setup endpoint is the
token-gated, one-time `POST /api/setup/bootstrap-admin` route, which refuses to
create or promote an account once an admin exists. Public registration at
`/api/auth/register` creates customer accounts only; it cannot grant admin access.

The application reads and writes its records through normalized MySQL tables.
Startup creates only the relational schema; it does not create, read, or migrate
the legacy `app_documents` JSON table.

## One-time legacy data backfill

For databases that already contain an `app_documents` table, the offline
normalization script can copy those legacy records into the normalized tables:

1. Take a normal database backup before the first run.
2. Ensure the backend's `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`,
   `MYSQL_PASSWORD`, and `MYSQL_DATABASE` variables point at the intended
   database.
3. From `sewrica-cafe-backend`, run `npm run migrate:normalize`. The offline
   script creates any missing normalized tables, reads the existing
   `app_documents` rows, preserves record IDs, and leaves source rows unchanged.
4. Review row counts and verify the normalized data. The application itself
   does not use or maintain the legacy table.

The migration tolerates missing or dangling relationship IDs by setting those
normalized foreign-key columns to `NULL`. It imports known application model
collections; any other collection names are reported as unmapped and left
untouched in `app_documents`. This is a one-time migration utility, not part of
server startup or request handling.
