# CodeAlpha — Simple E-commerce Store

A full-stack e-commerce demo built for **CodeAlpha Full Stack Development — Task 1**.

## Features
- Product catalogue with product details, search and category filters
- User registration, login and logout (passwords hashed with bcrypt)
- Server-side shopping cart with quantity updates and stock checks
- Checkout and order processing
- Order history, order details and simulated order status
- Delivery address form with Indian 6-digit PIN-code lookup (district, state and city); manual editing is available if lookup is unavailable
- Demo payment choices: Cash on Delivery, UPI and Card. **No real payment is collected.**

## Technology
- Frontend: HTML, CSS and vanilla JavaScript
- Backend: Node.js and Express.js REST API
- Database: SQLite using `sql.js` (created automatically in `data/store.sqlite`)
- Authentication: `bcryptjs` and `express-session`

## Requirements
- Node.js 20 or newer
- Internet connection for PIN-code lookup and externally hosted product images/fonts

## Run locally
1. Extract the ZIP file.
2. Open the extracted project folder in VS Code.
3. Open the terminal in that folder and run:

   ```bash
   npm install
   npm start
   ```

4. Open **http://localhost:3000** in your browser.
5. Create an account, add products to the cart and place a demo order.

The database is created automatically on the first run. Keep the `data` folder so your local database remains available.

## PIN-code lookup
The frontend calls `GET /api/pincode/:pin`. The backend uses the India Post PIN-code API. If the service is unavailable or a PIN is not found, the user can manually enter the city, district and state. The frontend also ignores stale lookup responses when the PIN is changed quickly.

## API overview
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/products` | List/search/filter products |
| GET | `/api/products/:id` | Product details |
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Login |
| POST | `/api/auth/logout` | Logout |
| GET | `/api/auth/me` | Current user |
| GET | `/api/cart` | View cart |
| POST | `/api/cart` | Add item to cart |
| PATCH | `/api/cart/:productId` | Update quantity |
| DELETE | `/api/cart/:productId` | Remove item |
| GET | `/api/pincode/:pin` | Look up PIN code |
| POST | `/api/orders` | Place order |
| GET | `/api/orders` | List current user's orders |
| GET | `/api/orders/:id` | View order details |

## Important demo limitations
- UPI and Card are simulated options; this app does not connect to a payment gateway. Do not enter real card or banking details.
- Order tracking is a demonstration; there is no courier integration.
- Before public/production deployment, configure a strong `SESSION_SECRET`, HTTPS, a persistent session store, CSRF protection, rate limiting, production-grade validation and a real payment provider.

## Suggested GitHub repository name
`CodeAlpha_EcommerceStore`
