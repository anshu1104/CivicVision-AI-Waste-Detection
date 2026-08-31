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


 
