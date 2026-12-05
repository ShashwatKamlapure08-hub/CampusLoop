# CampusLoop

A peer-to-peer campus item lending platform. Students list things they own (calculators, chargers, tools, books), set an hourly price, and other students borrow them through a request, approve and return flow. Built with Node.js, Express and MySQL, and deployed on AWS free-tier services as a Computer Networks and Cloud Computing course project.

> **Deployment status:** the AWS deployment has been shut down to avoid charges, so there is no live demo link. Everything runs locally; see [Run it locally](#run-it-locally).

## Features

- Registration and login restricted to college email addresses (`@vitstudent.ac.in`)
- Passwords hashed with bcrypt; sessions use JWT (7-day expiry)
- List items with name, category, description, image link and price per hour
- Browse and search available items; owners cannot borrow their own items
- Borrow requests with **server-side price calculation** (`price_per_hour x hours_requested`), so the client cannot tamper with the total
- Owners approve or reject requests; either party can mark an item as returned
- Item availability updates automatically (approved means unavailable, returned means available again)
- Notifications for every step of the lifecycle, with read and unread states

## 📸 Project Screenshots

### CampusLoop Dashboard
![Dashboard](campusloop-dashboard.png)

### AWS IAM Configuration
![AWS IAM](campusloop-iam.png)

### AWS Billing & Cost Monitoring
![AWS Billing](campusloop-aws-billing.png)

## Architecture

| Layer | Technology |
|---|---|
| Frontend | HTML, CSS, vanilla JavaScript (Fetch API) |
| Backend | Node.js, Express 5, `jsonwebtoken`, `bcrypt`, `cors`, `dotenv` |
| Database | MySQL 8 (`users`, `items`, `borrow_requests`, `notifications`) |
| Web server and TLS | nginx reverse proxy, Let's Encrypt certificate via Certbot |

## AWS services used (free tier)

| Service | Purpose |
|---|---|
| EC2 (t3.micro, Ubuntu 22.04) | Runs the Node.js API and MySQL |
| S3 | Static website hosting for the frontend |
| VPC, Internet Gateway, route table | Gives the instance internet connectivity |
| Security Groups | Stateful firewall for SSH, HTTP, HTTPS and the API port |
| IAM | Separate user with `AmazonS3ReadOnlyAccess` instead of using the root account |
| SNS | Topic with a confirmed email subscription; test notification delivered |
| CloudWatch | Alarm on the SNS delivery metric, plus billing alerts |

## Networking concepts demonstrated

- Client-server architecture and a REST API over HTTP/HTTPS
- Ports and TCP/IP across tiers (443 to nginx, 5550 to Node, 3306 to MySQL)
- TLS certificates, and why browsers block an HTTPS page from calling an HTTP API (mixed content)
- CORS and the preflight `OPTIONS` request
- Stateful firewalling with Security Groups, and VPC routing to an Internet Gateway
- DNS, using a wildcard DNS hostname (`<ip>.nip.io`) to get a certificate for an IP-based server

## Project structure

```
CampusLoop/
├── backend/
│   └── src/
│       ├── server.js
│       ├── db.js
│       ├── middleware/auth.js
│       └── routes/        users.js, items.js, borrowRequests.js, notifications.js
├── frontend/
│   ├── login.html, register.html, browse.html,
│   │   my-items.html, my-requests.html, notifications.html
│   ├── css/
│   └── js/                config.js, auth.js, api.js, nav.js, one script per page
├── database/schema.sql
└── docs/
```

## Run it locally

CampusLoop runs as three local services:

| Service | Address |
|---|---|
| Frontend | `http://localhost:8080` |
| Backend API | `http://localhost:5550` |
| MySQL | `localhost:3306` |

**Prerequisites:** Node.js 20 or newer, MySQL 8, Python 3 (only to serve the static frontend).

### 1. Database

```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS campusloop;"
mysql -u root -p campusloop < database/schema.sql
```

### 2. Backend

```bash
cd backend
npm install
```

Create `backend/.env`:

```
PORT=5550
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=campusloop
JWT_SECRET=choose_a_long_random_string
ALLOWED_EMAIL_DOMAIN=@vitstudent.ac.in
```

Start it:

```bash
npm run dev
```

Check it is connected to the database: `curl http://localhost:5550/api/test-db` should return `{"connected":true,...}`.

### 3. Frontend

Make sure `frontend/js/config.js` points at your backend:

```js
const API_BASE_URL = "http://localhost:5550/api";
```

Then serve it from a second terminal:

```bash
cd frontend
python3 -m http.server 8080
```

Open `http://localhost:8080/login.html`. Do not run frontend files such as `auth.js` directly with Node.js; they use browser APIs such as `document` and `localStorage`.

## API overview

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/api/users/register` | No | Create an account (college email only) |
| POST | `/api/users/login` | No | Returns a JWT and the user |
| GET | `/api/items` | No | Available items, with owner name |
| GET | `/api/items/mine` | Yes | All items listed by the logged-in user |
| POST | `/api/items` | Yes | List an item |
| POST | `/api/borrow-requests` | Yes | Request an item (`item_id`, `hours_requested`) |
| GET | `/api/borrow-requests/sent` | Yes | Requests you made |
| GET | `/api/borrow-requests/received` | Yes | Requests on your items |
| PUT | `/api/borrow-requests/:id/status` | Yes | Owner approves or rejects (`APPROVED` / `REJECTED`) |
| PUT | `/api/borrow-requests/:id/return` | Yes | Mark an approved item as returned |
| GET | `/api/notifications` | Yes | Your notifications |
| PUT | `/api/notifications/:id/read` | Yes | Mark a notification as read |
| GET | `/api/test-db` | No | Database connection check |

## Demonstration workflow

Use two accounts to show the core flow:

1. Account A lists an item.
2. Account B browses the item and requests to borrow it.
3. Account A approves or rejects the request.
4. Account B checks the request status and notification.
5. Either account marks the item as returned.

Resetting or recreating the database removes existing test users and items, so avoid re-running destructive schema commands after creating demonstration data.

## Deploying on AWS

This is the setup the project used on a single EC2 instance:

1. Launch an Ubuntu 22.04 `t3.micro` instance and attach a Security Group that allows SSH (your IP only), HTTP and HTTPS. Keep the default outbound rule that allows all traffic.
2. Install Node.js 20, MySQL, nginx and Certbot. Create the database and a dedicated MySQL user, then import `database/schema.sql`.
3. Clone the repo, run `npm install` in `backend/`, and create `backend/.env`. Run the Node process under a process manager such as `pm2` so it survives logouts.
4. Configure nginx to proxy port 443 to `localhost:5550`, and get a certificate with Certbot for a hostname that points at the instance.
5. Set `API_BASE_URL` in `frontend/js/config.js` to the HTTPS hostname. Upload the `frontend/` files to S3, or publish them with GitHub Pages.

AWS credentials, `.env` files and key pairs must never be committed. `.env` is already in `.gitignore`.

## Troubleshooting

Problems hit during development, and their fixes:

| Symptom | Cause and fix |
|---|---|
| `ECONNREFUSED 127.0.0.1:3306` | MySQL is not running or not installed. Start it and load `database/schema.sql`. |
| Database `campusloop` does not exist | Create it first (`CREATE DATABASE campusloop;`), then import the schema. |
| `GET /api/items` returns `[]` | Not an error: no items have been listed yet. The frontend shows its empty state. |
| Frontend reloads forever | Caused by `auth.js` redirecting every page to `browse.html` when a token existed. The redirect is now limited to the login and register pages. |
| `BrokenPipeError` from Python's server | A symptom of the browser cancelling requests during repeated navigation, not a database or API failure. |
| `Cannot find module 'bcrypt'` or `'jsonwebtoken'` | Run `npm install bcrypt jsonwebtoken` in `backend/` and make sure both are listed in `package.json`. |
| `Access denied for user` although the password looks right | An unquoted `#` in a `.env` value starts a comment, so the password is cut short. Quote the value or avoid `#`. |
| `Failed to fetch` from an HTTPS frontend | The browser blocks HTTPS pages from calling an HTTP API (mixed content). Serve the API over HTTPS. |
| `Failed to fetch` from a public page to `localhost` | Browsers block public pages from reaching `localhost` (Private Network Access). Use a publicly reachable backend instead. |
| Server cannot reach the internet but SSH works | The Security Group has no outbound rule. Add an outbound rule allowing all traffic. |

## Limitations and future work

- The database runs on the EC2 instance rather than Amazon RDS
- Item images are stored as links; uploads to S3 are not implemented
- SNS email delivery was tested manually but is not yet called from the backend
- The price is shown but there is no in-app payment step
- Planned: RDS, S3 image uploads, SNS from the backend, CloudFront and a custom domain, CloudWatch logs

## Author

Shashwat Kamlapure, VIT. Built as a Computer Networks and Cloud Computing course project, 2026.
