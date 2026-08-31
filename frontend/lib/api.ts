/**
 * Centralized API client for the CivicVision FastAPI backend.
 * Uses NEXT_PUBLIC_API_URL — never hardcodes localhost.
 */

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

// export interface DetectionResult {
//   class: string;
//   confidence: number;
//   bbox: [number, number, number, number]; // [x1, y1, x2, y2]
// }
export interface DetectionResult {
    class: string;
    confidence: number;
    box: {
        x1: number;
        y1: number;
        x2: number;
        y2: number;
    };
}

export interface PredictResponse {
  success: boolean;
  detections: DetectionResult[];
  total_detections: number;
  image_width: number;
  image_height: number;
  model_classes: string[];
}

export interface HealthResponse {
  status: string;
  model_loaded: boolean;
  model_path: string;
  model_classes: string[];
  version: string;
}

class APIError extends Error {
  constructor(
    message: string,
    public status?: number,
    public detail?: string
  ) {
    super(message);
    this.name = "APIError";
  }
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let detail = "";
    try {
      const body = await response.json();
      detail = body.detail || JSON.stringify(body);
    } catch {
      detail = await response.text();
    }
    throw new APIError(
      `API request failed: ${response.status} ${response.statusText}`,
      response.status,
      detail
    );
  }
  return response.json() as Promise<T>;
}

/**
 * Check if the backend is running and the model is loaded.
 */
export async function checkHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_BASE_URL}/health`, {
    method: "GET",
    headers: { "Content-Type": "application/json" },
  });
  return handleResponse<HealthResponse>(response);
}

/**
 * Run YOLO inference on an image file.
 * Returns detection results with class names, confidence, and bounding boxes.
 */
export async function runPrediction(file: File): Promise<PredictResponse> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(`${API_BASE_URL}/predict`, {
    method: "POST",
    body: formData,
    // Don't set Content-Type — browser sets it with correct boundary for multipart
  });
  return handleResponse<PredictResponse>(response);
}

/**
 * Get all class names from the loaded model.
 */
export async function getModelClasses(): Promise<{
  classes: string[];
  count: number;
}> {
  const response = await fetch(`${API_BASE_URL}/classes`);
  return handleResponse(response);
}

export { APIError, API_BASE_URL };
