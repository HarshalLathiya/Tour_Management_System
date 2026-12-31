# TourSync: Tour Management System

A full-stack tour management platform for educational institutions and organizations. Handles enrolment, attendance, safety, budgets, itineraries and announcements.

## How a tour works

1. **Plan.** An admin creates a draft with dates, itinerary, checkpoints, budget and planned headcount, and assigns a guide. Tourists cannot see drafts.
2. **Publish.** This requires dates, headcount, budget and guide. The fee is fixed at `budget / planned headcount`. Tourists join up to the maximum, or an admin adds them.
3. **Run.** The guide starts the tour. Tourists check in within 500 m of a checkpoint (the server measures the distance) and the guide verifies. The guide logs expenses and daily reports.
4. **Emergency.** An SOS is always saved, even without a location. It alerts the tour's guide and every admin, and escalates if nobody responds within 5 minutes.
5. **Close.** Completing or cancelling locks the records. Closed tours are archived, never deleted.

| Role    | Can do                                                                    |
| ------- | ------------------------------------------------------------------------- |
| Admin   | Everything: tours, users and roles, budgets, audit log                    |
| Guide   | Only assigned tours: run them, verify attendance, handle incidents, spend |
| Tourist | Only joined tours: check in, SOS, reports, itinerary, announcements       |

New accounts are always tourists. An admin promotes people on the **Users** page. The server enforces all of these rules.

---

## Screenshots

All people and tours shown are sample data.

### Public pages

| **Landing page**<br>![Public pages: Landing page](docs/screenshots/landing.png)                           | **Sign in**<br>![Public pages: Sign in](docs/screenshots/login.png)                           |
| --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| **Create an account**<br>![Public pages: Create an account](docs/screenshots/register.png)                | **Forgot password**<br>![Public pages: Forgot password](docs/screenshots/forgot-password.png) |
| **Choose a new password**<br>![Public pages: Choose a new password](docs/screenshots/update-password.png) |                                                                                               |

### Admin

| **Dashboard**<br>![Admin: Dashboard](docs/screenshots/admin-dashboard.png)                                  | **Live notifications**<br>![Admin: Live notifications](docs/screenshots/notifications.png) |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **All tours**<br>![Admin: All tours](docs/screenshots/tours.png)                                            | **New tour**<br>![Admin: New tour](docs/screenshots/new-tour.png)                          |
| **Draft with publish checklist**<br>![Admin: Draft with publish checklist](docs/screenshots/tour-draft.png) | **Announcements**<br>![Admin: Announcements](docs/screenshots/announcements.png)           |
| **Users and roles**<br>![Admin: Users and roles](docs/screenshots/users.png)                                | **Audit log**<br>![Admin: Audit log](docs/screenshots/audit-log.png)                       |

### Guide

| **Tour overview**<br>![Guide: Tour overview](docs/screenshots/tour-overview.png)                        | **Itinerary**<br>![Guide: Itinerary](docs/screenshots/tour-itinerary.png)                   |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **Checkpoints**<br>![Guide: Checkpoints](docs/screenshots/tour-checkpoints.png)                         | **Participants**<br>![Guide: Participants](docs/screenshots/tour-participants.png)          |
| **Summary and daily reports**<br>![Guide: Summary and daily reports](docs/screenshots/tour-reports.png) | **Attendance roll call**<br>![Guide: Attendance roll call](docs/screenshots/attendance.png) |
| **Safety and SOS**<br>![Guide: Safety and SOS](docs/screenshots/safety.png)                             | **Budget and expenses**<br>![Guide: Budget and expenses](docs/screenshots/budget.png)       |

### Tourist

| **Dashboard**<br>![Tourist: Dashboard](docs/screenshots/tourist-dashboard.png)                               | **My tours**<br>![Tourist: My tours](docs/screenshots/tourist-tours.png) |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| **Check in at a checkpoint**<br>![Tourist: Check in at a checkpoint](docs/screenshots/check-in.png)          | **Send an SOS**<br>![Tourist: Send an SOS](docs/screenshots/sos.png)     |
| **Profile and emergency contact**<br>![Tourist: Profile and emergency contact](docs/screenshots/profile.png) |                                                                          |

### Mobile

| **Dashboard**<br>![Mobile: Dashboard](docs/screenshots/mobile-dashboard.png) | **Menu**<br>![Mobile: Menu](docs/screenshots/mobile-menu.png) | **Check in**<br>![Mobile: Check in](docs/screenshots/mobile-check-in.png) |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------- |

---

## Tech Stack

| Layer         | Technology                                             |
| ------------- | ------------------------------------------------------ |
| Frontend      | Next.js 14.2.35 (App Router), TypeScript, Tailwind CSS |
| Backend       | Express.js (TypeScript), running on port 3001          |
| Database      | PostgreSQL 16 via Docker                               |
| Auth          | Custom JWT (access + refresh tokens)                   |
| UI Components | Radix UI, Lucide React, Sonner                         |
| Testing       | Vitest, React Testing Library                          |
| Linting       | ESLint 9 (flat config), Prettier, Husky + lint-staged  |

---

## Prerequisites

- **Node.js** 18 or later
- **npm** 9 or later
- **Docker Desktop** (for PostgreSQL database)

---

## Setup Guide

### 1. Clone the Repository

```bash
git clone <repo-url>
cd Tour_Management_System
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Copy the example and put your own random values in the two JWT secrets. The file explains each setting.

```bash
cp .env.example .env
```

> **Security**: Never commit `.env`. The API refuses to start without the JWT secrets.

### 4. Start the PostgreSQL Database

The database runs inside a Docker container. No local PostgreSQL installation is needed.

```bash
docker compose up -d
```

This starts a PostgreSQL container with:

- **Host**: `localhost`
- **Port**: `5433` (mapped from container's 5432)
- **User**: `postgres`
- **Password**: `postgres`
- **Database**: `tour_management_system`

Data is persisted in a Docker named volume (`tms-pgdata`), so it survives container restarts.

To verify the container is healthy:

```bash
docker compose ps
```

You should see `tms-postgres` with status `healthy`.

### 5. Create the Database Schema

```bash
npm run db:migrate
```

This creates the tables and applies every migration that has not run yet. It is safe to run again, and also upgrades a database from an older version.

### 6. Add Sample Data (Optional)

```bash
npm run db:seed
```

> **Warning**: Running `db:seed` deletes all existing data first. It refuses to run in production.

**Test credentials** (all use password `password123`):

| Role    | Email                   |
| ------- | ----------------------- |
| Admin   | `admin@toursync.com`    |
| Guide   | `guide1@toursync.com`   |
| Tourist | `tourist1@toursync.com` |

---

### 7. Start the Backend Server

**Development (with auto-reload):**

```bash
npm run server:dev
```

**Single run:**

```bash
npm run server:start
```

The API starts on `http://localhost:3001`. All routes are under `/api` and, except sign-in, need `Authorization: Bearer <token>`.

| Route                                       | Purpose                                                          |
| ------------------------------------------- | ---------------------------------------------------------------- |
| `/auth`                                     | Register, sign in, refresh, profile, password change and reset   |
| `/users`                                    | List users, change roles, create reset links (admin)             |
| `/tours`                                    | Tours, status changes, guide, participants, checkpoints, reports |
| `/attendance`                               | Check in, mark, verify, correct                                  |
| `/incidents`                                | SOS, health and general reports, respond, resolve                |
| `/budgets`, `/expenses`                     | One budget per tour, and its expenses                            |
| `/itineraries`, `/announcements`, `/safety` | Content of a tour                                                |
| `/notifications`                            | List, mark read, live stream                                     |
| `/dashboard/stats`, `/locations`            | Overview numbers, saved places                                   |
| `/audit-logs`                               | Searchable change history (admin)                                |

### 8. Start the Frontend

In a separate terminal:

```bash
npm run dev
```

The Next.js app starts on `http://localhost:3000`.

---

## Available Scripts

| Script                  | Description                                |
| ----------------------- | ------------------------------------------ |
| `npm run dev`           | Start frontend dev server (port 3000)      |
| `npm run server:dev`    | Start backend with auto-reload (port 3001) |
| `npm run server:start`  | Start backend single run (port 3001)       |
| `npm run db:migrate`    | Create or upgrade the database schema      |
| `npm run db:rollback`   | Undo the latest migration                  |
| `npm run db:seed`       | Replace all data with sample data          |
| `npm run build`         | Build Next.js for production               |
| `npm start`             | Start production frontend                  |
| `npm test`              | Run tests (watch mode)                     |
| `npm run test:coverage` | Run tests with coverage report             |
| `npm run lint`          | Run ESLint                                 |
| `npm run lint:fix`      | Auto-fix ESLint errors                     |
| `npm run format`        | Format all files with Prettier             |
| `npm run format:check`  | Check formatting (no changes)              |
| `npm run type-check`    | TypeScript type check (no emit)            |
| `npm run prepush`       | Run all checks before pushing              |

---

## Project Structure

```
Tour_Management_System/
├── src/                      # Next.js frontend
│   ├── app/                  # Pages only: landing, auth/, dashboard/
│   ├── components/
│   │   ├── layout/           # Sidebar, notification bell, auth page frame
│   │   ├── shared/           # Building blocks used on many pages
│   │   ├── ui/               # Basic controls (button, dialog, toaster)
│   │   ├── dashboard/        # One folder per feature
│   │   ├── profile/
│   │   ├── safety/
│   │   ├── tours/
│   │   └── planned/          # Not connected yet: photos, accommodation, documents
│   ├── context/              # Auth and notification state
│   ├── hooks/                # Data loading and actions
│   ├── lib/                  # API client, session, position, formatting
│   ├── config/               # App configuration
│   ├── types/                # Shapes returned by the API
│   └── middleware.ts         # Redirects signed-out visitors
├── server/                   # Express API
│   ├── index.ts              # Entry point
│   ├── routes/               # URLs, permissions and validation, with their tests
│   ├── controllers/          # Request handling
│   ├── services/             # Business rules: access, lifecycle, alerts, tokens
│   ├── models/               # Database queries
│   ├── middleware/           # Auth, validation, rate limits, errors
│   ├── database/             # Connection, schema, migrations/, sample data
│   ├── utils/
│   └── types/
├── tests/                    # Test setup and helpers
├── docs/                     # Requirements and screenshots
├── .github/workflows/        # CI
└── docker-compose.yml        # PostgreSQL
```

Unit tests sit next to the file they test (`*.test.ts`).

---

## Authentication

- Access tokens last 1 hour and refresh tokens 7 days. The client refreshes on its own.
- Changing a password or a role signs that person out everywhere.
- The `tms_session` cookie holds no credentials. It only lets the Next.js middleware redirect signed-out visitors. The API checks the real token on every request.
- No email provider is connected. An admin creates a one-time reset link on the **Users** page and passes it on. In development, links are also printed in the API console.

---

## Running Tests

```bash
npm test -- --run        # everything, once
npm run test:coverage
```

The database container must be running. API tests use their own `tour_management_test` database, which is created automatically, and never touch development data.

---

## Linting and Formatting

```bash
# Lint
npm run lint

# Auto-fix lint errors
npm run lint:fix

# Format all files
npm run format

# Check formatting (no changes)
npm run format:check

# Type check (no emit)
npm run type-check
```

Pre-commit hooks (via Husky + lint-staged) automatically run lint and format on staged files.

---

## Full Validation (Before Pushing)

Run all checks in one command:

```bash
npm run prepush
```

This executes: type-check → lint → format check → tests.

---

## Docker Reference

| Command                                                                   | What it does                       |
| ------------------------------------------------------------------------- | ---------------------------------- |
| `docker compose up -d`                                                    | Start PostgreSQL in background     |
| `docker compose down`                                                     | Stop and remove the container      |
| `docker compose down -v`                                                  | Stop container and delete all data |
| `docker compose logs -f`                                                  | Stream container logs              |
| `docker exec -it tms-postgres psql -U postgres -d tour_management_system` | Open a psql shell                  |

---

## Database Migrations

`server/database/schema.ts` holds the original schema. Each later change is a file in `server/database/migrations/` that exports `up` and `down` SQL. Applied migrations are recorded in the `schema_migrations` table.

To add one, create `server/database/migrations/005_your_change.ts`, register it in `server/database/migrations/index.ts`, and run `npm run db:migrate`. Test `npm run db:rollback` as well.

Attendance records older than 24 hours are locked by a database trigger. Only an admin can correct one, with a reason that goes into the audit log.

---

## Deployment Notes

- Set `NODE_ENV=production`, new JWT secrets, `FRONTEND_URL` and `NEXT_PUBLIC_API_URL` (read when the frontend is built).
- Serve over HTTPS. Browsers only share a location, which check-in needs, on secure pages.
- Run one API process. Live notifications are kept in memory; pages that miss one catch up from the database.

---

## Troubleshooting

**Connection Refused Error:**

- Ensure Docker container is running: `docker compose ps`
- Check if PostgreSQL is bound to correct port (5433): `docker compose logs tms-postgres`
- Verify `.env` has `POSTGRES_PORT=5433`

**Check-in button stays disabled:**

- Allow location access for the site. A guide can also mark people present by hand.

---

## License

MIT

## Author

Developed by Lathiya Harshal
