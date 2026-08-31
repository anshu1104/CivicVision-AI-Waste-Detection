"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { supabase, PredictionImage, Detection } from "@/lib/supabase";
import { useAuth } from "@/components/providers/AuthProvider";
import { formatDate, formatConfidence, getClassColor } from "@/lib/utils";

interface DashboardStats {
  totalImages: number;
  totalDetections: number;
  classCounts: Record<string, number>;
  recentImages: (PredictionImage & { detections: Detection[] })[];
}

function StatCard({
  label,
  value,
  sub,
  icon,
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="card-glass p-6">
      <div className="flex items-start justify-between mb-4">
        <div className="w-10 h-10 rounded-xl bg-green-500/10 border border-green-500/20 flex items-center justify-center text-green-400">
          {icon}
        </div>
      </div>
      <div className="text-3xl font-bold text-white mb-1">{value}</div>
      <div className="text-sm text-gray-400">{label}</div>
      {sub && <div className="text-xs text-gray-600 mt-1">{sub}</div>}
    </div>
  );
}

function SkeletonCard() {
  return (
    <div className="card-glass p-6 animate-pulse">
      <div className="skeleton w-10 h-10 rounded-xl mb-4" />
      <div className="skeleton h-8 w-20 mb-2 rounded-lg" />
      <div className="skeleton h-4 w-32 rounded-lg" />
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchStats() {
      if (!user) return;
      setLoading(true);
      setError(null);

      try {
        // Fetch prediction images with detections
        const { data: images, error: imgErr } = await supabase
          .from("prediction_images")
          .select("*, detections(*)")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(5);

        if (imgErr) throw imgErr;

        // Fetch all detections to count
        const { data: allDetections, error: detErr } = await supabase
          .from("detections")
          .select("detected_class, prediction_id, prediction_images!inner(user_id)")
          .eq("prediction_images.user_id", user.id);

        if (detErr) throw detErr;

        const classCounts: Record<string, number> = {};
        (allDetections || []).forEach((d: any) => {
          classCounts[d.detected_class] = (classCounts[d.detected_class] || 0) + 1;
        });

        setStats({
          totalImages: images?.length || 0,
          totalDetections: allDetections?.length || 0,
          classCounts,
          recentImages: (images || []) as any,
        });
      } catch (err: any) {
        setError("Failed to load dashboard data. Please try again.");
        console.error("Dashboard error:", err);
      } finally {
        setLoading(false);
      }
    }

    fetchStats();
  }, [user]);

  const mostDetectedClass =
    stats && Object.keys(stats.classCounts).length > 0
      ? Object.entries(stats.classCounts).sort((a, b) => b[1] - a[1])[0][0]
      : null;

  if (error) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12">
        <div className="card-glass p-8 text-center">
          <div className="text-red-400 mb-4">
            <svg className="w-12 h-12 mx-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            </svg>
          </div>
          <p className="text-gray-300">{error}</p>
          <button onClick={() => window.location.reload()} className="btn-secondary mt-4 text-sm">
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-gray-400 mt-1">Your waste detection overview</p>
        </div>
        <Link href="/detect" className="btn-primary text-sm inline-flex items-center gap-2">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          New detection
        </Link>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)
        ) : (
          <>
            <StatCard
              label="Images Analyzed"
              value={stats?.totalImages ?? 0}
              icon={
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              }
            />
            <StatCard
              label="Objects Detected"
              value={stats?.totalDetections ?? 0}
              icon={
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
              }
            />
            <StatCard
              label="Unique Classes"
              value={Object.keys(stats?.classCounts || {}).length}
              icon={
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
                </svg>
              }
            />
            <StatCard
              label="Most Detected"
              value={mostDetectedClass || "—"}
              sub={
                mostDetectedClass && stats
                  ? `${stats.classCounts[mostDetectedClass]} times`
                  : undefined
              }
              icon={
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                </svg>
              }
            />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent activity */}
        <div className="lg:col-span-2">
          <div className="card-glass p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold">Recent Analyses</h2>
              <Link href="/history" className="text-sm text-green-400 hover:text-green-300 transition-colors">
                View all →
              </Link>
            </div>

            {loading ? (
              <div className="space-y-4">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="skeleton h-20 rounded-xl" />
                ))}
              </div>
            ) : !stats || stats.recentImages.length === 0 ? (
              <div className="text-center py-12">
                <div className="w-12 h-12 rounded-xl bg-gray-800 flex items-center justify-center mx-auto mb-4">
                  <svg className="w-6 h-6 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                </div>
                <p className="text-gray-500 text-sm mb-4">No analyses yet</p>
                <Link href="/detect" className="btn-primary text-sm inline-flex">
                  Run your first detection
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {stats.recentImages.map((img) => (
                  <div
                    key={img.id}
                    className="flex items-center gap-4 p-4 rounded-xl bg-gray-800/40 border border-gray-700/40 hover:border-gray-600/60 transition-colors"
                  >
                    <div className="w-14 h-14 rounded-lg overflow-hidden bg-gray-800 flex-shrink-0 relative">
                      <Image
                        src={img.image_url}
                        alt="Analyzed image"
                        fill
                        className="object-cover"
                        sizes="56px"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = "none";
                        }}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-200 truncate">
                        {img.filename || "Image"}
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5">{formatDate(img.created_at)}</p>
                      <div className="flex flex-wrap gap-1 mt-2">
                        {img.detections?.slice(0, 3).map((d) => (
                          <span
                            key={d.id}
                            className={`text-xs px-2 py-0.5 rounded-full border ${getClassColor(d.detected_class)}`}
                          >
                            {d.detected_class}
                          </span>
                        ))}
                        {(img.detections?.length || 0) > 3 && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-gray-700/50 text-gray-400 border border-gray-700/50">
                            +{img.detections!.length - 3} more
                          </span>
                        )}
                        {img.detections?.length === 0 && (
                          <span className="text-xs text-gray-600">No detections</span>
                        )}
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="text-lg font-bold text-white">{img.detections?.length || 0}</div>
                      <div className="text-xs text-gray-500">objects</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Class breakdown */}
        <div>
          <div className="card-glass p-6">
            <h2 className="text-lg font-semibold mb-5">Detection Classes</h2>

            {loading ? (
              <div className="space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="skeleton h-8 rounded-lg" />
                ))}
              </div>
            ) : !stats || Object.keys(stats.classCounts).length === 0 ? (
              <div className="text-center py-8 text-gray-600">
                <p className="text-sm">No class data yet</p>
              </div>
            ) : (
              <div className="space-y-3">
                {Object.entries(stats.classCounts)
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 8)
                  .map(([cls, count]) => {
                    const pct = Math.round((count / stats.totalDetections) * 100);
                    return (
                      <div key={cls}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm text-gray-300 capitalize">{cls}</span>
                          <span className="text-xs text-gray-500">
                            {count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-green-500 to-emerald-500 rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
