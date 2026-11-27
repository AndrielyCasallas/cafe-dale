# Screenshot Match

Implement exactly the screenshot and nothing else

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/4d93cbd2-896b-4d21-9459-76383c44d660).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
bun install
bun run dev
```

## Backend connection

Deploy from the complete repository root. The `screenshot-match` directory is
the frontend build context and must include this project's `Dockerfile`.
On a new server, clone the full repository and configure the root `.env` before
starting only the Go API and frontend:

```sh
git clone git@github.com:AndrielyCasallas/cafe-dale.git /opt/cafe-dale
cd /opt/cafe-dale
cp .env.example .env
# Set the production MYSQL_* values and JWT_SECRET in .env.
test -f screenshot-match/Dockerfile
docker compose up -d --build
```

The API connects to the already-running MySQL using the settings in the root
`.env`. Open `http://localhost:3000`;
the API is available at `http://localhost:8081` by default. Port 8081 avoids
conflicting with an API already published on 8080. Copy the root `.env.example`
to `.env` if the existing MySQL network or published ports differ; if changing
`API_PORT`, set `VITE_API_URL` to the corresponding browser-accessible URL too.

When no saved session is available, the platform asks the user to sign in or
create an account before continuing. Sessions remain on the device; data is
loaded from the API and changes are saved locally before synchronizing online.
Development seed accounts and their password are documented in
[`../backend/README.md`](../backend/README.md). Use `docker compose down` to
stop only the API and frontend. The existing MySQL container and its data are
not managed by this Compose project.
