-- ============================================================
-- CivicVision - Supabase PostgreSQL Schema
-- Run this in your Supabase SQL Editor
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- TABLE: prediction_images
-- Stores metadata about each analyzed image
-- ============================================================
CREATE TABLE IF NOT EXISTS public.prediction_images (
    id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    image_url     TEXT NOT NULL,          -- Public URL from Supabase Storage
    image_path    TEXT NOT NULL,          -- Storage path (bucket/path)
    filename      TEXT,                   -- Original filename
    file_size     BIGINT,                 -- File size in bytes
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for faster user-scoped queries
CREATE INDEX IF NOT EXISTS idx_prediction_images_user_id
    ON public.prediction_images(user_id);

CREATE INDEX IF NOT EXISTS idx_prediction_images_created_at
    ON public.prediction_images(created_at DESC);

-- ============================================================
-- TABLE: detections
-- One row per detected object within a prediction
-- ============================================================
CREATE TABLE IF NOT EXISTS public.detections (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    prediction_id   UUID NOT NULL REFERENCES public.prediction_images(id) ON DELETE CASCADE,
    detected_class  TEXT NOT NULL,        -- Class name from YOLO model
    confidence      NUMERIC(5,4) NOT NULL, -- e.g. 0.9123
    bbox            JSONB NOT NULL,       -- [x1, y1, x2, y2] in pixels
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for faster joins from prediction_images
CREATE INDEX IF NOT EXISTS idx_detections_prediction_id
    ON public.detections(prediction_id);

CREATE INDEX IF NOT EXISTS idx_detections_class
    ON public.detections(detected_class);

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

-- Enable RLS on both tables
ALTER TABLE public.prediction_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.detections ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- RLS POLICIES: prediction_images
-- ============================================================

-- Users can SELECT only their own images
CREATE POLICY "Users can view own prediction images"
    ON public.prediction_images
    FOR SELECT
    USING (auth.uid() = user_id);

-- Users can INSERT only images with their own user_id
CREATE POLICY "Users can insert own prediction images"
    ON public.prediction_images
    FOR INSERT
    WITH CHECK (auth.uid() = user_id);

-- Users can DELETE only their own images
CREATE POLICY "Users can delete own prediction images"
    ON public.prediction_images
    FOR DELETE
    USING (auth.uid() = user_id);

-- ============================================================
-- RLS POLICIES: detections
-- ============================================================

-- Users can SELECT only detections linked to their own images
CREATE POLICY "Users can view own detections"
    ON public.detections
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1
            FROM public.prediction_images pi
            WHERE pi.id = detections.prediction_id
              AND pi.user_id = auth.uid()
        )
    );

-- Users can INSERT detections linked to their own images
CREATE POLICY "Users can insert own detections"
    ON public.detections
    FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.prediction_images pi
            WHERE pi.id = detections.prediction_id
              AND pi.user_id = auth.uid()
        )
    );

-- Users can DELETE detections linked to their own images
CREATE POLICY "Users can delete own detections"
    ON public.detections
    FOR DELETE
    USING (
        EXISTS (
            SELECT 1
            FROM public.prediction_images pi
            WHERE pi.id = detections.prediction_id
              AND pi.user_id = auth.uid()
        )
    );

-- ============================================================
-- SERVICE ROLE BYPASS (for backend inserts via service role key)
-- ============================================================

-- The backend uses the service role key which bypasses RLS by default.
-- No extra policies needed for service role operations.

-- ============================================================
-- USEFUL VIEWS (optional but helpful for dashboard)
-- ============================================================

CREATE OR REPLACE VIEW public.user_stats AS
SELECT
    pi.user_id,
    COUNT(DISTINCT pi.id)   AS total_images,
    COUNT(d.id)             AS total_detections,
    MAX(pi.created_at)      AS last_analyzed_at
FROM public.prediction_images pi
LEFT JOIN public.detections d ON d.prediction_id = pi.id
GROUP BY pi.user_id;

-- ============================================================
-- DONE
-- ============================================================
