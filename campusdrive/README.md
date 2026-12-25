# CampusDrive — Cloud-Based File Sharing System

CampusDrive is a multi-tenant cloud file sharing web application built for campus clubs and academic departments. Each club or department gets an isolated private workspace with a 15 MB storage quota, file versioning, 10-minute expiring share links, role-based access (`Owner` / `Member`), and full activity logging.

## Technology Stack

- **Frontend:** React.js + Vite (deployed on **Vercel**)
- **Backend:** Node.js + Express.js (deployed on **Render**)
- **Database:** Supabase PostgreSQL
- **File Storage:** Supabase Storage (private bucket, stateless backend streaming)

## Features

- **User Authentication & Multi-Tenancy:** Sign up, log in, create a club/department tenant (`Owner`), or join an existing tenant using an 8-character invitation code (`Member`).
- **Tenant Isolation:** Every protected request validates JWT identity and `tenant_members` membership.
- **File Management:** Upload, download, and delete **PDF, PNG, JPG, and DOCX** files stored directly in Supabase Storage (never on the backend disk).
- **15 MB Storage Quota:** Enforced per tenant across all retained file versions. Exceeding 15 MB rejects the upload; deleting files frees quota immediately.
- **File Versioning:** Uploading a file with an existing name creates a new version (`v1`, `v2`, `v3`, ...). Only the latest **3 versions** are kept; older versions are deleted automatically. Users can view and restore previous versions.
- **Expiring Share Links:** Generate public download links (`GET /s/:token`) that expire automatically after **10 minutes** with a clear expiration error afterwards.
- **Activity Logs:** Records `UPLOAD`, `DOWNLOAD`, `SHARE`, `RESTORE`, and `DELETE` events with user identity and timestamp.

## Project Structure

```text
campusdrive/
├── .env.example                 # Combined environment reference
├── README.md
├── docs/
│   └── architecture.md          # Mermaid architecture diagram & design notes
├── supabase/
│   └── schema.sql               # PostgreSQL tables, indexes & storage bucket SQL
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── src/
│   │   ├── app.js               # Express app factory & routes
│   │   ├── server.js            # Server entry point
│   │   ├── config/
│   │   │   ├── env.js           # Environment validation
│   │   │   ├── supabase.js      # Stateless Supabase client
│   │   │   └── systemConfig.js  # Central limits (15 MB, 10 min, 3 versions, allowed types)
│   │   ├── controllers/         # auth, tenant, file, share, activity controllers
│   │   ├── db/database.js       # PostgreSQL & Storage operations
│   │   ├── middleware/          # JWT auth, tenant membership, memory multer, error handler
│   │   ├── routes/              # Express routers
│   │   └── utils/               # Validators & formatters
│   └── tests/api.test.js        # Automated integration tests
└── frontend/
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── vercel.json              # Vercel SPA routing rewrite
    └── src/
        ├── App.jsx
        ├── index.css            # Clean white & light-blue responsive UI
        ├── api/client.js        # REST API client (React never touches Supabase directly)
        ├── components/          # Sidebar, Dashboard cards, File table, Modals
        └── utils/format.js
```

## 1. Supabase Setup (Database & Storage)

1. Create a free project on [Supabase](https://supabase.com/).
2. Open the **SQL Editor** in your Supabase dashboard.
3. Copy and run the entire contents of [`supabase/schema.sql`](supabase/schema.sql).
   - This creates all tables (`users`, `tenants`, `tenant_members`, `files`, `file_versions`, `share_links`, `activity_logs`), indexes, and the private `campusdrive-files` storage bucket.
4. Go to **Project Settings → API** and copy:
   - **Project URL** (`SUPABASE_URL`)
   - **service_role secret key** (`SUPABASE_SERVICE_ROLE_KEY`) — *keep this strictly on the backend!*

## 2. Local Execution Instructions

### Backend Setup

```bash
cd backend
cp .env.example .env
# Edit backend/.env with your SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and a random JWT_SECRET
npm install
npm run dev
```

The backend runs at `http://localhost:5000`. Verify it with:
```bash
curl http://localhost:5000/health
```

### Frontend Setup

```bash
cd frontend
cp .env.example .env
# Ensure VITE_API_BASE_URL=http://localhost:5000
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

### Running Automated Tests

```bash
cd backend
npm test
```

```bash
cd frontend
npm run build
```

## 3. Required Backend API Endpoints

| Method | Endpoint | Auth / Scope | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Stateless health check & active system limits |
| `POST` | `/api/auth/signup` | Public | Create user account |
| `POST` | `/api/auth/login` | Public | Authenticate user & receive JWT |
| `GET` | `/api/auth/me` | JWT | Get user profile & joined tenants |
| `POST` | `/api/tenants` | JWT | Create club/department tenant (Owner) |
| `POST` | `/api/tenants/join` | JWT | Join tenant by invitation code (Member) |
| `GET` | `/api/tenants/:id/usage` | JWT + Member | Get tenant storage used, quota, remaining bytes |
| `GET` | `/api/tenants/:id/members` | JWT + Member | List members (Owner also sees invite code) |
| `POST` | `/api/files` | JWT + Tenant | Upload PDF/PNG/JPG/DOCX to Supabase Storage |
| `GET` | `/api/files` | JWT + Tenant | List files & current storage usage |
| `GET` | `/api/files/:id/download` | JWT + Tenant | Download active or specific version |
| `DELETE` | `/api/files/:id` | JWT + Tenant | Delete file & versions (Owner or uploader) |
| `GET` | `/api/files/:id/versions` | JWT + Tenant | View up to 3 retained versions |
| `POST` | `/api/files/:id/versions/:versionId/restore` | JWT + Tenant | Restore a previous version as active |
| `POST` | `/api/files/:id/share` | JWT + Tenant | Generate 10-minute shareable download link |
| `GET` | `/s/:token` | Public | Download shared file or return 410 if expired |
| `GET` | `/api/activities` | JWT + Tenant | List recent tenant activity logs |

## 4. Free-Tier Deployment Instructions

### Deploy Backend on Render

1. Push this repository to GitHub.
2. Create a new **Web Service** on [Render](https://render.com/) connected to your GitHub repo.
3. Configure:
   - **Root Directory:** `backend`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
4. Add Environment Variables in Render:
   - `NODE_ENV=production`
   - `JWT_SECRET=<your-strong-random-secret>`
   - `JWT_EXPIRES_IN=7d`
   - `SUPABASE_URL=<your-supabase-url>`
   - `SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>`
   - `SUPABASE_STORAGE_BUCKET=campusdrive-files`
   - `FRONTEND_URL=https://your-vercel-app.vercel.app`
5. Deploy and copy your Render URL (e.g., `https://campusdrive-api.onrender.com`).

### Deploy Frontend on Vercel

1. Import the same GitHub repository into [Vercel](https://vercel.com/).
2. Configure:
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add Environment Variable in Vercel:
   - `VITE_API_BASE_URL=https://campusdrive-api.onrender.com`
4. Deploy, then update `FRONTEND_URL` in Render to match your live Vercel URL.
