"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import Image from "next/image";
import { supabase } from "@/lib/supabase";
import { runPrediction, PredictResponse, APIError } from "@/lib/api";
import { useAuth } from "@/components/providers/AuthProvider";
import { toast } from "@/components/ui/Toaster";
import { formatConfidence, getConfidenceColor, getClassColor } from "@/lib/utils";

const MAX_FILE_SIZE_MB = 10;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

type Step = "idle" | "uploading" | "analyzing" | "done" | "error";

interface BBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  class: string;
  confidence: number;
}

export default function DetectPage() {
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const [step, setStep] = useState<Step>("idle");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<PredictResponse | null>(null);
  const [savedImageUrl, setSavedImageUrl] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [imgNaturalSize, setImgNaturalSize] = useState({ w: 0, h: 0 });
  const [imgDisplaySize, setImgDisplaySize] = useState({ w: 0, h: 0 });

  // Draw bounding boxes on canvas overlay
  const drawBBoxes = useCallback(
    (detections: PredictResponse["detections"], naturalW: number, naturalH: number) => {
      const canvas = canvasRef.current;
      const imgEl = imgRef.current;
      if (!canvas || !imgEl || !detections.length) return;

      const displayW = imgEl.clientWidth;
      const displayH = imgEl.clientHeight;
      canvas.width = displayW;
      canvas.height = displayH;
      setImgDisplaySize({ w: displayW, h: displayH });

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const scaleX = displayW / naturalW;
      const scaleY = displayH / naturalH;

      ctx.clearRect(0, 0, displayW, displayH);

      detections.forEach((det) => {
        // const [x1, y1, x2, y2] = det.bbox;
        const { x1, y1, x2, y2 } = det.box;
        const sx1 = x1 * scaleX;
        const sy1 = y1 * scaleY;
        const sw = (x2 - x1) * scaleX;
        const sh = (y2 - y1) * scaleY;

        // Box
        ctx.strokeStyle = "#10b981";
        ctx.lineWidth = 2;
        ctx.strokeRect(sx1, sy1, sw, sh);

        // Label background
        const label = `${det.class} ${formatConfidence(det.confidence)}`;
        ctx.font = "bold 12px Inter, sans-serif";
        const textW = ctx.measureText(label).width + 12;
        ctx.fillStyle = "rgba(16, 185, 129, 0.9)";
        ctx.fillRect(sx1, sy1 - 22, textW, 22);

        // Label text
        ctx.fillStyle = "#ffffff";
        ctx.fillText(label, sx1 + 6, sy1 - 6);
      });
    },
    []
  );

  useEffect(() => {
    if (result && imgNaturalSize.w > 0) {
      drawBBoxes(result.detections, result.image_width, result.image_height);
    }
  }, [result, imgNaturalSize, drawBBoxes]);

  function validateFile(f: File): string | null {
    if (!ALLOWED_TYPES.includes(f.type)) {
      return `Unsupported file type. Please upload JPEG, PNG, or WebP.`;
    }
    if (f.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      return `File too large (${(f.size / 1024 / 1024).toFixed(1)} MB). Maximum: ${MAX_FILE_SIZE_MB} MB.`;
    }
    return null;
  }

  function handleFileSelect(f: File) {
    const err = validateFile(f);
    if (err) {
      toast(err, "error");
      return;
    }
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setResult(null);
    setSavedImageUrl(null);
    setErrorMsg(null);
    setStep("idle");
  }

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (f) handleFileSelect(f);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) handleFileSelect(f);
  }

  function handleReset() {
    setFile(null);
    setPreview(null);
    setResult(null);
    setSavedImageUrl(null);
    setErrorMsg(null);
    setStep("idle");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleAnalyze() {
    if (!file || !user) return;
    setErrorMsg(null);

    try {
      // ─── Step 1: Upload to Supabase Storage ───
      setStep("uploading");
      const ext = file.name.split(".").pop() || "jpg";
      const storagePath = `${user.id}/${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("waste-images")
        .upload(storagePath, file, {
          contentType: file.type,
          upsert: false,
        });

      if (uploadError) {
        throw new Error(`Storage upload failed: ${uploadError.message}`);
      }

      const { data: urlData } = supabase.storage
        .from("waste-images")
        .getPublicUrl(storagePath);

      const imageUrl = urlData.publicUrl;
      setSavedImageUrl(imageUrl);

      // ─── Step 2: Run YOLO inference via FastAPI ───
      setStep("analyzing");
      const prediction = await runPrediction(file);
      setResult(prediction);

      // ─── Step 3: Save to Supabase DB ───
      const { data: imgRecord, error: insertImgErr } = await supabase
        .from("prediction_images")
        .insert({
          user_id: user.id,
          image_url: imageUrl,
          image_path: storagePath,
          // filename: file.name,
          // file_size: file.size,
        })
        .select()
        .single();

      if (insertImgErr) {
        console.error("Failed to save prediction metadata:", insertImgErr);
        toast("Prediction done but failed to save to database.", "warning");
      } else if (prediction.detections.length > 0 && imgRecord) {
        const detectionsToInsert = prediction.detections.map((d) => ({
          prediction_id: imgRecord.id,
          detected_class: d.class,
          confidence: d.confidence,
          bbox: d.box,
        }));

        const { error: insertDetErr } = await supabase
          .from("detections")
          .insert(detectionsToInsert);

        if (insertDetErr) {
          console.error("Failed to save detections:", insertDetErr);
        }
      }

      setStep("done");
      toast(
        prediction.total_detections > 0
          ? `Detected ${prediction.total_detections} object(s)!`
          : "Analysis complete — no objects detected.",
        "success"
      );
    } catch (err: any) {
      setStep("error");
      let msg = "An unexpected error occurred.";
      if (err instanceof APIError) {
        if (err.status === 503) {
          msg = "Backend is unavailable or model is not loaded. Please start the backend server.";
        } else if (err.status === 415) {
          msg = "Unsupported image format.";
        } else if (err.status === 413) {
          msg = "Image is too large.";
        } else {
          msg = err.detail || err.message;
        }
      } else if (err instanceof Error) {
        if (err.message.includes("fetch")) {
          msg = "Cannot reach the backend. Is it running on port 8000?";
        } else {
          msg = err.message;
        }
      }
      setErrorMsg(msg);
      toast(msg, "error");
    }
  }

  const isLoading = step === "uploading" || step === "analyzing";

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold">Waste Detection</h1>
        <p className="text-gray-400 mt-1">
          Upload an image and our YOLO11n model will detect waste objects in real time.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Left: Upload panel */}
        <div className="space-y-6">
          {/* Drop zone */}
          {!preview ? (
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`
                relative cursor-pointer rounded-2xl border-2 border-dashed p-12
                flex flex-col items-center justify-center gap-4 transition-all duration-200
                ${dragOver
                  ? "border-green-400 bg-green-500/5"
                  : "border-gray-700 bg-gray-900/40 hover:border-gray-600 hover:bg-gray-900/60"
                }
              `}
            >
              <div className="w-16 h-16 rounded-2xl bg-green-500/10 border border-green-500/20 flex items-center justify-center text-green-400">
                <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                    d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
              </div>
              <div className="text-center">
                <p className="text-gray-200 font-medium">Drag & drop your image here</p>
                <p className="text-gray-500 text-sm mt-1">or click to browse files</p>
                <p className="text-gray-600 text-xs mt-2">JPEG, PNG, WebP — max {MAX_FILE_SIZE_MB} MB</p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleInputChange}
                className="hidden"
              />
            </div>
          ) : (
            <div className="relative rounded-2xl overflow-hidden border border-gray-700 bg-gray-900">
              {/* Image with bbox canvas overlay */}
              <div className="relative w-full" style={{ minHeight: 280 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  ref={imgRef}
                  src={preview}
                  alt="Preview"
                  className="w-full h-auto max-h-96 object-contain"
                  onLoad={(e) => {
                    const el = e.currentTarget;
                    setImgNaturalSize({ w: el.naturalWidth, h: el.naturalHeight });
                    if (result) {
                      drawBBoxes(result.detections, result.image_width, result.image_height);
                    }
                  }}
                />
                <canvas
                  ref={canvasRef}
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  style={{ top: 0, left: 0 }}
                />
              </div>

              {/* File info bar */}
              <div className="flex items-center justify-between px-4 py-3 bg-gray-800/60 border-t border-gray-700">
                <div className="min-w-0">
                  <p className="text-sm text-gray-300 truncate">{file?.name}</p>
                  <p className="text-xs text-gray-500">
                    {file ? (file.size / 1024 / 1024).toFixed(2) : 0} MB
                  </p>
                </div>
                <button
                  onClick={handleReset}
                  disabled={isLoading}
                  className="text-gray-500 hover:text-red-400 transition-colors p-1 flex-shrink-0 ml-3"
                  aria-label="Remove image"
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
          )}

          {/* Analyze button */}
          {preview && (
            <button
              onClick={handleAnalyze}
              disabled={isLoading || step === "done"}
              className="btn-primary w-full flex items-center justify-center gap-2"
            >
              {step === "uploading" && (
                <>
                  <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Uploading to storage...
                </>
              )}
              {step === "analyzing" && (
                <>
                  <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Running YOLO analysis...
                </>
              )}
              {step === "done" && (
                <>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Analysis complete
                </>
              )}
              {(step === "idle" || step === "error") && (
                <>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                  </svg>
                  Analyze with AI
                </>
              )}
            </button>
          )}

          {/* Error message */}
          {step === "error" && errorMsg && (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
              {errorMsg}
            </div>
          )}

          {/* Try another */}
          {step === "done" && (
            <button onClick={handleReset} className="btn-secondary w-full text-sm">
              Analyze another image
            </button>
          )}
        </div>

        {/* Right: Results panel */}
        <div>
          {step === "idle" && !result && (
            <div className="card-glass p-10 text-center h-full flex flex-col items-center justify-center">
              <div className="w-16 h-16 rounded-2xl bg-gray-800 flex items-center justify-center mb-4">
                <svg className="w-8 h-8 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                </svg>
              </div>
              <p className="text-gray-500 text-sm">Upload an image and click Analyze to see results</p>
            </div>
          )}

          {isLoading && (
            <div className="card-glass p-10 text-center h-full flex flex-col items-center justify-center">
              <div className="w-16 h-16 rounded-2xl bg-green-500/10 border border-green-500/20 flex items-center justify-center mb-6">
                <svg className="animate-spin w-8 h-8 text-green-400" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              </div>
              <p className="text-gray-300 font-medium">
                {step === "uploading" ? "Uploading image..." : "AI is analyzing..."}
              </p>
              <p className="text-gray-500 text-sm mt-2">
                {step === "uploading"
                  ? "Storing image securely in Supabase"
                  : "Running YOLO11n inference on your image"}
              </p>
            </div>
          )}

          {(step === "done" || step === "error") && result && (
            <div className="card-glass p-6 space-y-6">
              {/* Summary */}
              <div className="flex items-center justify-between pb-4 border-b border-gray-800">
                <h2 className="text-lg font-semibold">Detection Results</h2>
                <span className={`text-sm font-semibold px-3 py-1 rounded-full border ${
                  result.total_detections > 0
                    ? "bg-green-500/10 text-green-400 border-green-500/20"
                    : "bg-gray-800 text-gray-400 border-gray-700"
                }`}>
                  {result.total_detections} object{result.total_detections !== 1 ? "s" : ""}
                </span>
              </div>

              {result.total_detections === 0 ? (
                <div className="text-center py-8">
                  <p className="text-gray-400">No waste objects detected in this image.</p>
                  <p className="text-gray-600 text-sm mt-2">
                    Try a different image or adjust the angle/lighting.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {result.detections.map((det, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-4 p-4 rounded-xl bg-gray-800/40 border border-gray-700/40"
                    >
                      <div className="w-8 h-8 rounded-lg bg-green-500/10 border border-green-500/20 flex items-center justify-center text-green-400 text-xs font-bold flex-shrink-0">
                        {i + 1}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-semibold capitalize px-2 py-0.5 rounded-md inline-block border ${getClassColor(det.class)}`}>
                          {det.class}
                        </p>
                        <div className="flex items-center gap-2 mt-2">
                          <div className="flex-1 h-1.5 bg-gray-700 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-green-500 to-emerald-500 rounded-full"
                              style={{ width: `${det.confidence * 100}%` }}
                            />
                          </div>
                          <span className={`text-xs font-medium flex-shrink-0 ${getConfidenceColor(det.confidence)}`}>
                            {formatConfidence(det.confidence)}
                          </span>
                        </div>
                      </div>
                      <div className="text-xs text-gray-600 flex-shrink-0 text-right leading-tight">
                        {/* <div>[{Math.round(det.bbox[0])}, {Math.round(det.bbox[1])}]</div> */}
                        <div>{Math.round(det.box.x1)}, {Math.round(det.box.y1)}</div>
                        {/* <div>[{Math.round(det.bbox[2])}, {Math.round(det.bbox[3])}]</div> */}
                        <div>{Math.round(det.box.x2)}, {Math.round(det.box.y2)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Image size info */}
              <p className="text-xs text-gray-600">
                Image: {result.image_width}×{result.image_height}px ·{" "}
                {/* {result.model_classes.length} model class{result.model_classes.length !== 1 ? "es" : ""} */}
                {result.model_classes?.length ?? 0} model class{(result.model_classes?.length ?? 0) !== 1 ? "es" : ""}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
