"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { supabase, PredictionImage, Detection } from "@/lib/supabase";
import { useAuth } from "@/components/providers/AuthProvider";
import { formatDate, formatConfidence, getClassColor, getConfidenceColor } from "@/lib/utils";

type HistoryItem = PredictionImage & { detections: Detection[] };

function SkeletonRow() {
  return (
    <div className="card-glass p-5 animate-pulse">
      <div className="flex gap-4">
        <div className="skeleton w-20 h-20 rounded-xl flex-shrink-0" />
        <div className="flex-1 space-y-3">
          <div className="skeleton h-4 w-32 rounded-lg" />
          <div className="skeleton h-3 w-24 rounded-lg" />
          <div className="flex gap-2">
            <div className="skeleton h-6 w-16 rounded-full" />
            <div className="skeleton h-6 w-16 rounded-full" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function HistoryPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    async function fetchHistory() {
      if (!user) return;
      setLoading(true);
      setError(null);

      try {
        const { data, error: err } = await supabase
          .from("prediction_images")
          .select("*, detections(*)")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(50);

        if (err) throw err;
        setItems((data || []) as HistoryItem[]);
      } catch (e: any) {
        setError("Failed to load history. Please try again.");
      } finally {
        setLoading(false);
      }
    }

    fetchHistory();
  }, [user]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold">Detection History</h1>
          <p className="text-gray-400 mt-1">All your previous waste analyses</p>
        </div>
        <Link href="/detect" className="btn-primary text-sm inline-flex items-center gap-2">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          New detection
        </Link>
      </div>

      {error && (
        <div className="card-glass p-6 text-center text-red-400 mb-6">
          {error}
          <button onClick={() => window.location.reload()} className="btn-secondary mt-4 text-sm block mx-auto">
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} />)}
        </div>
      ) : items.length === 0 ? (
        <div className="card-glass p-16 text-center">
          <div className="w-16 h-16 rounded-2xl bg-gray-800 flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          </div>
          <p className="text-gray-400 font-medium mb-2">No analyses yet</p>
          <p className="text-gray-600 text-sm mb-6">Upload your first image to start building history</p>
          <Link href="/detect" className="btn-primary inline-flex text-sm">
            Run first detection →
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const isExpanded = expanded === item.id;
            const avgConfidence =
              item.detections.length > 0
                ? item.detections.reduce((a, d) => a + d.confidence, 0) / item.detections.length
                : 0;
            const uniqueClasses = [...new Set(item.detections.map((d) => d.detected_class))];

            return (
              <div
                key={item.id}
                className="card-glass overflow-hidden hover:border-gray-700 transition-colors"
              >
                <div className="p-5">
                  <div className="flex items-start gap-4">
                    {/* Thumbnail */}
                    <div className="w-20 h-20 rounded-xl overflow-hidden bg-gray-800 flex-shrink-0 relative">
                      <Image
                        src={item.image_url}
                        alt={item.filename || "Detection image"}
                        fill
                        className="object-cover"
                        sizes="80px"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = "none";
                        }}
                      />
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-medium text-gray-200 truncate">
                            {item.filename || "Image"}
                          </p>
                          <p className="text-xs text-gray-500 mt-0.5">{formatDate(item.created_at)}</p>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <span className="text-lg font-bold text-white">{item.detections.length}</span>
                          <span className="text-xs text-gray-500 block">objects</span>
                        </div>
                      </div>

                      {/* Classes */}
                      <div className="flex flex-wrap gap-1 mt-3">
                        {uniqueClasses.slice(0, 4).map((cls) => (
                          <span
                            key={cls}
                            className={`text-xs px-2 py-0.5 rounded-full border ${getClassColor(cls)}`}
                          >
                            {cls}
                          </span>
                        ))}
                        {uniqueClasses.length > 4 && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-gray-700/50 text-gray-400 border border-gray-700/50">
                            +{uniqueClasses.length - 4}
                          </span>
                        )}
                        {item.detections.length === 0 && (
                          <span className="text-xs text-gray-600">No detections</span>
                        )}
                      </div>

                      {/* Avg confidence */}
                      {avgConfidence > 0 && (
                        <p className={`text-xs mt-2 ${getConfidenceColor(avgConfidence)}`}>
                          Avg. confidence: {formatConfidence(avgConfidence)}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Expand button */}
                  {item.detections.length > 0 && (
                    <button
                      onClick={() => setExpanded(isExpanded ? null : item.id)}
                      className="mt-4 text-xs text-green-400 hover:text-green-300 transition-colors flex items-center gap-1"
                    >
                      {isExpanded ? "Hide details" : "View details"}
                      <svg
                        className={`w-3 h-3 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                        fill="none" viewBox="0 0 24 24" stroke="currentColor"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                  )}
                </div>

                {/* Expanded detections */}
                {isExpanded && (
                  <div className="border-t border-gray-800 bg-gray-900/30 p-5">
                    <div className="space-y-2">
                      {item.detections.map((d, i) => (
                        <div
                          key={d.id}
                          className="flex items-center gap-3 p-3 rounded-lg bg-gray-800/40"
                        >
                          <span className="w-6 h-6 rounded-md bg-gray-700 flex items-center justify-center text-xs text-gray-400">
                            {i + 1}
                          </span>
                          <span className={`text-xs px-2 py-0.5 rounded-full border capitalize ${getClassColor(d.detected_class)}`}>
                            {d.detected_class}
                          </span>
                          <div className="flex-1 h-1.5 bg-gray-700 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-green-500 to-emerald-500 rounded-full"
                              style={{ width: `${d.confidence * 100}%` }}
                            />
                          </div>
                          <span className={`text-xs font-medium w-12 text-right ${getConfidenceColor(d.confidence)}`}>
                            {formatConfidence(d.confidence)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
