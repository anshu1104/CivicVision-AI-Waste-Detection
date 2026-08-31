# CivicVision

**AI-powered waste detection platform** — Upload an image, our YOLO11n model detects waste objects in real time, and results are stored to your personal history dashboard.

---

## Architecture

```
User
 ↓
Next.js 14 Frontend (TypeScript + Tailwind)
 ↓
FastAPI Backend (Python)
 ↓
YOLO11n → backend/models/best.pt
 ↓
Prediction Results
 ↓
Supabase (PostgreSQL + Storage + Auth)
 ↓
Dashboard / History
```

---

## Requirements

| Tool | Version |
|------|---------|
| Node.js | ≥ 18.x |
| Python | ≥ 3.10 |
| npm | ≥ 9.x |
| pip | latest |

---

## Environment Variables

### Frontend (`frontend/.env.local`)

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
NEXT_PUBLIC_API_URL=http://localhost:8000
```

### Backend (`backend/.env`)

```env
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here
FRONTEND_URL=http://localhost:3000
```

> ⚠️ **Never commit `.env` files.** The `.gitignore` excludes them.  
> ⚠️ **Never expose `SUPABASE_SERVICE_ROLE_KEY` to the frontend.**

---

## Supabase Setup

### 1. Create a Supabase Project

1. Go to [supabase.com](https://supabase.com) → **New Project**
2. Note your **Project URL** and **API Keys** (Settings → API)

### 2. Run the SQL Schema

1. In the Supabase Dashboard → **SQL Editor** → **New Query**
2. Copy and paste the contents of [`supabase/schema.sql`](supabase/schema.sql)
3. Click **Run**

This creates:
- `prediction_images` table
- `detections` table
- Row Level Security policies
- Indexes
- `user_stats` view

### 3. Create Storage Bucket

1. Supabase Dashboard → **Storage** → **New Bucket**
2. Name: `waste-images`
3. **Public bucket**: ✅ Yes (so uploaded images can be displayed)
4. Add storage policy (in SQL Editor):

```sql
-- Allow authenticated users to upload to their own folder
CREATE POLICY "Users can upload waste images"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'waste-images'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- Allow authenticated users to read their own images
CREATE POLICY "Users can read own waste images"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'waste-images'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- Allow public read (for displaying images)
CREATE POLICY "Public read waste images"
ON storage.objects FOR SELECT
USING (bucket_id = 'waste-images');
```

### 4. Get Your Keys

From Supabase → **Settings** → **API**:

| Variable | Where to find |
|----------|--------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `anon` / `public` key |
| `SUPABASE_SERVICE_ROLE_KEY` | `service_role` key (keep secret!) |

---

## Model Setup

> ⚠️ **Critical:** Place your trained `best.pt` file at:
> ```
> backend/models/best.pt
> ```
> The backend will fail to run inference without this file.

The backend automatically reads class names from the loaded model — no hardcoding required.

---

## Installation & Running Locally

### Backend

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate        # macOS/Linux
# venv\Scripts\activate         # Windows

# Install dependencies
pip install -r requirements.txt

# Create environment file
cp .env.example .env
# Edit .env and fill in your Supabase values

# Start the backend
uvicorn main:app --reload --port 8000
```

Backend runs at: http://localhost:8000  
Swagger docs: http://localhost:8000/docs

### Frontend

```bash
cd frontend

# Install dependencies
npm install

# Create environment file
cp .env.example .env.local
# Edit .env.local and fill in your Supabase values

# Start the frontend
npm run dev
```

Frontend runs at: http://localhost:3000

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/health` | Health check + model status |
| `GET` | `/classes` | List all model class names |
| `POST` | `/predict` | Run YOLO inference on uploaded image |
| `GET` | `/docs` | Swagger UI |

### `POST /predict`

**Request:** `multipart/form-data` with field `file` (image)

**Response:**
```json
{
  "success": true,
  "detections": [
    {
      "class": "actual_class_name",
      "confidence": 0.9123,
      "bbox": [100.0, 120.0, 300.0, 400.0]
    }
  ],
  "total_detections": 1,
  "image_width": 640,
  "image_height": 480,
  "model_classes": ["class1", "class2"]
}
```

---

## Deployment

### Frontend → Vercel

1. Push your repo to GitHub
2. Import to [vercel.com](https://vercel.com)
3. Set root directory to `frontend`
4. Add environment variables in Vercel dashboard
5. Deploy

### Backend → Railway / Render / Fly.io

**Railway:**
1. Create new project → Deploy from GitHub
2. Set root directory to `backend`
3. Add environment variables
4. Set start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`

**Render:**
1. New Web Service → Connect repo
2. Root directory: `backend`
3. Build command: `pip install -r requirements.txt`
4. Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`

After deployment, update `NEXT_PUBLIC_API_URL` in your frontend to point to the deployed backend URL.

---

## Troubleshooting

| Problem | Solution |
|---------|----------|
| `Model not loaded` error | Ensure `backend/models/best.pt` exists and is a valid YOLO `.pt` file |
| CORS error | Ensure `FRONTEND_URL` in backend `.env` matches your frontend URL exactly |
| Supabase 401 errors | Verify your anon/service role keys are correct |
| Storage upload fails | Ensure `waste-images` bucket exists and storage policies are applied |
| Empty dashboard | Run a detection first — dashboard shows real data only |
| `best.pt is a directory` error | The ZIP extraction corrupted your model. Re-extract or manually copy the `.pt` file |

---

## Project Structure

```
anshu-sih/
├── backend/
│   ├── main.py              # FastAPI app + YOLO inference
│   ├── models/
│   │   └── best.pt          # Your trained YOLO11n model (place here!)
│   ├── requirements.txt
│   ├── .env                 # (gitignored)
│   └── .env.example
├── frontend/
│   ├── app/
│   │   ├── (auth)/
│   │   │   ├── login/
│   │   │   └── signup/
│   │   ├── dashboard/
│   │   ├── detect/
│   │   ├── history/
│   │   └── profile/
│   ├── components/
│   ├── lib/
│   │   ├── supabase.ts
│   │   └── api.ts
│   ├── .env.local           # (gitignored)
│   └── .env.example
├── supabase/
│   └── schema.sql
├── README.md
└── .gitignore
```
