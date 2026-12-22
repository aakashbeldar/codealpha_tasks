# Circles — CodeAlpha Task 2: Social Media Platform

Circles is a standalone educational full-stack social media application. It has an original responsive interface and a real local SQLite database.

## Features mapped to the assignment

| Required feature | Implementation |
|---|---|
| User profiles | Register/login, public profile page, edit name, bio and profile photo |
| Posts | Create text/photo posts, browse feed, delete your own post |
| Comments | View comments and add comments under a post |
| Like system | Like/unlike posts with live count |
| Follow system | Follow/unfollow users, clickable follower/following counts, lists with profile navigation and a dedicated Following feed |
| Database integration | SQLite tables for users, posts, comments, likes, follows, sessions |
| Frontend | HTML, CSS, vanilla JavaScript |
| Backend | Node.js and Express.js REST API |

## Run on Windows (no VS Code needed)

1. Extract the ZIP using **Extract All**.
2. Open the extracted **Task_2_Social_Media_Platform** folder.
3. Double-click **START_PROJECT.bat** (Windows Batch File).
4. On the first run, wait for npm to download the Express dependency.
5. Your default browser should open automatically. Otherwise open **http://127.0.0.1:3001**.
6. Keep the black terminal window open. Close it to stop the server.

Requirements: Node.js **22.13 or newer**, npm, and internet access for first-time dependency installation. Task 1 can run concurrently on port 3000; Circles uses port 3001.

Alternatively, open Command Prompt in this folder and run:
```cmd
npm ci
npm start
```

## Test the project

Choose **Use demo** to try the seeded demo account, or create your own account.
Demo username: `demo`; password: `Demo1234!`. The other sample profiles contain fictional sample posts. To test interactions between your own users, register two separate accounts and sign out between them.

1. Create a text or photo post.
2. Discover people; open a profile and follow it.
3. Open the Following feed and confirm that their posts appear.
4. Like and comment on a post, then unlike and unfollow.
5. Edit your name, bio, and avatar in My profile.
6. Stop and restart the app; your account, posts, comments and relationships persist.
7. Sign in as the author and delete your own post.

Automated backend/API test: `npm test`. It uses a separate temporary SQLite database and does not change your real data.

## Structure

- `server.js`: Express API, SQLite schema/seed, input validation, hashed passwords, cookie sessions, static file serving.
- `public/index.html`: UI document.
- `public/style.css`: responsive styling.
- `public/app.js`: frontend logic and API integration.
- `test.js`: integration tests.
- `START_PROJECT.bat`: one-click Windows launcher.
- `data/circles.sqlite`: created automatically on the first run. Store it locally to preserve data; do not publish it.

## API

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/register | Create account |
| POST | /api/login | Sign in |
| POST | /api/logout | Sign out |
| GET | /api/me | Current user |
| GET | /api/users?q= | Search people |
| GET | /api/users/:id | Profile and posts |
| GET | /api/users/:id/followers | List followers |
| GET | /api/users/:id/following | List followed users |
| PATCH | /api/profile | Edit own profile |
| POST / DELETE | /api/users/:id/follow | Follow/unfollow |
| GET | /api/posts?feed=all | All posts or following feed |
| POST | /api/posts | Create post |
| DELETE | /api/posts/:id | Delete own post |
| POST / DELETE | /api/posts/:id/like | Like/unlike |
| GET / POST | /api/posts/:id/comments | View/add comments |

## Demo limitations

This app is built for local educational use, not production. It is bound to 127.0.0.1. There is no real messaging, notification service, or public hosting. Posts and searches show a limited recent result set. Images are kept locally in the database and limited to 2 MB. Passwords are scrypt-hashed and sessions have random tokens. Before deployment, remove demo accounts, add HTTPS and secure cookies, rate limiting, stronger abuse controls, moderation, pagination, backups and production hardening.

## Submission

Upload the source files (exclude `node_modules`, `data`, secrets) to the required GitHub repository. Use a separate folder for Task 2 if the submission form requires one common repository.
