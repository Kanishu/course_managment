# Course Management App

A React and Express course-management application backed by MongoDB Atlas.
Learners can browse courses, enroll, cancel or re-enroll, and review their
course activity. Enrollment does not process payments.

## Requirements

- Node.js and npm
- A MongoDB Atlas database and database user

## Configure the API

1. Copy `course-management-backend/.env.example` to
   `course-management-backend/.env`.
2. Set `MONGODB_URI` to your own Atlas connection string and create a private
   `JWT_SECRET` with at least 32 characters. Do not commit `.env`.
3. Optionally set `ADMIN_EMAIL` to the email address that should have course
   administration access.
4. In Atlas Network Access, allow the IP address that will run the backend.

Then start the API:

```sh
cd course-management-backend
npm install
npm start
```

The API listens on port 5000 by default.

## Start the frontend

In another terminal:

```sh
cd "course-management-frontend 2"
npm install
npm run dev
```

Vite runs on port 5173 by default and connects to the API at
`http://localhost:5000/api`. Set `VITE_API_URL` in a local frontend `.env` file
to use a different API URL.

## Data and privacy

The backend's optional `npm run migrate:json` command imports local legacy
account and course data from `course-management-backend/db.json`. That file is
intentionally excluded from Git because it may contain personal account data
and passwords. A fresh database can be populated with courses by an admin
through the application. Never commit database credentials, tokens, or real
user records.

See [the backend README](./course-management-backend/README.md) for MongoDB
collections, activity tracking, and API details.
