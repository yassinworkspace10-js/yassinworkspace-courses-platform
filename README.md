# yassinworkspace

A full-stack **online course platform (LMS)** built with **Node.js, Express, MongoDB/Mongoose, and server-rendered EJS**. It ships with a JWT-secured REST API *and* a complete browser front end: public course catalog, authentication, role-based dashboards (Admin / Instructor / Student / Viewer), a real lesson curriculum with progress tracking, ratings & reviews, and image uploads.

Built as a hands-on demonstration of backend fundamentals: schema design, JWT auth, role-based access control enforced at the controller/model level (not just hidden in the UI), file uploads, and server-side rendering — no frontend framework, just Express + EJS.

<!-- Add a couple of real screenshots here once you've run the app, e.g.:
![Home page](docs/screenshots/home.png)
![Admin panel](docs/screenshots/admin.png)
-->

---

## Table of contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Creating an admin account](#creating-an-admin-account)
- [Roles & permissions](#roles--permissions)
- [Browser routes](#browser-routes)
- [REST API reference](#rest-api-reference)
- [Design notes](#design-notes)
- [Roadmap](#roadmap)
- [License](#license)

---

## Features

**Auth & accounts**
- Register / log in / log out with JWT stored in an httpOnly cookie for the website, and a bearer-token flow for the REST API
- Passwords hashed with bcrypt, never stored or returned in plain text
- Four roles — Student, Viewer, Instructor, Admin — each gated server-side, not just hidden in the UI
- Profile page to update your name and change your password

**Catalog & learning**
- Public course catalog with search, category filters, and sorting (newest / price / top rated)
- Course detail pages with a real curriculum (lessons, optional free previews)
- Enrollment + a learner dashboard that tracks per-lesson progress (auto-calculated, never set by hand)
- Star ratings & written reviews from enrolled learners

**Instructor tools**
- A scoped instructor panel — manage only the courses you created
- Add/edit/delete your own courses, upload a thumbnail, manage each course's lesson list
- See enrolled-student counts per course

**Admin tools**
- Full admin panel — manage every course and every user
- Change any user's role (Student / Viewer / Instructor)
- Manage lesson curriculum for any course

## Tech stack

| Layer | Choice |
|---|---|
| Runtime | Node.js |
| Web framework | Express 5 |
| Database | MongoDB via Mongoose |
| Views | EJS (server-rendered, no frontend framework) |
| Auth | JSON Web Tokens (`jsonwebtoken`) + `bcryptjs` for password hashing |
| File uploads | `multer` (course thumbnails) |
| Other | `cookie-parser`, `cors`, `dotenv`, `express-validator`, `validator` |
| Dev tooling | `nodemon` |

## Project structure

```
app/
├── app.js                  # Express app setup, middleware, route mounting
├── controllers/            # Route handlers — REST API (*.controller.js) and pages (view.controller.js)
├── routes/                 # Express routers: /api/users, /api/courses, /api/enrollments, and the site
├── models/                 # Mongoose schemas: User, Course, Lesson, Enrollment, Review
├── middlewares/             # authHandler (JWT), allowedTo (API roles), pageAuth (cookie/session roles),
│                            # upload (multer), asyncWrapper / viewWrapper (error handling)
├── views/                  # EJS templates — public site, dashboard, instructor panel, admin panel
├── public/                 # Static assets: CSS, logo/favicon, uploaded thumbnails
├── scripts/createAdmin.js  # One-off script to bootstrap the first admin account
└── utils/                  # roles, levels, JWT helper, AppError, http status text
```

## Getting started

**Prerequisites:** Node.js 18+, a MongoDB connection string (local or [MongoDB Atlas](https://www.mongodb.com/atlas)).

```bash
# 1. Clone
git clone https://github.com/yassinworkspace10-js/yassinworkspace.git
cd yassinworkspace/app

# 2. Install dependencies
npm install

# 3. Configure environment
cp .env.example .env
# then edit .env with your own MongoDB URI and a JWT secret

# 4. Run it
npm run dev      # nodemon, auto-restarts on changes
# or
npm start        # plain node

# 5. Create your first admin (see below)
npm run seed:admin -- "First" "Last" "admin@example.com" "yourpassword"
```

Then open `http://localhost:<PORT>` (PORT from your `.env`, defaults to 4000 in `.env.example`).

## Environment variables

| Variable | Description |
|---|---|
| `MONGO_DB_URI` | MongoDB connection string (Atlas SRV or local `mongodb://`) |
| `PORT` | Port the server listens on |
| `JWT_SECRET_KEY` | Secret used to sign/verify JWTs — use a long random string |

See `.env.example` for a ready-to-copy template. **Never commit your real `.env`** — it's already git-ignored.

> If your network's default DNS can't resolve `mongodb+srv://` SRV records, `app.js` forces DNS lookups through Google/Cloudflare (`8.8.8.8`, `1.1.1.1`) before connecting. `scripts/createAdmin.js` does the same.

## Creating an admin account

Admin is **never** selectable at sign-up on purpose — it's the one role you can't grant yourself through the UI. Bootstrap it from the command line instead:

```bash
node scripts/createAdmin.js "First" "Last" "admin@example.com" "yourpassword"
```

- If that email isn't registered yet, it creates a brand-new `ADMIN` user.
- If it's already registered, it promotes that existing account to `ADMIN` instead.

Once you have one admin, they can change other users' roles between Student / Viewer / Instructor from `/admin/users` — promoting to Admin stays script-only.

## Roles & permissions

| Role | How you get it | Can do |
|---|---|---|
| **Student** (`USER`) | Default choice at `/register` | Browse, enroll, track lesson progress, leave reviews |
| **Viewer** | Chosen at `/register` | Browse only — enrolling is blocked |
| **Instructor** | Chosen at `/register` | Everything a Student can, plus a scoped panel (`/instructor`) to manage *only their own* courses |
| **Admin** | `npm run seed:admin` only | Full `/admin` panel — any course, any user, role changes |

Ownership is enforced in the controllers, not just the UI: an Instructor calling the REST API directly to edit or delete a course they don't own gets a `403`, same as on the website.

## Browser routes

| Route | Access |
|---|---|
| `GET /` | Public — course catalog, search/filter/sort |
| `GET /courses/:id` | Public — course detail, curriculum, reviews |
| `GET/POST /register`, `/login`, `GET /logout` | Public |
| `GET /dashboard`, `GET/POST /profile` | Any logged-in user |
| `POST /courses/:id/enroll`, `/reviews`, `/lessons/:id/toggle` | Any logged-in user (except Viewer for enroll/review) |
| `/instructor/**` | Instructor only |
| `/admin/**` | Admin only |

## REST API reference

Base path `/api`. Protected routes expect `Authorization: Bearer <token>` (obtained from `POST /api/users/login`).

**Users** — `/api/users`

| Method | Path | Notes |
|---|---|---|
| `GET` | `/` | List users |
| `POST` | `/` | Register (always creates role `USER`) |
| `POST` | `/login` | Returns a JWT |
| `GET` | `/:userId` | Get one user |
| `PATCH` | `/:userId` | Update a user |
| `DELETE` | `/:userId` | Delete a user |

**Courses** — `/api/courses`

| Method | Path | Auth |
|---|---|---|
| `GET` | `/` | Public |
| `POST` | `/` | Admin or Instructor |
| `PATCH` | `/:courseId` | Admin, or the owning Instructor |
| `DELETE` | `/:courseId` | Admin, or the owning Instructor |
| `POST` | `/:userId/courses/:courseId` | Legacy direct-enroll endpoint |

**Enrollments** — `/api/enrollments`

| Method | Path | Notes |
|---|---|---|
| `POST` | `/` | Create an enrollment |
| `GET` | `/user/:userId/courses` | A user's enrolled courses |
| `GET` | `/course/:courseId/students` | A course's enrolled students |
| `GET` | `/:enrollmentId` | Get one enrollment |
| `PATCH` | `/:enrollmentId` | Update progress |
| `DELETE` | `/:enrollmentId` | Unenroll |

## Design notes

A few deliberate decisions worth calling out (the kind of thing that comes up in a code review):

- **Admin is bootstrap-only.** No form anywhere — API or website — can grant the `ADMIN` role; it only exists via `scripts/createAdmin.js`, closing off self-promotion as an attack vector.
- **Ownership checked server-side.** Instructor course edits are checked against `course.instructor` in the controller itself, so the REST API and the website enforce the same rule — a UI-only check would be trivial to bypass by calling the API directly.
- **Progress is derived, not trusted.** Lesson completion `%` is recalculated from the actual `Lesson` count and the learner's `completedLessonIds` every time — never accepted as a raw number from a form.
- **Passwords are always hashed** via a Mongoose `pre("save")` hook on the `User` model, so there's no code path that can accidentally store one in plain text.

## Roadmap

Ideas for where this could go next:

- Automated tests (Jest/Supertest) for the API layer
- Payment integration for paid enrollments
- Email notifications (welcome, enrollment confirmation)
- Certificates on course completion
- Pagination/infinite scroll for large catalogs

## License

[MIT](LICENSE) — feel free to fork and build on this.

---

Built by **Yassin Hassan** — [GitHub](https://github.com/yassinworkspace10-js) · [LinkedIn](https://linkedin.com/in/yassin-hassan-a35925421)
