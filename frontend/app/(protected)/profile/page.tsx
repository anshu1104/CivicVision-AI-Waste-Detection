"use client";

import { useAuth } from "@/components/providers/AuthProvider";
import { toast } from "@/components/ui/Toaster";
import { useRouter } from "next/navigation";

export default function ProfilePage() {
  const { user, signOut } = useAuth();
  const router = useRouter();

  async function handleSignOut() {
    await signOut();
    toast("Signed out successfully.", "success");
    router.push("/");
  }

  if (!user) return null;

  const joinedDate = new Date(user.created_at).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="mb-8">
        <h1 className="text-2xl font-bold">Profile</h1>
        <p className="text-gray-400 mt-1">Manage your account settings</p>
      </div>

      {/* Avatar & basic info */}
      <div className="card-glass p-6 mb-6">
        <div className="flex items-center gap-5">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-green-400 to-emerald-600 flex items-center justify-center text-2xl font-bold text-white shadow-lg shadow-green-500/20 flex-shrink-0">
            {user.email?.[0]?.toUpperCase() || "?"}
          </div>
          <div>
            <p className="font-semibold text-gray-100">{user.email}</p>
            <p className="text-sm text-gray-500 mt-0.5">Joined {joinedDate}</p>
            <div className="flex items-center gap-1.5 mt-2">
              <span className="w-2 h-2 rounded-full bg-green-400" />
              <span className="text-xs text-green-400 font-medium">Active account</span>
            </div>
          </div>
        </div>
      </div>

      {/* Account details */}
      <div className="card-glass p-6 mb-6 space-y-5">
        <h2 className="text-lg font-semibold">Account Information</h2>

        <div className="space-y-4">
          <div>
            <label className="block text-xs text-gray-500 uppercase tracking-wider mb-1">Email</label>
            <div className="input-field cursor-not-allowed opacity-70 bg-gray-900/40">
              {user.email}
            </div>
          </div>

          <div>
            <label className="block text-xs text-gray-500 uppercase tracking-wider mb-1">User ID</label>
            <div className="input-field cursor-not-allowed opacity-70 bg-gray-900/40 font-mono text-xs">
              {user.id}
            </div>
          </div>

          <div>
            <label className="block text-xs text-gray-500 uppercase tracking-wider mb-1">Authentication Provider</label>
            <div className="input-field cursor-not-allowed opacity-70 bg-gray-900/40 capitalize">
              {user.app_metadata?.provider || "email"}
            </div>
          </div>
        </div>
      </div>

      {/* Security */}
      <div className="card-glass p-6 mb-6">
        <h2 className="text-lg font-semibold mb-4">Security</h2>
        <div className="flex items-center justify-between p-4 rounded-xl bg-gray-800/40 border border-gray-700/40">
          <div>
            <p className="text-sm font-medium text-gray-200">Password</p>
            <p className="text-xs text-gray-500 mt-0.5">Managed through Supabase Auth</p>
          </div>
          <span className="text-xs text-gray-600">••••••••</span>
        </div>
      </div>

      {/* Danger zone */}
      <div className="card-glass p-6 border-red-500/20">
        <h2 className="text-lg font-semibold mb-4 text-red-400">Danger Zone</h2>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-red-500/5 border border-red-500/20">
          <div>
            <p className="text-sm font-medium text-gray-200">Sign out of CivicVision</p>
            <p className="text-xs text-gray-500 mt-0.5">You will be redirected to the homepage</p>
          </div>
          <button
            onClick={handleSignOut}
            className="px-5 py-2 text-sm font-medium rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 transition-colors flex-shrink-0"
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
