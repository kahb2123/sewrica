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

The backend stores its existing document-shaped records in MySQL's JSON column
so the API and business rules remain unchanged. The application creates its
`app_documents` table at startup. To copy existing records, set `MONGODB_URI`
temporarily and run `npm run migrate:mongodb`; the importer reads from MongoDB
and does not delete or modify source records.

## Backfilling the normalized MySQL schema

The backend creates the normalized relational tables alongside `app_documents`
at startup. Existing controllers and models continue reading and writing only
`app_documents`; creating these tables does not switch API traffic to them.

To backfill the normalized tables safely:

1. Take a normal database backup before the first run.
2. Ensure the backend's `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`,
   `MYSQL_PASSWORD`, and `MYSQL_DATABASE` variables point at the intended
   database.
3. From `sewrica-cafe-backend`, run `npm run migrate:normalize`. The script
   runs `initialize()` to create any missing tables, then reads all
   `app_documents` rows, preserves document IDs, uses upserts, and does not
   update or delete any source documents.
4. Review the row-count output and verify the normalized data before any
   future application cutover. The script can be re-run; if API writes were
   happening during a run, run it again after writes settle to capture them.

The migration tolerates missing or dangling relationship IDs by setting those
normalized foreign-key columns to `NULL`. It imports known application model
collections; any other collection names are reported as unmapped and left
untouched in `app_documents`. This is a snapshot backfill, not ongoing
synchronization: current API writes continue to update only `app_documents`.
Do not cut API traffic over to the normalized tables until a separate
dual-write or change-capture phase has been implemented and verified.
