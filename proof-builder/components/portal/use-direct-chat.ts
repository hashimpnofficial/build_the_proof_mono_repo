"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/api/client";

/** Opens (or finds) the chat with another builder and goes to it in Messages. */
export function useDirectChat() {
  const router = useRouter();
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function start(username: string) {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const response: { data: { id: string } } = await apiClient("/builders/" + encodeURIComponent(username) + "/conversation", { method: "POST" });
      router.push("/user/messages?conversation=" + response.data.id);
    } catch (e) {
      const status = (e as { status?: number } | null)?.status;
      setError(status === 429 ? "You have started a lot of new conversations today. Try again tomorrow."
        : e instanceof Error ? e.message : "Could not start this conversation.");
      setBusy(false);
    }
  }
  return { start, busy, error };
}
