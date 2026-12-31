"use client";
import { useState } from "react";
import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { deleteProof } from "@/lib/data";

/** Asks before deleting a proof for good. Stays open and says why if the delete fails. */
export function DeleteProofDialog({ proof, isOpen, onOpenChange, onDeleted }: { proof: { id: string; title: string }; isOpen: boolean; onOpenChange: (isOpen: boolean) => void; onDeleted: () => void }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  function change(next: boolean) {
    if (busy) return;
    setError(""); onOpenChange(next);
  }
  async function remove() {
    setBusy(true); setError("");
    try { await deleteProof(proof.id); }
    catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); setBusy(false); return; }
    // Still busy: the list reloads or the page changes, and this popup goes with it.
    onDeleted();
  }
  return (
    <AlertDialog isOpen={isOpen} onOpenChange={change} title={error ? "This proof was not deleted" : `Delete “${proof.title || "Untitled proof"}”?`}
      description={error ? `${error} You can try again.` : "It is removed from your profile and search, together with its files. This cannot be undone. Companies you already sent it to keep their copy."}
      cancelLabel="Keep proof" actionLabel={error ? "Try again" : "Delete proof"} actionVariant="destructive" isActionLoading={busy} onAction={() => void remove()} />
  );
}
