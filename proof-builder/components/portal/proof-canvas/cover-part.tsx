/* eslint-disable @next/next/no-img-element -- The cover is a signed URL or a local preview. */
"use client";
import { useRef } from "react";
import { ImagePlus } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { MediaImage } from "@/components/media-gallery";
import { ACCEPTED_IMAGES } from "@/lib/crop-image";
import { placedImages } from "@/lib/proof-canvas";
import type { ProofDraft } from "./use-proof-draft";

/** The picture people see on cards: one uploaded just for that, or an image already in the proof. */
export function CoverPart({ draft }: { draft: ProofDraft }) {
  const input = useRef<HTMLInputElement>(null), { cover } = draft, isBusy = Boolean(cover && !cover.objectId);
  const images = placedImages(draft.blocks), chosen = cover ? null : images.some(image => image.objectId === draft.coverId) ? draft.coverId : images[0]?.objectId;
  const pick = () => input.current?.click();
  const take = (file: File | undefined) => { if (file && !isBusy) void draft.uploadCover(file); };
  return (
    <VStack gap={3} onDragOver={(e: React.DragEvent) => e.preventDefault()} onDrop={(e: React.DragEvent) => { e.preventDefault(); take(e.dataTransfer.files[0]); }}>
      {cover ? (
        <>
          <img src={cover.src ?? undefined} alt="Your cover" className={"pc-cover-shown" + (isBusy ? " opacity-60" : "")} />
          <HStack gap={2} wrap="wrap">
            <Button size="lg" label="Replace cover" isDisabled={isBusy} onClick={pick}>{isBusy ? "Uploading…" : "Replace"}</Button>
            <Button size="lg" variant="ghost" label="Remove cover" isDisabled={isBusy} onClick={draft.removeCover}>Remove</Button>
          </HStack>
        </>
      ) : (
        <button type="button" className="pc-cover-drop" onClick={pick}>
          <ImagePlus size={24} aria-hidden="true" /><span>Upload cover</span>
        </button>
      )}
      <Text as="p" size="sm" color="secondary">Shown on cards, not inside your proof. PNG, JPEG or WebP, cropped to 1200 × 800.</Text>
      {draft.coverError && <Text as="p" size="sm" className="text-error"><span role="alert">{draft.coverError}</span></Text>}
      {images.length > 0 && (
        <VStack gap={2}>
          <Text as="p" size="sm" weight="medium">Or use an image from your proof</Text>
          <Grid columns={3} gap={2} role="group" aria-label="Cover">
            {images.map((image, index) => (
              <button key={image.objectId} type="button" aria-label={`Use image ${index + 1} as the cover`} aria-pressed={chosen === image.objectId} disabled={isBusy} className="pc-cover" onClick={() => { draft.removeCover(); draft.setCoverId(image.objectId!); }}>
                <MediaImage file={{ objectId: image.objectId, url: image.src ?? null, mimeType: image.mimeType, label: "" }} thumbnail />
              </button>
            ))}
          </Grid>
        </VStack>
      )}
      <input ref={input} type="file" hidden aria-label="Cover image" accept={ACCEPTED_IMAGES.join(",")} onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; take(file); }} />
    </VStack>
  );
}
