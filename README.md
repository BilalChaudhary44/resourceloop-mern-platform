# ResourceLoop

University resource-sharing platform for students to list, borrow, lend and review resources, with a secure role-based Admin Panel.

Stack: React 19 + Vite 7 (`client/`) and Node.js + Express 5 + MongoDB Atlas / Mongoose 9 (`server/`).

## Screenshots

### Student Portal
![Login](docs/screenshots/login.jpg)
![Student dashboard](docs/screenshots/student-dashboard.jpg)
![Explore items](docs/screenshots/explore-items.jpg)
![My listings](docs/screenshots/my-listings.jpg)
![My borrowings](docs/screenshots/my-borrowings.jpg)
![Reviews](docs/screenshots/reviews.jpg)

### Admin Panel
![Admin dashboard](docs/screenshots/admin-dashboard.jpg)
![Admin resources](docs/screenshots/admin-resources.jpg)

## Setup

1. Install dependencies in both folders:
   - `cd server && npm install`
   - `cd client && npm install`
2. Create environment files from the examples (never commit real `.env` files):
   - `server/.env` from `server/.env.example` (`PORT`, `MONGO_URI`, `JWT_SECRET`, optional `CLIENT_URL`)
   - `client/.env` from `client/.env.example` (`VITE_API_URL=http://localhost:5000`)
3. Start the backend: `cd server && npm run dev` (or `npm start`) on port 5000.
4. Start the frontend: `cd client && npm run dev` on port 5173.

The app has no seed or demo data. Create accounts and resources through the UI; every count and record comes from MongoDB.

## Roles

| Role | Access |
|---|---|
| `student` | Registration/login, own dashboard, explore/search resources, CRUD on own listings, borrow requests, reviews. Cannot access `/api/admin/*` (403). |
| `admin` | Same login flow; after login opens the separate Admin Panel with platform-wide statistics, student directory, resource/borrowing/review moderation. Created only by the server-side setup script. |

Public registration always creates `student` accounts and rejects any `role` field in the request body. There is no public API to create or promote admins. Every admin endpoint enforces `protect` (valid JWT) and `admin` (`role === "admin"`) on the backend.

## Creating the First Admin Account

Admin provisioning is a one-time, server-side script — no hardcoded credentials and no public endpoint.

1. In `server/.env`, temporarily add three variables with your own values:
   ```
   ADMIN_NAME=your name
   ADMIN_EMAIL=your.admin@university.edu
   ADMIN_PASSWORD=a-long-unique-password (at least 12 characters)
   ```
2. From the `server` folder, run `npm run create-admin`.
   - The password is hashed with bcryptjs (cost 12) before storage.
   - The script aborts if any `admin` account already exists, or if the email is already registered as a student.
   - It prints only the created admin's email, never the password.
3. Remove the `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` lines from `server/.env` after setup.
4. Start/restart the server and log in with those credentials at `http://localhost:5173` — the Admin Panel opens automatically for `admin` users.

## Features

### Student
- Registration/login with bcryptjs password hashing, 7-day JWT auth, protected profile (`GET /api/users/me`) and client-side logout.
- Resource CRUD (create, list with search/category/availability filters, details, my listings, edit, delete) with owner-only authorization.
- Borrow requests (send, incoming/outgoing, accept/reject, mark returned) with automatic availability updates and duplicate/self-borrow checks.
- Reviews (rating 1-5 and feedback) allowed only after a completed borrowing, one per exchange.
- Dashboard statistics and recent activity computed from real MongoDB records.

### Admin Panel
Separate emerald-green interface (never mixed with student navigation):
- **Admin Dashboard**: total students, total/available/unavailable resources, pending requests, active/completed borrowings, total reviews — all real MongoDB counts.
- **Students**: search by name/email, registration date, resource and borrowing counts, read-only detail modal with listed resources and borrowing history (no password hashes or tokens).
- **Resources**: search by title, filter by category/availability, view owner and details, remove listings with confirmation (blocked if pending/active borrow requests exist; related closed requests and reviews are cleaned up).
- **Borrowings**: all requests with requester, owner, resource, status, message and history; filter by pending/accepted/rejected/returned. Read-only so the existing workflow and availability rules stay intact.
- **Reviews**: all reviews with rating, feedback, reviewer and related exchange; remove inappropriate reviews with confirmation.

## API Overview

Auth header for protected routes: `Authorization: Bearer <token>`.

### Public & Student

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/` | No | Backend health check |
| POST | `/api/users/register` | No | Create student account (`role` rejected) |
| POST | `/api/users/login` | No | Sign in, returns JWT |
| GET | `/api/users/me` | Bearer | Current profile (no password) |
| POST | `/api/users/logout` | Bearer | Confirms logout (client removes token) |
| GET | `/api/resources` | No | List resources (`?q=&category=&availability=`) |
| GET | `/api/resources/mine` | Bearer | Your listings |
| GET | `/api/resources/:id` | No | Resource details |
| POST | `/api/resources` | Bearer | Add resource |
| PUT | `/api/resources/:id` | Bearer | Edit own resource |
| DELETE | `/api/resources/:id` | Bearer | Delete own resource (no active requests) |
| POST | `/api/requests` | Bearer | Send borrow request |
| GET | `/api/requests/incoming` | Bearer | Requests for your resources |
| GET | `/api/requests/outgoing` | Bearer | Requests you sent |
| GET | `/api/requests/borrowings` | Bearer | Active borrowings |
| GET | `/api/requests/completed` | Bearer | Completed borrowings eligible for review |
| PATCH | `/api/requests/:id/accept` | Bearer | Owner accepts pending request |
| PATCH | `/api/requests/:id/reject` | Bearer | Owner rejects pending request |
| PATCH | `/api/requests/:id/return` | Bearer | Borrower/owner marks returned |
| GET | `/api/reviews` | Bearer | Reviews written and received |
| POST | `/api/reviews` | Bearer | Review a completed exchange |
| GET | `/api/dashboard` | Bearer | Real stats and recent activity |

### Admin (Bearer + `role: "admin"` required; students get 403)

| Method | Path | Description |
|---|---|---|
| GET | `/api/admin/stats` | Platform-wide statistics |
| GET | `/api/admin/students` | Students directory (`?q=`), with activity counts |
| GET | `/api/admin/students/:id` | Student details, listed resources and borrowing history |
| GET | `/api/admin/resources` | All resources (`?q=&category=&availability=`) |
| DELETE | `/api/admin/resources/:id` | Remove a listing (no active requests) |
| GET | `/api/admin/borrowings` | All borrow requests (`?status=`) |
| GET | `/api/admin/reviews` | All reviews |
| DELETE | `/api/admin/reviews/:id` | Remove a review |

## Scripts

- `client`: `npm run dev`, `npm run lint`, `npm run build`
- `server`: `npm run dev`, `npm start`, `npm run create-admin`


## Author

**Bilal Ahmad** — BS Software Engineering, COMSATS University Islamabad,
Sahiwal Campus. GitHub: [BilalChaudhary44](https://github.com/BilalChaudhary44)
