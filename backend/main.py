# """
# CivicVision - FastAPI Backend
# AI-powered waste detection using YOLO11n (best.pt)
# """

# import os
# import io
# import uuid
# import logging
# from contextlib import asynccontextmanager
# from pathlib import Path
# from typing import Optional

# from fastapi import FastAPI, File, UploadFile, HTTPException, Header, Depends
# from fastapi.middleware.cors import CORSMiddleware
# from fastapi.responses import JSONResponse
# from dotenv import load_dotenv
# from PIL import Image
# import numpy as np

# # ---------------------------------------------------------------------------
# # Load environment variables
# # ---------------------------------------------------------------------------
# load_dotenv()

# FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:3000")
# SUPABASE_URL = os.getenv("SUPABASE_URL", "")
# SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")

# # ---------------------------------------------------------------------------
# # Logging
# # ---------------------------------------------------------------------------
# logging.basicConfig(
#     level=logging.INFO,
#     format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
# )
# logger = logging.getLogger("civicvision")

# # ---------------------------------------------------------------------------
# # Model configuration
# # ---------------------------------------------------------------------------
# MODEL_PATH = Path(__file__).parent / "models" / "best.pt"
# MAX_FILE_SIZE_MB = 10
# ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}

# # ---------------------------------------------------------------------------
# # Global model holder
# # ---------------------------------------------------------------------------
# yolo_model = None


# @asynccontextmanager
# async def lifespan(app: FastAPI):
#     """Load YOLO model once at startup, release at shutdown."""
#     global yolo_model
#     logger.info("=" * 60)
#     logger.info("CivicVision Backend starting...")
#     logger.info(f"Looking for model at: {MODEL_PATH.resolve()}")

#     if not MODEL_PATH.exists():
#         logger.error(
#             f"CRITICAL: Model file not found at {MODEL_PATH.resolve()}. "
#             "Please place your trained best.pt at backend/models/best.pt"
#         )
#         # We don't crash here so /health still works; /predict will return 503
#     else:
#         try:
#             from ultralytics import YOLO
#             yolo_model = YOLO(str(MODEL_PATH))
#             class_names = list(yolo_model.names.values()) if yolo_model.names else []
#             logger.info(f"Model loaded successfully!")
#             logger.info(f"Model classes ({len(class_names)}): {class_names}")
#         except Exception as e:
#             logger.error(f"Failed to load YOLO model: {e}")
#             yolo_model = None

#     logger.info("=" * 60)
#     yield

#     # Shutdown
#     yolo_model = None
#     logger.info("CivicVision Backend shutting down.")


# # ---------------------------------------------------------------------------
# # FastAPI app
# # ---------------------------------------------------------------------------
# app = FastAPI(
#     title="CivicVision API",
#     description="AI-powered waste detection using YOLO11n. Upload an image to get real-time waste detection results.",
#     version="1.0.0",
#     lifespan=lifespan,
# )

# # ---------------------------------------------------------------------------
# # CORS
# # ---------------------------------------------------------------------------
# allowed_origins = [FRONTEND_URL, "http://localhost:3000", "http://127.0.0.1:3000"]
# # Remove duplicates
# allowed_origins = list(set(allowed_origins))

# app.add_middleware(
#     CORSMiddleware,
#     allow_origins=allowed_origins,
#     allow_credentials=True,
#     allow_methods=["*"],
#     allow_headers=["*"],
# )


# # ---------------------------------------------------------------------------
# # Helper: validate uploaded image
# # ---------------------------------------------------------------------------
# def validate_image_file(file: UploadFile, content: bytes) -> None:
#     """Raise HTTPException if the file is invalid."""
#     # Check content type
#     if file.content_type not in ALLOWED_CONTENT_TYPES:
#         raise HTTPException(
#             status_code=415,
#             detail=f"Unsupported file type '{file.content_type}'. Allowed: JPEG, PNG, WebP, GIF.",
#         )

#     # Check file size
#     size_mb = len(content) / (1024 * 1024)
#     if size_mb > MAX_FILE_SIZE_MB:
#         raise HTTPException(
#             status_code=413,
#             detail=f"File too large ({size_mb:.1f} MB). Maximum allowed: {MAX_FILE_SIZE_MB} MB.",
#         )

#     # Verify it's actually an image
#     try:
#         img = Image.open(io.BytesIO(content))
#         img.verify()
#     except Exception:
#         raise HTTPException(status_code=400, detail="Invalid image file. Could not decode image.")


# # ---------------------------------------------------------------------------
# # Routes
# # ---------------------------------------------------------------------------
# @app.get("/health", tags=["Health"])
# async def health_check():
#     """Health check endpoint. Returns model status as well."""
#     model_loaded = yolo_model is not None
#     model_classes = list(yolo_model.names.values()) if model_loaded else []
#     return {
#         "status": "ok",
#         "model_loaded": model_loaded,
#         "model_path": str(MODEL_PATH.resolve()),
#         "model_classes": model_classes,
#         "version": "1.0.0",
#     }


# @app.post("/predict", tags=["Detection"])
# async def predict(file: UploadFile = File(...)):
#     """
#     Run YOLO11n inference on the uploaded image.

#     Returns detected waste objects with class names, confidence scores,
#     and bounding boxes. Class names are read directly from the model.
#     """
#     # Check model availability
#     if yolo_model is None:
#         raise HTTPException(
#             status_code=503,
#             detail=(
#                 "Model not loaded. Please ensure backend/models/best.pt exists "
#                 "and the server was restarted."
#             ),
#         )

#     # Read file content
#     try:
#         content = await file.read()
#     except Exception as e:
#         raise HTTPException(status_code=400, detail=f"Could not read uploaded file: {e}")

#     # Validate
#     validate_image_file(file, content)

#     # Convert to PIL Image
#     try:
#         pil_image = Image.open(io.BytesIO(content)).convert("RGB")
#     except Exception as e:
#         raise HTTPException(status_code=400, detail=f"Failed to decode image: {e}")

#     # Run YOLO inference
#     try:
#         logger.info(f"Running inference on image: {file.filename} ({len(content) / 1024:.1f} KB)")
#         results = yolo_model(pil_image, verbose=False)
#     except Exception as e:
#         logger.error(f"YOLO inference failed: {e}")
#         raise HTTPException(status_code=500, detail=f"YOLO inference failed: {str(e)}")

#     # Parse detections
#     detections = []
#     try:
#         for result in results:
#             boxes = result.boxes
#             if boxes is None:
#                 continue
#             for box in boxes:
#                 class_id = int(box.cls[0].item())
#                 class_name = yolo_model.names[class_id]
#                 confidence = float(box.conf[0].item())
#                 # bbox as [x1, y1, x2, y2] in pixels
#                 bbox = [round(float(v), 2) for v in box.xyxy[0].tolist()]
#                 detections.append(
#                     {
#                         "class": class_name,
#                         "confidence": round(confidence, 4),
#                         "bbox": bbox,  # [x1, y1, x2, y2]
#                     }
#                 )
#     except Exception as e:
#         logger.error(f"Failed to parse YOLO results: {e}")
#         raise HTTPException(status_code=500, detail=f"Failed to parse detection results: {str(e)}")

#     logger.info(
#         f"Inference complete: {len(detections)} detection(s) found in '{file.filename}'"
#     )

#     # Image dimensions for frontend rendering
#     width, height = pil_image.size

#     return {
#         "success": True,
#         "detections": detections,
#         "total_detections": len(detections),
#         "image_width": width,
#         "image_height": height,
#         "model_classes": list(yolo_model.names.values()),
#     }


# @app.get("/classes", tags=["Detection"])
# async def get_model_classes():
#     """Return all class names the model can detect."""
#     if yolo_model is None:
#         raise HTTPException(status_code=503, detail="Model not loaded.")
#     return {
#         "classes": list(yolo_model.names.values()),
#         "count": len(yolo_model.names),
#     }


# # ---------------------------------------------------------------------------
# # Root redirect to docs
# # ---------------------------------------------------------------------------
# @app.get("/", include_in_schema=False)
# async def root():
#     from fastapi.responses import RedirectResponse
#     return RedirectResponse(url="/docs")

from fastapi import FastAPI, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from ultralytics import YOLO
from PIL import Image
import io
import os

app = FastAPI(title="Waste Detection API")

# =========================
# CORS
# =========================
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3001",
        "http://127.0.0.1:3001",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# =========================
# MODEL
# =========================
MODEL_PATH = os.path.join(
    os.path.dirname(__file__),
    "models",
    "best.pt"
)

model = YOLO(MODEL_PATH)

# =========================
# HEALTH CHECK
# =========================
@app.get("/health")
def health():
    return {
        "status": "ok",
        "model_loaded": True,
        "model_path": MODEL_PATH,
        "model_classes": list(model.names.values()),
        "version": "1.0.0"
    }


# =========================
# PREDICT
# =========================
@app.post("/predict")
async def predict(file: UploadFile = File(...)):

    # Check file type
    if not file.content_type or not file.content_type.startswith("image/"):
        return {
            "success": False,
            "error": "Please upload an image file."
        }

    # Read image
    image_bytes = await file.read()
    image = Image.open(io.BytesIO(image_bytes)).convert("RGB")

    # YOLO prediction
    results = model.predict(
        source=image,
        conf=0.25,
        verbose=False
    )

    result = results[0]

    detections = []

    # Extract detections
    if result.boxes is not None:
        for box in result.boxes:

            class_id = int(box.cls[0])
            confidence = float(box.conf[0])

            class_name = model.names[class_id]

            x1, y1, x2, y2 = box.xyxy[0].tolist()

            detections.append({
                "class": class_name,
                "confidence": round(confidence, 3),
                "box": {
                    "x1": round(x1, 2),
                    "y1": round(y1, 2),
                    "x2": round(x2, 2),
                    "y2": round(y2, 2)
                }
            })

    # Count each class
    counts = {}

    for detection in detections:
        class_name = detection["class"]

        if class_name not in counts:
            counts[class_name] = 0

        counts[class_name] += 1

    return {
        "success": True,
        "filename": file.filename,
        "total_detections": len(detections),
        "counts": counts,
        "detections": detections
    }