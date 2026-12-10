# Database Load Balancer & Connection Pooler (AgriApp)

Folder ini menyediakan lapisan **Infrastructure Load Balancer (HAProxy + PgBouncer)** di depan PostgreSQL Primary dan Read Replicas untuk deployment VPS/Docker, melengkapi **Application-Level Read/Write Load Balancer** di `lib/db-load-balancer.ts` dan `lib/prisma.ts`.

## Arsitektur Aliran Data

```text
Next.js App (lib/prisma.ts)
 ├── WRITE & $transaction ──> DATABASE_URL (PgBouncer Write :6432 -> HAProxy :5433 -> PG Primary)
 └── READ (Round-Robin)   ──> DATABASE_REPLICA_URLS (PgBouncer Read :6433 -> HAProxy :5434 -> PG Replicas [backup: Primary])
```

## Cara Menjalankan (Docker / VPS)

1. Salin template environment:
   ```bash
   cp .env.example .env
   ```
2. Isi host PostgreSQL Primary, Read Replicas, kredensial DB, dan kredensial HAProxy Stats pada `.env`, serta tempatkan sertifikat root CA PostgreSQL di `./certs/root.crt` (PgBouncer mewajibkan TLS terverifikasi `verify-ca` ke backend agar tidak jatuh ke plaintext).
3. Jalankan stack:
   ```bash
   docker compose up -d
   ```
4. Arahkan aplikasi AgriApp ke endpoint pooler lokal:
   ```env
   DATABASE_URL="postgresql://agri_app:PASSWORD@127.0.0.1:6432/agri_db?pgbouncer=true&connection_limit=5&pool_timeout=10"
   DATABASE_REPLICA_URLS="postgresql://agri_app:PASSWORD@127.0.0.1:6433/agri_db?pgbouncer=true&connection_limit=5&pool_timeout=10"
   ```
5. Pantau status backend HAProxy di `http://127.0.0.1:8404/stats` atau melalui endpoint Admin AgriApp `GET /api/health/db`.

## Mode Serverless (Vercel + Neon/Supabase)

Di Vercel Serverless, container Docker tidak dijalankan di dalam fungsi Vercel. Cukup set variabel berikut di Dashboard Vercel:
- `DATABASE_URL`: endpoint pooled Primary (mis. Neon Pooler / Supabase port 6543 dengan `?pgbouncer=true&connection_limit=1&pool_timeout=10`).
- `DATABASE_REPLICA_URLS`: satu atau lebih endpoint pooled Read Replica dipisahkan koma (`,`).
- Jika `DATABASE_REPLICA_URLS` dikosongkan, `lib/prisma.ts` otomatis berjalan dalam mode `PRIMARY_ONLY` tanpa error.
