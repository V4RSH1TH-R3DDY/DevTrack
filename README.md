# DevTrack

DevTrack is a MERN issue tracker for software teams. Project owners add teammates, and members report, assign, and track bugs, features, and tasks on a Kanban board. The dashboard summarizes issue progress, and **My Issues** shows work assigned to the signed-in user.

## Start here

You need **Git**, **Node.js 24 LTS** (which includes npm), and **MongoDB running as a replica set**. Docker is one way to start MongoDB; an existing replica set or Atlas cluster also works. A standalone MongoDB server will not work because DevTrack uses transactions to delete a project and its issues together.

### 1. Clone the project and install dependencies

```sh
git clone https://github.com/V4RSH1TH-R3DDY/DevTrack.git
cd DevTrack
node --version
npm ci
```

Run all `npm` commands from the `DevTrack` folder. The root `package-lock.json` covers both the React client and Express server.

### 2. Start MongoDB

**Option A — Docker.** With Docker running, create a MongoDB container:

```sh
docker run -d --name devtrack-mongo -p 127.0.0.1:27017:27017 -v devtrack-mongo-data:/data/db mongo:8.0 --replSet devtrack --bind_ip_all
```

Initialize the replica set **once**:

```sh
docker exec devtrack-mongo mongosh --quiet --eval "rs.initiate({_id:'devtrack',members:[{_id:0,host:'127.0.0.1:27017'}]})"
```

If the shell cannot connect yet, wait a few seconds and retry. On later runs, start the same container with `docker start devtrack-mongo`; the named volume retains your data.

**Option B — Locally installed MongoDB.** If `mongod` and `mongosh` are already installed, run the following in a separate terminal (macOS/Linux):

```sh
mkdir -p "$HOME/.local/share/devtrack/mongo"
mongod --dbpath "$HOME/.local/share/devtrack/mongo" --bind_ip 127.0.0.1 --port 27017 --replSet devtrack
```

Initialize the replica set **once**, from a second terminal:

```sh
mongosh 'mongodb://127.0.0.1:27017/?directConnection=true' \
  --eval "rs.initiate({_id:'devtrack',members:[{_id:0,host:'127.0.0.1:27017'}]})"
```

**Option C — Existing replica set or Atlas.** Skip the commands above. Use the cluster's connection string with `devtrack` as the database name. For Atlas, create a database user with access to that database and allow your IP in Atlas Network Access.

### 3. Configure the API

```sh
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

If you chose Atlas or another replica set, replace `MONGODB_URI` with your connection string. Keep `APP_ORIGIN` exactly as shown for local development, without a trailing slash. `server/.env` is ignored by Git.

### 4. Run and check DevTrack

```sh
npm run dev
```

Open **[http://localhost:5173](http://localhost:5173)** and select **Create an account**. The frontend forwards API requests to Express on port `5000`. To confirm that Express has connected to MongoDB, open **[http://localhost:5000/api/health](http://localhost:5000/api/health)** and check for `{"status":"ok"}`. Press `Ctrl+C` in the development terminal to stop the app.

### Startup troubleshooting

- **Cannot connect to MongoDB:** Confirm the database is running and the replica set is initialized. With Docker, run `docker exec devtrack-mongo mongosh --quiet --eval "db.hello().isWritablePrimary"`; it should print `true`. With Atlas, check the database credentials and IP access list.
- **Port 27017 is already in use:** With Docker, choose a different port and use it in both sides of `-p`. Add `--port` with that value to the MongoDB server options after the image name, and to the `mongosh` command inside `docker exec`. Use the new port in the replica-set member address and `MONGODB_URI`. With native MongoDB, change the port in the `mongod` command, both addresses in the initialization command, and `MONGODB_URI`.
- **Port 5000 is already in use:** Update `PORT` in `server/.env` and set `VITE_API_TARGET` to the new API URL before running `npm run dev` (for example, `http://127.0.0.1:5001`).
- **Sign-in returns “Request origin is not allowed”:** Open `http://localhost:5173` rather than `http://127.0.0.1:5173`, or set `APP_ORIGIN` to the exact origin you use and restart the server.

## Evaluation walkthrough

1. Register an owner and member in separate browser profiles (or sign out between accounts).
2. As owner, create a project, open **Members**, and add the member’s registered email.
3. Create a high-priority bug and assign it to the member.
4. As the member, open **My Issues**, select the bug, and use **Start progress**, **Resolve issue**, and **Reopen issue**. Verify each move on the board.
5. Search for its title or description and combine priority, status, and assignee filters. Compare **Dashboard** with the board.
6. Try opening the project and issue from an unrelated account. Then, as owner, edit and delete the project. Restart Express to confirm that persisted changes and deletions survive a restart.

For ready-made data, set the database name in `MONGODB_URI` to `devtrack_demo` and run this from the project root:

```sh
DEMO_PASSWORD='choose-a-local-demo-password' npm run seed
```

In PowerShell, set `$env:DEMO_PASSWORD = 'choose-a-local-demo-password'`, then run `npm run seed`.

The seed writes only to `devtrack_demo` on the configured cluster and is disabled in production. It adds `owner@example.test`, `member@example.test`, and `visitor@example.test`, all using the password you chose. Re-running it does not duplicate the sample project or issues; it resets the demo accounts' passwords. Restart the app after changing its database.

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
