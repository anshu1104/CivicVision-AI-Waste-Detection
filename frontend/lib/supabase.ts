import { createBrowserClient } from "@supabase/ssr";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    "⚠️  Supabase environment variables are missing. " +
      "Please set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local"
  );
}

// Browser-side Supabase client (uses anon key — safe for frontend)
export const supabase = createBrowserClient(
  supabaseUrl || "https://placeholder.supabase.co",
  supabaseAnonKey || "placeholder"
);

// Database types
export interface PredictionImage {
  id: string;
  user_id: string;
  image_url: string;
  image_path: string;
  filename: string | null;
  file_size: number | null;
  created_at: string;
  detections?: Detection[];
}

export interface Detection {
  id: string;
  prediction_id: string;
  detected_class: string;
  confidence: number;
  bbox: [number, number, number, number]; // [x1, y1, x2, y2]
  created_at: string;
}
