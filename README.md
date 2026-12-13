# DevTrack

DevTrack is a MERN issue tracker for software teams. Project owners add teammates, and members report, assign, and track bugs, features, and tasks on a Kanban board. The dashboard summarizes issue progress, and **My Issues** shows work assigned to the signed-in user.

## Start here

### Run the full app with Docker (recommended)

You need **Git** and **Docker with the Docker Compose plugin** (included in Docker Desktop). You do not need to install Node.js or MongoDB on your computer.

**1. Clone the repository.**

```sh
git clone https://github.com/V4RSH1TH-R3DDY/DevTrack.git
cd DevTrack
```

**2. Generate a local sign-in secret.** Run this once from the repository root. It creates a local `.env` file that Git ignores. If you already have this file, keep your existing secret.

On macOS/Linux:

```sh
docker run --rm node:24-bookworm-slim node -e "console.log('DEVTRACK_JWT_SECRET=' + require('node:crypto').randomBytes(32).toString('hex'))" > .env
```

On Windows PowerShell:

```powershell
docker run --rm node:24-bookworm-slim node -e "console.log('DEVTRACK_JWT_SECRET=' + require('node:crypto').randomBytes(32).toString('hex'))" | Set-Content -Encoding ascii .env
```

**3. Start DevTrack.**

```sh
docker compose up --build --wait
```

Open **[http://localhost:8080](http://localhost:8080)** and select **Create an account**. The first startup downloads the base images, builds the app, and initializes a single-node MongoDB replica set. Express serves both the built React frontend and the API on the same URL. MongoDB is available only inside the Compose network.

**4. Check or stop the stack.**

```sh
docker compose ps -a
docker compose logs app mongo-init
docker compose down
```

With the stack running, **[http://localhost:8080/api/health](http://localhost:8080/api/health)** should respond with `{"status":"ok"}`. `mongo-init` should show **Exited (0)** after the replica set is ready. `docker compose down` stops and removes the containers but keeps database data in a named volume.

**If startup fails:** Make sure Docker is running and that `.env` in the repository root contains `DEVTRACK_JWT_SECRET`. If port `8080` is busy, add `DEVTRACK_PORT=8081` to that file, rerun `docker compose up --build --wait`, and open `http://localhost:8081`. Use `localhost` in the browser; `127.0.0.1` is a different origin for sign-in requests.

### Run without Docker (optional)

Use **Node.js 24 LTS**, npm, and a **MongoDB replica set** (local or Atlas). Atlas users need a database user and an allowed IP. A standalone MongoDB instance will not work because DevTrack uses transactions to delete a project and its issues together.

If `mongod` and `mongosh` are already installed locally, start MongoDB in a separate terminal (macOS/Linux):

```sh
mkdir -p "$HOME/.local/share/devtrack/mongo"
mongod --dbpath "$HOME/.local/share/devtrack/mongo" --bind_ip 127.0.0.1 --port 27017 --replSet devtrack
```

Initialize it once from a second terminal: `mongosh 'mongodb://127.0.0.1:27017/?directConnection=true' --eval "rs.initiate({_id:'devtrack',members:[{_id:0,host:'127.0.0.1:27017'}]})"`.

From the repository root, install dependencies and prepare the server environment:

```sh
npm ci
cp server/.env.example server/.env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

On Windows PowerShell, use `Copy-Item server/.env.example server/.env` for the copy step.

Paste the generated value after `JWT_SECRET=` in `server/.env`. For the default local setup, leave the other values as shown:

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/devtrack?replicaSet=devtrack
JWT_SECRET=replace-with-the-generated-value
PORT=5000
APP_ORIGIN=http://localhost:5173
```

If you chose Atlas or another replica set, replace `MONGODB_URI` with your connection string. Keep `APP_ORIGIN` at `http://localhost:5173` for Vite development. Start both processes:

```sh
npm run dev
```

Open **[http://localhost:5173](http://localhost:5173)**. Vite proxies API requests to Express on port `5000`. If `5000` is occupied, change `PORT` in `server/.env` and set `VITE_API_TARGET` to the new API URL before running `npm run dev` (for example, `http://127.0.0.1:5001`).

## Evaluation walkthrough

1. Register an owner and member in separate browser profiles (or sign out between accounts).
2. As owner, create a project, open **Members**, and add the member’s registered email.
3. Create a high-priority bug and assign it to the member.
4. As the member, open **My Issues**, select the bug, and use **Start progress**, **Resolve issue**, and **Reopen issue**. Verify each move on the board.
5. Search for its title or description and combine priority, status, and assignee filters. Compare **Dashboard** with the board.
6. Try opening the project and issue from an unrelated account. Then, as owner, edit and delete the project. Restart Express to confirm that persisted changes and deletions survive a restart.

### Optional sample data

**With Docker:** Add `DEVTRACK_DB=devtrack_demo` to the root `.env` and run:

```sh
docker compose up --wait
docker compose exec -e DEMO_PASSWORD=choose-a-local-demo-password app node src/seed.js
```

**Without Docker:** Set the database name in `MONGODB_URI` to `devtrack_demo` in `server/.env`, restart the app, and run:

```sh
DEMO_PASSWORD='choose-a-local-demo-password' npm run seed
```

In PowerShell, set `$env:DEMO_PASSWORD = 'choose-a-local-demo-password'`, then run `npm run seed`.

The seed writes only to `devtrack_demo` on the configured cluster and is disabled in production. It adds `owner@example.test`, `member@example.test`, and `visitor@example.test`, all using the password you chose. Re-running it resets those accounts' passwords without duplicating the sample project or issues. To switch back to an unseeded workspace, use `devtrack` as the database name again and restart the app.

## How the project is organized

- **`client/src/` — React:** Components render the dashboard, project board, forms, and issue cards. Props carry issue data to cards. State and hooks manage dialogs, loading, and API data. React Context shares the signed-in user, and React Router handles navigation and protected pages.
- **`server/src/` — Node.js and Express:** The API validates requests, checks sessions and permissions, and reads or writes documents through Mongoose.
- **MongoDB:** `users` stores accounts and password hashes, `projects` stores owners and members, and `issues` stores project references, assignees, priorities, and statuses. Projects and issues have create, read, update, and delete operations.
- **Data flow:** For example, React sends the new-issue form to Express using Axios. Express checks project membership, saves the issue in MongoDB, and returns JSON. React reloads the board so the new issue appears.

## API

Requests and responses use JSON. Browser sessions use a one-hour `HttpOnly` JWT cookie. For Postman or another HTTP client, retain the cookie and send an `Origin` header matching `APP_ORIGIN` on `POST`, `PATCH`, and `DELETE`. Import [`postman/DevTrack.postman_collection.json`](postman/DevTrack.postman_collection.json) and run it in order against a disposable database. It removes its demo project and leaves three test accounts.

```sh
npx --yes newman@6 run postman/DevTrack.postman_collection.json --bail
```

For the default Docker URL, add `--env-var baseUrl=http://localhost:8080 --env-var appOrigin=http://localhost:8080` to the Newman command, or set those collection variables in Postman.

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | API and database readiness |
| `POST` | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` | Start or end a session |
| `GET` | `/api/auth/me` | Current user |
| `GET`, `POST` | `/api/projects` | List accessible projects or create a project |
| `GET`, `PATCH`, `DELETE` | `/api/projects/:id` | View, update, or delete a project |
| `POST` | `/api/projects/:id/members` | Add an existing user by email |
| `GET`, `POST` | `/api/projects/:id/issues` | Filter project issues or report a new issue |
| `GET`, `PATCH`, `DELETE` | `/api/issues/:id` | View, update, or delete an issue |
| `GET` | `/api/users/me/issues` | Issues assigned to the current user |
| `GET` | `/api/dashboard/stats` | Project and issue counts for the current user |

Example filter: `?q=login&status=OPEN&priority=HIGH&assignee=unassigned`. Use a member’s user ID in place of `unassigned` to filter by that member. Errors return `{ "error": "…" }`. Signed-in users outside a project receive `404` for its resources. Within a project, owner-only operations return `403` to other members.

## Verify and build

Use a disposable MongoDB replica set for test runs. The API suite creates and drops a uniquely named database. The browser suite starts its own Express server on port `4177`, uses `devtrack_e2e`, and leaves its test accounts in that database.

```sh
TEST_MONGODB_URI='mongodb://127.0.0.1:27017/?replicaSet=devtrack' npm test
npx playwright install chromium
npm run build
E2E_MONGODB_URI='mongodb://127.0.0.1:27017/devtrack_e2e?replicaSet=devtrack' npm run test:e2e
```

`npm run build` writes `client/dist`. After building, `npm start` serves both `/api` and the frontend. For deployment, point `MONGODB_URI` at the production replica set, set `NODE_ENV=production`, and set `APP_ORIGIN` to the public HTTPS origin without a trailing slash. Terminate HTTPS at the hosting platform or reverse proxy and forward frontend and API requests to the same Express app.
