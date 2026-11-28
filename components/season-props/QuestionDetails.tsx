"use client";

import { useRef, useState } from "react";
import { ImageIcon, XIcon } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { orpc } from "@/lib/orpc/client";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { resizeImageToDataUrl } from "@/components/avatar/resizeImage";

/** A season question as players see it: its picture, the question, and what exactly is being bet on. */
export function QuestionHeading({
  prompt,
  description,
  imageUrl,
  size = "md",
}: {
  prompt: string;
  description?: string;
  imageUrl?: string | null;
  size?: "md" | "sm";
}) {
  return (
    <div className="flex gap-3">
      {imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- served by our own route, already shrunk on upload
        <img src={imageUrl} alt="" className={`${size === "sm" ? "size-10" : "size-14"} shrink-0 rounded-md border border-border object-cover`} />
      )}
      <div className="min-w-0 space-y-0.5">
        <p className="text-sm font-semibold">{prompt}</p>
        {description && <p className="text-xs text-muted-foreground whitespace-pre-line">{description}</p>}
      </div>
    </div>
  );
}

/** Edit a question's description and picture. `leagueId` for a league's own question; leave it out for the admins' library. */
export function QuestionDetailsEditor({
  questionId,
  leagueId,
  description,
  imageUrl,
  onChange,
}: {
  questionId: string;
  leagueId?: string;
  description: string;
  imageUrl: string | null;
  onChange: (patch: { description?: string; imageUrl?: string | null }) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const upload = useMutation(
    orpc.seasonProps.uploadQuestionImage.mutationOptions({
      onSuccess: (r) => {
        setError(null);
        onChange({ imageUrl: r.url });
      },
      onError: (e) => setError(e instanceof Error && e.message ? e.message : "Couldn't upload that picture."),
    }),
  );

  async function pick(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    setBusy(true);
    try {
      const dataUrl = await resizeImageToDataUrl(file, 400, 0.8);
      upload.mutate({ questionId, leagueId, dataUrl });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read that image.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      <textarea
        value={description}
        maxLength={500}
        rows={2}
        placeholder="Describe exactly what's being bet on (optional), e.g. “Counts any driver who has no race seat on the final grid.”"
        onChange={(e) => onChange({ description: e.target.value })}
        className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
      />
      <div className="flex flex-wrap items-center gap-2">
        {imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- served by our own route
          <img src={imageUrl} alt="" className="size-12 rounded-md border border-border object-cover" />
        )}
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
        <Button type="button" variant="outline" size="sm" disabled={busy || upload.isPending} onClick={() => fileRef.current?.click()}>
          {busy || upload.isPending ? <Spinner className="w-3 h-3 mr-1" /> : <ImageIcon className="size-3.5 mr-1" />}
          {imageUrl ? "Change picture" : "Add a picture"}
        </Button>
        {imageUrl && (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ imageUrl: null })}>
            <XIcon className="size-3.5 mr-1" />
            Remove
          </Button>
        )}
        {error && <span className="text-xs text-destructive">{error}</span>}
      </div>
    </div>
  );
}
