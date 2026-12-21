"use client";
import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";

type FollowState = { followed: boolean; followers: number };

/**
 * Follows or unfollows a builder. The button changes at once and goes back if the server refuses.
 * Pass null as the username when there is no one to follow (your own work, or no profile).
 */
export function useFollow(username: string | null | undefined, initial: Partial<FollowState> | undefined) {
  const [state, setState] = useState<FollowState>({ followed: Boolean(initial?.followed), followers: initial?.followers ?? 0 });
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  // A different builder, or fresh numbers from the server, replace what we had.
  useEffect(() => { setState({ followed: Boolean(initial?.followed), followers: initial?.followers ?? 0 }); }, [username, initial?.followed, initial?.followers]);

  async function toggle() {
    if (!username || busy) return;
    const before = state, next = !state.followed;
    setState({ followed: next, followers: Math.max(0, state.followers + (next ? 1 : -1)) });
    setBusy(true); setError("");
    try {
      const response: { data: FollowState } = await apiClient("/builders/" + encodeURIComponent(username) + "/follow", { method: next ? "PUT" : "DELETE" });
      setState(response.data);
    } catch (e) {
      setState(before);
      setError(e instanceof Error ? e.message : "Could not update follow.");
    } finally { setBusy(false); }
  }
  return { ...state, busy, error, toggle };
}
