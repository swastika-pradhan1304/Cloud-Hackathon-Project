# CampusDrive Architecture

CampusDrive uses a stateless 3-tier cloud architecture designed for free-tier deployment on **Vercel** (Frontend), **Render** (Backend API), and **Supabase** (PostgreSQL + Object Storage).

## System Architecture Diagram

```mermaid
flowchart LR
    User["Student / Faculty Browser"] -->|"HTTPS (React SPA)"| Frontend["Frontend: React + Vite (Vercel)"]
    Frontend -->|"REST API + JWT + x-tenant-id"| Backend["Backend: Node.js + Express (Render)"]
    User -->|"Direct Share Link GET /s/:token"| Backend

    subgraph Supabase["Supabase Cloud (Free Tier)"]
        PG[("Supabase PostgreSQL\nusers, tenants, tenant_members,\nfiles, file_versions, share_links, activity_logs")]
        Storage[("Supabase Storage\nPrivate Bucket: campusdrive-files")]
    end

    Backend -->|"Service Role HTTPS Queries"| PG
    Backend -->|"In-Memory Buffer Upload / Stream"| Storage
```

## Key Architectural Decisions

1. **Zero Direct Database Access from Frontend**: React communicates exclusively with the Express.js backend via REST APIs (`VITE_API_BASE_URL`). Supabase credentials (`SUPABASE_SERVICE_ROLE_KEY`) remain strictly on the backend.
2. **Stateless Backend & Memory-Only Uploads**: `multer.memoryStorage()` buffers uploaded files in RAM and streams them straight to Supabase Storage. No local disk folders are used on the backend.
3. **Tenant Isolation**: Every protected route passes through `requireAuth` (JWT verification) and `requireTenantMembership` (checking `tenant_members` for `x-tenant-id` or `:id`). Users cannot read, upload, download, share, or delete files belonging to another tenant.
4. **Live Quota & Automatic Version Pruning**: Storage usage is computed from retained rows in `file_versions` against the 15 MB tenant quota (`SYSTEM_CONFIG.STORAGE_QUOTA_BYTES`). Uploading an existing filename increments `version_number` and prunes versions older than the latest 3 from both Supabase Storage and PostgreSQL.
5. **Time-Limited Share Links**: `POST /api/files/:id/share` generates a 48-character hex token expiring after 10 minutes (`expires_at`). `GET /s/:token` validates the token and expiry timestamp before streaming the file from Supabase Storage.
