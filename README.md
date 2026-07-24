# GitHub Clone — Custom Version Control & Repository Management System

A full-stack, GitHub-inspired application built with the MERN stack. It combines a web-based repository management platform (authentication, repositories, issues, profiles) with an independent, filesystem-based version-control CLI that mimics core Git concepts (init, add, commit, push, pull, revert) and stores commits both locally and in AWS S3.

The project is organized as two independent applications:

- **`backend-main/`** — Express REST API for users, repositories, and issues, plus a Yargs-based CLI that implements a custom, simplified version-control workflow.
- **`frontend-main/`** — A React + Vite single-page application for authentication, a dashboard, repository search/suggestions, and a profile page with a contribution-style heat map.

> **Scope note:** This project does not implement Git itself and is not compatible with the Git protocol or `.git` object format. The CLI is a custom, simplified re-implementation of version-control concepts (staging, commits, push/pull, revert) that operates on the local filesystem and AWS S3. It is also **not currently integrated** with the web platform's repository records in MongoDB — the two systems are separate (see [Current Limitations](#19-current-limitations)).

---

## Table of Contents

1. [Key Features](#2-key-features)
2. [System Architecture](#3-system-architecture)
3. [Architecture Layers](#4-architecture-layers)
4. [Git-Like Version Control Workflow](#5-git-like-version-control-workflow)
5. [Authentication Flow](#6-authentication-flow)
6. [Repository Management Flow](#7-repository-management-flow)
7. [Issue Management Flow](#8-issue-management-flow)
8. [Project Folder Structure](#9-project-folder-structure)
9. [Database Design](#10-database-design)
10. [API Documentation](#11-api-documentation)
11. [Tech Stack](#12-tech-stack)
12. [Installation and Setup](#13-installation-and-setup)
13. [Environment Variables](#14-environment-variables)
14. [Running the Application](#15-running-the-application)
15. [CLI Usage](#16-cli-usage)
16. [Frontend Routes](#17-frontend-routes)
17. [Security](#18-security)
18. [Current Limitations](#19-current-limitations)
19. [Future Improvements](#20-future-improvements)
20. [Engineering Highlights](#21-engineering-highlights)
21. [Learning Outcomes](#22-learning-outcomes)
22. [Contributing](#23-contributing)
23. [License](#24-license)

---

## 2. Key Features

### Custom Version Control System

Implemented as CLI commands (via Yargs) in `backend-main/controllers/`, operating on a hidden `.apnaGit` directory:

- **Repository initialization** (`init`) — creates `.apnaGit/` and `.apnaGit/commits/` in the current working directory, plus a `config.json` recording the target S3 bucket.
- **File staging** (`add <file>`) — copies a file into `.apnaGit/staging/`.
- **Commit creation** (`commit <message>`) — generates a UUID-based commit ID, copies all staged files into `.apnaGit/commits/<commitID>/`, and writes a `commit.json` with the message and timestamp.
- **Local commit storage** — every commit is a self-contained directory of copied files plus metadata, stored on disk.
- **Push to AWS S3** (`push`) — uploads every local commit directory (all commits, not just new ones) to the configured S3 bucket under the `commits/` prefix.
- **Pull from AWS S3** (`pull`) — lists and downloads all objects under `commits/` from S3 back into `.apnaGit/commits/`.
- **Commit revert** (`revert <commitID>`) — copies the files from a specified commit directory into the parent directory of the repository (the working directory).

### Repository Management

- Repository creation with name, description, visibility, owner, and content list.
- Listing all repositories, with owner and issues populated.
- Lookup by repository ID or by name.
- Listing repositories belonging to a specific user.
- Updating repository content/description.
- Visibility toggling (public/private boolean).
- Repository deletion.

### Authentication and User Management

- User signup with bcrypt password hashing.
- User login with credential verification and JWT issuance.
- Profile retrieval by user ID.
- Profile update (email and/or password).
- Profile deletion.
- Listing all users.

### Issue Management

- Issue creation, tied to a repository via a `repository` reference field.
- Issue retrieval (single and list).
- Issue updates (title, description, status).
- Issue deletion.

### Frontend

- Login and signup pages built with Primer React components.
- Client-side authentication state via React Context, backed by `localStorage`.
- Dashboard showing the current user's repositories, a client-side searchable list, and "suggested" repositories (currently all repositories in the database).
- Profile page showing username, follower/following placeholders, a logout control, and a contribution-style heat map.
- Basic top navigation bar.

---

## 3. System Architecture

```mermaid
graph TD
    User[User / Browser]

    subgraph Frontend["React + Vite Frontend"]
        UI[Login / Signup / Dashboard / Profile]
    end

    subgraph Backend["Express REST API"]
        Routes[Express Routes]
        Controllers[Controllers / Business Logic]
        SocketIO["Socket.IO Server (connection + joinRoom only)"]
    end

    DB[(MongoDB via Mongoose / MongoDB Driver)]

    User -->|HTTP| UI
    UI -->|Axios / fetch| Routes
    Routes --> Controllers
    Controllers --> DB
    Backend -.->|initialized alongside Express, no functional broadcast events used by the frontend| SocketIO

    subgraph CLI_Path["Local Version Control Path (independent of the web app)"]
        Dev[Developer / Terminal]
        YargsCLI[Yargs CLI]
        VCCommands[Custom VC Commands: init / add / commit / push / pull / revert]
        LocalStore[".apnaGit/ (Staging Area + Local Commits)"]
        S3[(AWS S3 Remote Storage)]

        Dev --> YargsCLI --> VCCommands --> LocalStore
        VCCommands -->|push / pull| S3
    end
```

**Notes on the diagram:**

- The web application (frontend, Express API, MongoDB) and the CLI-based version-control path are **two separate systems** that share the same backend codebase and `package.json`, but do not currently exchange data — commits made via the CLI are not linked to any `Repository` document in MongoDB, and the web UI has no view into `.apnaGit` commit history.
- Socket.IO is initialized in `index.js` (an HTTP server wraps the Express app, and a `Server` instance listens for connections) and handles a single `joinRoom` event that adds a socket to a room named after a user ID. No backend controller emits events to these rooms, and no frontend code establishes a Socket.IO client connection. It is present in the codebase but not used for any active real-time feature.

---

## 4. Architecture Layers

| Layer | Responsibility | Implementation |
|---|---|---|
| **Presentation Layer** | Renders UI, captures user input, manages client-side auth state | React components under `frontend-main/src/components`, `authContext.jsx` |
| **API Layer** | Exposes HTTP endpoints, routes requests to controllers | Express routers in `backend-main/routes` |
| **Application / Controller Layer** | Implements business logic for users, repositories, and issues | `backend-main/controllers/userController.js`, `repoController.js`, `issueController.js` |
| **Data Layer** | Persists and queries application data | MongoDB, accessed via Mongoose models (`repoModel.js`, `issueModel.js`, `userModel.js`) for repositories/issues, and via the native MongoDB driver directly for users (`userController.js`) |
| **Local Version-Control Layer** | Manages staging and commit storage on disk | `.apnaGit/` directory tree created and managed by `init.js`, `add.js`, `commit.js`, `revert.js` |
| **Remote Storage Layer** | Persists commit data off-machine | AWS S3, accessed via the AWS SDK v2 in `push.js` and `pull.js`, configured in `config/aws-config.js` |
| **CLI Layer** | Parses command-line arguments and dispatches to VC commands | Yargs configuration in `backend-main/index.js` |

**Interaction summary:** For the web application, the Presentation Layer talks to the API Layer over HTTP (Axios/`fetch`); the API Layer delegates to the Controller Layer, which reads/writes the Data Layer. For the CLI, the CLI Layer parses arguments and invokes the Local Version-Control Layer directly (no HTTP involved); the Remote Storage Layer is only touched by the `push` and `pull` commands. The two paths run in the same Node.js process/entry point (`index.js`) but are otherwise decoupled.

---

## 5. Git-Like Version Control Workflow

```mermaid
flowchart TD
    WD[Working Directory] -->|add| SA[Staging Area]
    SA -->|commit| LCS[Local Commit Store]
    LCS -->|push| S3[AWS S3]

    S3 -->|pull| LWE[Local Working Environment]

    SC[Selected Commit] -->|revert| WD2[Working Directory]
```

### `init`

`initRepo()` resolves a `.apnaGit` directory in the current working directory, creates it along with a `commits/` subdirectory, and writes a `config.json` file containing the S3 bucket name read from `process.env.S3_BUCKET`.

### `add`

`addRepo(filePath)` ensures a `staging/` directory exists inside `.apnaGit`, then copies the specified file into it using its base filename. Only single-file staging is supported per invocation.

### `commit`

`commitRepo(message)` generates a commit ID with `uuidv4()`, creates a directory for it under `.apnaGit/commits/`, copies every file currently in `staging/` into that commit directory, and writes a `commit.json` containing the commit message and an ISO timestamp. The staging area is not cleared after commit.

### `push`

`pushRepo()` reads every commit directory under `.apnaGit/commits/`, and uploads every file in every commit to S3 under the key pattern `commits/<commitID>/<file>`. This is a full re-upload of all local commits on every run, not an incremental sync of new commits only.

### `pull`

`pullRepo()` lists all S3 objects under the `commits/` prefix in the configured bucket, recreates the corresponding commit directories locally, and downloads each object's content into `.apnaGit/<key>`.

### `revert`

`revertRepo(commitID)` reads the files stored in `.apnaGit/commits/<commitID>/` and copies them into the parent directory of `.apnaGit` (i.e., the project root/working directory). It does not touch the staging area, does not create a new commit for the revert, and does not support reverting individual files.

---

## 6. Authentication Flow

```mermaid
sequenceDiagram
    participant U as User
    participant F as React Frontend
    participant A as Backend API (/login or /signup)
    participant DB as MongoDB (users collection)

    U->>F: Enter credentials
    F->>A: POST /login or /signup
    A->>DB: findOne({ email }) or ({ username })
    DB-->>A: user document (or none)
    A->>A: bcrypt.compare() or bcrypt.hash()
    A->>A: jwt.sign({ id }, JWT_SECRET_KEY, { expiresIn: "1h" })
    A-->>F: { token, userId }
    F->>F: localStorage.setItem("token", ...) / setItem("userId", ...)
    F-->>U: Redirect to dashboard
```

**How authentication currently works:**

- Signup and login are handled entirely through the native `mongodb` driver in `userController.js` (not through the Mongoose `User` model), against a hardcoded database name (`githubclone`) and `users` collection.
- Passwords are hashed with `bcryptjs` before being stored; login compares the submitted password against the stored hash.
- On success, the backend issues a JWT (`jsonwebtoken`) signed with `process.env.JWT_SECRET_KEY`, valid for 1 hour, containing only the user's ID.
- The frontend stores both the JWT and the user ID in **`localStorage`** (`Login.jsx`, `Signup.jsx`) and reads `userId` from `localStorage` on load via `authContext.jsx` to determine whether a user is "logged in."
- **Security implication:** Storing the token in `localStorage` makes it accessible to any JavaScript running on the page, which means it is vulnerable to theft via XSS if such a vulnerability exists elsewhere in the app. This is a common pattern in small/learning projects but is less safe than an `HttpOnly` cookie, which JavaScript cannot read. In addition, **no route in the backend currently validates this JWT** — see [Security](#18-security).

---

## 7. Repository Management Flow

```mermaid
flowchart LR
    FE[React Frontend] -->|Axios / fetch request| Route[Express Route: /repo/...]
    Route --> Ctrl[repoController.js]
    Ctrl --> Model[Mongoose Repository Model]
    Model --> DB[(MongoDB)]
    DB --> Ctrl
    Ctrl -->|JSON response| FE
    FE --> UIUpdate[React state update / re-render]
```

Repository operations, all implemented with the Mongoose `Repository` model:

- **Create** (`POST /repo/create`) — validates that `name` is present and `owner` is a valid Mongo `ObjectId`, then saves a new `Repository` document.
- **Read (all)** (`GET /repo/all`) — returns all repositories with `owner` and `issues` populated.
- **Read (by ID)** (`GET /repo/:id`) — returns a repository by `_id`, populated.
- **Read (by name)** (`GET /repo/name/:name`) — returns a repository by exact `name` match, populated.
- **Read (by user)** (`GET /repo/user/:userID`) — returns repositories where `owner` matches the given user ID; responds `404` if none are found.
- **Update** (`PUT /repo/update/:id`) — pushes a new entry onto the `content` array and replaces `description`.
- **Visibility toggle** (`PATCH /repo/toggle/:id`) — flips the boolean `visibility` field.
- **Delete** (`DELETE /repo/delete/:id`) — removes the repository document.

---

## 8. Issue Management Flow

Issues are modeled with a `repository` field (`ObjectId`, ref `Repository`, required), so each issue belongs to exactly one repository. Status is constrained to `"open"` or `"closed"` (default `"open"`).

- **Create** (`POST /issue/create`) — reads `title`/`description` from the body. The controller reads the target repository ID from `req.params.id`, but **the route is defined as `/issue/create` with no `:id` parameter**, so `repository` is currently saved as `undefined` unless the route is called with a repository ID some other way. This is an inconsistency between the route definition and the controller and should be treated as an incomplete/unverified code path rather than a working feature.
- **Read (all for a repository)** (`GET /issue/all`) — the controller filters by `req.params.id`, but this route also has no `:id` parameter defined, so it currently queries `Issue.find({ repository: undefined })`. Same caveat as above.
- **Read (single)** (`GET /issue/:id`) — returns an issue by its own `_id`. This route works as defined.
- **Update** (`PUT /issue/update/:id`) — updates `title`, `description`, and `status` on an existing issue.
- **Delete** (`DELETE /issue/delete/:id`) — deletes an issue by ID.

There is currently no frontend UI for creating, viewing, or managing issues — issue functionality exists only at the API level.

---

## 9. Project Folder Structure

```text
Github/
├── backend-main/
│   ├── config/
│   │   └── aws-config.js         # AWS S3 client + bucket name configuration
│   ├── controllers/
│   │   ├── add.js                # CLI: stage a file
│   │   ├── commit.js             # CLI: create a commit
│   │   ├── init.js               # CLI: initialize .apnaGit
│   │   ├── pull.js               # CLI: pull commits from S3
│   │   ├── push.js               # CLI: push commits to S3
│   │   ├── revert.js             # CLI: restore files from a commit
│   │   ├── issueController.js    # REST: issue CRUD
│   │   ├── repoController.js     # REST: repository CRUD + visibility
│   │   └── userController.js     # REST: signup, login, profile CRUD
│   ├── middleware/
│   │   ├── authMiddleware.js     # Present but empty — not implemented
│   │   └── authorizeMiddleware.js# Present but empty — not implemented
│   ├── models/
│   │   ├── issueModel.js         # Mongoose Issue schema
│   │   ├── repoModel.js          # Mongoose Repository schema
│   │   └── userModel.js          # Mongoose User schema
│   ├── routes/
│   │   ├── issue.router.js
│   │   ├── main.router.js        # Combines user/repo/issue routers
│   │   ├── repo.router.js
│   │   └── user.router.js
│   ├── commit.json               # Sample commit metadata left in the repo
│   ├── index.js                  # Express app + Socket.IO + Yargs CLI entry point
│   └── package.json
│
├── frontend-main/
│   ├── public/
│   │   └── vite.svg
│   └── src/
│       ├── assets/                       # Static images (logos)
│       ├── components/
│       │   ├── auth/
│       │   │   ├── Login.jsx
│       │   │   └── Signup.jsx
│       │   ├── dashboard/
│       │   │   └── Dashboard.jsx
│       │   ├── user/
│       │   │   ├── HeatMap.jsx           # Renders a heat map from randomly generated data
│       │   │   └── Profile.jsx
│       │   └── Navbar.jsx
│       ├── App.jsx                       # Default Vite/React boilerplate — not used by the app (main.jsx renders ProjectRoutes instead)
│       ├── authContext.jsx               # React Context for currentUser, backed by localStorage
│       ├── main.jsx                      # App entry point (renders AuthProvider + Router)
│       └── Routes.jsx                    # Route definitions + auth-gate redirect logic
│   ├── index.html
│   └── package.json
│
└── README.md
```

---

## 10. Database Design

Three Mongoose schemas define the application's data model (all in `backend-main/models/`).

### User (`userModel.js`)

| Field | Type | Notes |
|---|---|---|
| `username` | String | Required, unique |
| `email` | String | Required, unique |
| `password` | String | Bcrypt hash |
| `repositories` | [ObjectId → Repository] | Declared in schema; not populated by any current signup/login/repo-creation logic |
| `followedUsers` | [ObjectId → User] | Declared in schema; no controller currently writes to this field |
| `starRepos` | [ObjectId → Repository] | Declared in schema; no controller currently writes to this field |

> Note: `signup`, `login`, and profile operations in `userController.js` use the native MongoDB driver against a `users` collection in a `githubclone` database, rather than this Mongoose model directly. The schema still defines the intended shape of a user document.

### Repository (`repoModel.js`)

| Field | Type | Notes |
|---|---|---|
| `name` | String | Required, unique |
| `description` | String | Optional |
| `content` | [String] | Free-form content entries, appended to on update |
| `visibility` | Boolean | Public/private flag |
| `owner` | ObjectId → User | Required |
| `issues` | [ObjectId → Issue] | Populated when repositories are fetched |

### Issue (`issueModel.js`)

| Field | Type | Notes |
|---|---|---|
| `title` | String | Required |
| `description` | String | Required |
| `status` | String enum (`open`, `closed`) | Defaults to `open` |
| `repository` | ObjectId → Repository | Required |

```mermaid
erDiagram
    USER ||--o{ REPOSITORY : owns
    REPOSITORY ||--o{ ISSUE : has
    USER {
        string username
        string email
        string password
        ObjectId_array repositories
        ObjectId_array followedUsers
        ObjectId_array starRepos
    }
    REPOSITORY {
        string name
        string description
        string_array content
        boolean visibility
        ObjectId owner
        ObjectId_array issues
    }
    ISSUE {
        string title
        string description
        string status
        ObjectId repository
    }
```

---

## 11. API Documentation

None of the routes below currently have authentication or authorization middleware applied — see [Security](#18-security).

### User APIs

| Method | Endpoint | Description | Authentication |
|---|---|---|---|
| GET | `/allUsers` | Returns all users | None |
| POST | `/signup` | Creates a new user, returns a JWT | None |
| POST | `/login` | Authenticates a user, returns a JWT | None |
| GET | `/userProfile/:id` | Returns a user by ID | None |
| PUT | `/updateProfile/:id` | Updates a user's email/password | None |
| DELETE | `/deleteProfile/:id` | Deletes a user | None |

### Repository APIs

| Method | Endpoint | Description | Authentication |
|---|---|---|---|
| POST | `/repo/create` | Creates a repository | None |
| GET | `/repo/all` | Returns all repositories (populated) | None |
| GET | `/repo/:id` | Returns a repository by ID (populated) | None |
| GET | `/repo/name/:name` | Returns a repository by name (populated) | None |
| GET | `/repo/user/:userID` | Returns repositories owned by a user | None |
| PUT | `/repo/update/:id` | Appends content and updates description | None |
| DELETE | `/repo/delete/:id` | Deletes a repository | None |
| PATCH | `/repo/toggle/:id` | Toggles repository visibility | None |

### Issue APIs

| Method | Endpoint | Description | Authentication |
|---|---|---|---|
| POST | `/issue/create` | Creates an issue (repository ID currently not captured by the route — see [Issue Management Flow](#8-issue-management-flow)) | None |
| PUT | `/issue/update/:id` | Updates an issue's title/description/status | None |
| DELETE | `/issue/delete/:id` | Deletes an issue | None |
| GET | `/issue/all` | Intended to list issues for a repository (repository ID currently not captured by the route) | None |
| GET | `/issue/:id` | Returns a single issue by ID | None |

---

## 12. Tech Stack

| Category | Technologies |
|---|---|
| Frontend | React 18, Vite, React Router DOM |
| UI | Primer React, Primer Octicons, custom CSS |
| Data Visualization | `@uiw/react-heat-map` |
| Backend | Node.js, Express.js |
| Database | MongoDB (Mongoose for Repository/Issue, native `mongodb` driver for User) |
| Authentication | JSON Web Tokens (`jsonwebtoken`), `bcryptjs` |
| Cloud Storage | AWS S3 (`aws-sdk` v2) |
| CLI | Yargs |
| Real-Time (initialized, not actively used) | Socket.IO |
| HTTP Client | Axios (and native `fetch` in some components) |
| Testing (configured, not yet exercised by test files) | Vitest, Testing Library |

---

## 13. Installation and Setup

### Prerequisites

- Node.js (LTS recommended) and npm
- A MongoDB instance (local or hosted, e.g. MongoDB Atlas)
- An AWS account with an S3 bucket and credentials available to the AWS SDK's default credential provider chain (see [Environment Variables](#14-environment-variables))

### Clone Repository

```bash
git clone https://github.com/apna-college/Github.git
cd Github
```

### Backend Setup

```bash
cd backend-main
npm install
```

The backend's `package.json` defines a single script:

```json
"scripts": {
  "start": "node index.js start"
}
```

So the backend is started with:

```bash
npm start
```

(`start` here is both the npm script name and the Yargs CLI command that boots the Express/Socket.IO server — see `index.js`.)

### Frontend Setup

```bash
cd frontend-main
npm install
```

Development server:

```bash
npm run dev
```

Other available frontend scripts: `npm run build`, `npm run preview`, `npm run lint`, `npm run test` (Vitest).

---

## 14. Environment Variables

The backend reads the following variables via `dotenv` (`process.env`):

```env
MONGODB_URI=
JWT_SECRET_KEY=
S3_BUCKET=
PORT=
```

| Variable | Used in | Purpose |
|---|---|---|
| `MONGODB_URI` | `index.js`, `userController.js` | MongoDB connection string |
| `JWT_SECRET_KEY` | `userController.js` | Secret used to sign/verify JWTs |
| `S3_BUCKET` | `init.js` | Bucket name written into `.apnaGit/config.json` on `init` |
| `PORT` | `index.js` | Port the Express/Socket.IO server listens on (defaults to `3000` if unset) |

**Important:** `config/aws-config.js` currently defines its own `S3_BUCKET` constant as a hardcoded placeholder string (`"insert_bucket_name"`) rather than reading it from `process.env`, and this is the value actually used by `push.js` and `pull.js`. This must be replaced with a real bucket name (ideally sourced from an environment variable, consistent with `init.js`) before push/pull will work correctly.

The AWS SDK client in `config/aws-config.js` only sets the AWS region (`ap-south-1`) explicitly. AWS credentials are not read via explicit `process.env` calls in this codebase; they are expected to be available through the AWS SDK's standard credential resolution (e.g., a local AWS CLI profile, or the conventional `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` environment variables recognized by `aws-sdk` itself).

No `.env.example` file currently exists in the repository — creating one (excluding real values) is recommended.

Never commit real credentials, secrets, or connection strings to version control.

---

## 15. Running the Application

1. **Database:** Ensure a MongoDB instance is running and reachable via the `MONGODB_URI` you configure.
2. **Backend:** From `backend-main/`, run `npm start` (equivalent to `node index.js start`). This connects to MongoDB, starts the Express API, and starts a Socket.IO server on the same HTTP server.
3. **Frontend:** From `frontend-main/`, run `npm run dev` to start the Vite development server.

The frontend's API calls (`Login.jsx`, `Signup.jsx`, `Dashboard.jsx`, `Profile.jsx`) are hardcoded to `http://localhost:3002`. The backend's default port is `3000` unless overridden. **To run the app as-is, set `PORT=3002` in the backend's environment** so the two sides agree, or update the hardcoded frontend URLs to match your chosen backend port.

---

## 16. CLI Usage

The CLI is invoked through the same `index.js` entry point as the server, using Yargs subcommands:

```bash
node index.js init
node index.js add <file>
node index.js commit "<message>"
node index.js push
node index.js pull
node index.js revert <commitID>
```

Expected workflow:

```text
init → add → commit → push
                  ↓
                revert

Remote (S3) → pull → Local (.apnaGit)
```

These commands operate on whatever directory they are run from (`process.cwd()`), creating and reading a `.apnaGit` folder there. They are independent of the `npm start` web server process and of any repository record in MongoDB.

---

## 17. Frontend Routes

| Route | Page | Description |
|---|---|---|
| `/` | `Dashboard` | Shows the current user's repositories, a search box, and suggested repositories |
| `/auth` | `Login` | Login form |
| `/signup` | `Signup` | Signup form |
| `/profile` | `Profile` | User profile, heat map, and logout |

`Routes.jsx` also redirects unauthenticated users (no `userId` in `localStorage`) to `/auth` for any route other than `/auth` or `/signup`. Note that the `Navbar` links to `/create` (create a repository) and `/repo` (starred repositories), but neither route is currently defined in `Routes.jsx`, so these links do not resolve to a page.

---

## 18. Security

**Implemented mechanisms:**

- Passwords are hashed with `bcryptjs` before storage; plaintext passwords are never persisted.
- Login issues a short-lived (1 hour) JWT signed with a server-side secret (`JWT_SECRET_KEY`).
- CORS is enabled on the Express app (currently configured with `origin: "*"`, i.e., open to any origin).
- Sensitive configuration (Mongo URI, JWT secret, S3 bucket, port) is intended to be supplied via environment variables through `dotenv`.

**Current limitations, confirmed in source:**

- `middleware/authMiddleware.js` and `middleware/authorizeMiddleware.js` exist as files but are **empty** — no JWT verification or authorization logic is implemented.
- **No route in the application applies any authentication middleware.** Every endpoint listed in [API Documentation](#11-api-documentation) — including profile updates/deletion, repository creation/deletion, and issue management — is currently callable without a valid token.
- The frontend stores the JWT and user ID in `localStorage`, which is readable by any JavaScript executing on the page (see [Authentication Flow](#6-authentication-flow) for the implication).
- CORS is configured to allow all origins (`origin: "*"`) on both the REST API and the Socket.IO server.
- The frontend's backend base URL (`http://localhost:3002`) is hardcoded in multiple components rather than read from an environment/config value.
- Input validation on API request bodies is minimal (e.g., repository creation checks for a `name` and a valid `owner` ObjectId, but most other endpoints do not validate their inputs before use).

---

## 19. Current Limitations

- The custom version-control CLI is a simplified educational implementation, not a Git-compatible system: no branching, no merging, no diffing, and no Git object model or protocol compatibility.
- The CLI's local commits (`.apnaGit`) are **not linked** to any `Repository` document in MongoDB — the version-control system and the web repository-management platform operate independently.
- `push` re-uploads all local commits on every run rather than only new ones.
- The S3 bucket name used by `push`/`pull` is a hardcoded placeholder in `config/aws-config.js`, separate from the `S3_BUCKET` environment variable written into `.apnaGit/config.json` by `init`.
- The `/issue/create` and `/issue/all` routes do not currently pass a repository ID through their URL, while their controllers expect one via `req.params.id` — this appears to be an incomplete/inconsistent implementation rather than a working feature.
- `authMiddleware.js` and `authorizeMiddleware.js` are present but empty; no endpoint is currently protected.
- Socket.IO is initialized on the server (handles a `joinRoom` event) but nothing in the codebase emits events to it or connects a client to it — it currently has no functional effect on the application.
- The `User` schema's `repositories`, `followedUsers`, and `starRepos` fields are defined but not populated by any current controller logic.
- The Profile page's contribution heat map is generated from **randomly generated placeholder data** for a fixed date range (January 2001), not from real commit or repository activity.
- The frontend has no pages for repository detail/browsing, issue management, or repository creation, despite corresponding backend endpoints existing for some of these.
- `App.jsx` is unused default Vite/React boilerplate; the actual app entry point is `Routes.jsx`, rendered from `main.jsx`.
- The backend's `package.json` lists both `socket-io` (a different, unrelated package) and `socket.io` as dependencies; only `socket.io` is used in code.
- No automated tests are present in the repository, despite Vitest and Testing Library being configured as devDependencies in the frontend.
- No `LICENSE` file exists at the repository root (see [License](#24-license)).

---

## 20. Future Improvements

The following are suggested directions, not implemented functionality:

- Branching and merging support in the version-control CLI
- File diff visualization
- A commit history UI in the web frontend
- Integration between local `.apnaGit` commits and MongoDB `Repository` records
- A repository file browser in the frontend
- A pull-request style review workflow
- Full issue-tracking UI on the frontend
- Applying JWT-based authentication middleware to protected routes
- Role-based authorization for repository/issue operations
- Moving token storage to `HttpOnly` cookies
- Centralized request validation and error handling
- Real, activity-derived contribution data for the heat map (rather than random data)
- Genuine real-time functionality via Socket.IO (or removal if not needed)
- Automated backend and frontend test coverage
- Docker-based local development setup
- CI/CD pipeline
- Production deployment configuration
- Migration from `aws-sdk` v2 to AWS SDK v3

---

## 21. Engineering Highlights

- Custom, filesystem-based implementation of core version-control concepts (staging, commits, push/pull, revert) built from scratch with Node.js's `fs` and `path` modules.
- Cloud-backed commit storage using the AWS S3 API.
- RESTful API design across three resource domains (users, repositories, issues) using Express Router.
- MongoDB persistence using both Mongoose (schemas, population, relationships) and the native MongoDB driver.
- JWT-based authentication with bcrypt password hashing.
- A full-stack React + Node.js architecture with a shared entry point that also drives a command-line interface.
- CLI development using Yargs, including positional arguments and subcommands.

---

## 22. Learning Outcomes

This project demonstrates hands-on engineering with:

- Version-control fundamentals: staging, committing, and restoring file states
- REST API design and routing conventions
- Authentication with hashed passwords and JSON Web Tokens
- Database modeling and relationships with Mongoose
- Cloud object storage integration (AWS S3)
- Command-line tool development with Yargs
- Filesystem operations in Node.js (`fs.promises`, `path`)
- Full-stack integration between a React frontend and an Express backend

---



