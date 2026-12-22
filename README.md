# CodeAlpha — Full Stack Development Internship

Two full-stack web applications built for the CodeAlpha internship. Both projects use HTML, CSS, and JavaScript on the frontend, Node.js and Express.js on the backend, and SQLite for persistent data.

## Projects

| Task | Application | Features |
| --- | --- | --- |
| [Task 1 — ShopEase](./Task_1_Ecommerce_Store) | E-commerce store | Product catalogue, search, filters, product details, registration/login, shopping cart, checkout, demo payments, PIN-code lookup, and order history |
| [Task 2 — Circles](./Task_2_Social_Media_Platform) | Social media platform | User profiles, text/photo posts, news feed, likes, comments, search, follow/unfollow, and clickable follower/following lists |

## Running locally

Install Node.js 22.13 or newer and npm. Open a terminal in the folder of the project you want to run.

### ShopEase

```bash
cd Task_1_Ecommerce_Store
npm install
npm start
```

Visit `http://localhost:3000`. Register a test account to explore the store.

### Circles

```bash
cd Task_2_Social_Media_Platform
npm ci
npm start
```

Visit `http://127.0.0.1:3001`. Create an account or use the demo option. Windows users can alternatively double-click `START_PROJECT.bat` inside the Circles folder.

### Circles automated integration tests

From the Circles folder, run:

```bash
npm test
```

Tests exercise registration, login, profiles, posts, comments, likes, relationships, access controls, and data persistence.

## Notes

- These are independent local educational applications; neither relies on the other.
- The database is created automatically. Personal user data, credentials, and installed dependencies are not included in this repository.
- ShopEase payment methods and order tracking are demonstrations only; the application does not collect real money.
- See each project's README for its technology stack, setup, API overview, and demo limitations.

**Intern:** Aakash Beldar
