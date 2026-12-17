import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { Camera, Paperclip, X } from "lucide-react";
import "./attachments.css";

const accepted = "image/png,image/jpeg,image/webp";
const jpegPrefix = "data:image/jpeg;base64,";
const maxCharacters = 1_500_000;

class ImageError extends Error {}

async function validate(file: Blob) {
  if (file.size > 10 * 1024 * 1024) throw new ImageError("Choose an image up to 10 MiB.");
  const header = String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  const valid =
    (file.type === "image/png" && header.startsWith("\x89PNG\r\n\x1a\n")) ||
    (file.type === "image/jpeg" && header.startsWith("\xff\xd8\xff")) ||
    (file.type === "image/webp" && header.startsWith("RIFF") && header.endsWith("WEBP"));
  if (!valid) throw new ImageError("Choose a PNG, JPEG or WebP image.");
}

async function draw(file: Blob, signal: AbortSignal) {
  await validate(file);
  signal.throwIfAborted();
  const source = new Image();
  const url = URL.createObjectURL(file);
  try {
    // Check intrinsic size before asking the browser to decode all the pixels.
    const loaded = Promise.withResolvers<void>();
    source.onload = () => loaded.resolve();
    source.onerror = () =>
      loaded.reject(new ImageError("Cannot read this image. Choose another one."));
    source.src = url;
    await loaded.promise;
    signal.throwIfAborted();
    const { naturalWidth: width, naturalHeight: height } = source;
    if (width * height > 64_000_000) throw new ImageError("Choose an image up to 64 megapixels.");
    await source.decode();
    signal.throwIfAborted();
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1600 / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new ImageError("Cannot prepare the image. Try a different browser.");
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function jpeg(file: Blob, signal: AbortSignal) {
  const canvas = await draw(file, signal);
  for (const quality of [0.88, 0.65, 0.45, 0.25]) {
    const encoded = Promise.withResolvers<Blob | null>();
    canvas.toBlob(encoded.resolve, "image/jpeg", quality);
    const blob = await encoded.promise;
    signal.throwIfAborted();
    if (blob?.type !== "image/jpeg") break;
    if (jpegPrefix.length + 4 * Math.ceil(blob.size / 3) > maxCharacters) continue;
    const data = Promise.withResolvers<string>();
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") data.resolve(reader.result);
      else data.reject(new ImageError("Cannot read this image."));
    };
    reader.onerror = () => data.reject(reader.error);
    reader.readAsDataURL(blob);
    return data.promise;
  }
  throw new ImageError("Cannot compress this image. Try a smaller one.");
}

export function Attachments({
  image,
  onChange,
  capture,
  disabled,
}: {
  image: string | null;
  onChange: (image: string | null) => void;
  capture: () => Promise<Blob>;
  disabled: boolean;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const attach = useRef<HTMLButtonElement>(null);
  const preview = useRef<HTMLDialogElement>(null);
  const job = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useLayoutEffect(() => {
    setBusy(false);
    setError("");
    return () => {
      job.current?.abort();
      job.current = null;
    };
  }, [image, disabled]);

  const prepare = useCallback(
    async (source: FileList | (() => Promise<Blob>)) => {
      if (disabled) return;
      job.current?.abort();
      const controller = new AbortController();
      job.current = controller;
      const { signal } = controller;
      setBusy(true);
      setError("");
      let result: string;
      try {
        if (typeof source !== "function" && source.length !== 1) {
          throw new ImageError("Attach one image at a time.");
        }
        const file = typeof source === "function" ? await source() : source[0]!;
        signal.throwIfAborted();
        result = await jpeg(file, signal);
      } catch (cause) {
        if (!signal.aborted) {
          setError(
            cause instanceof ImageError
              ? cause.message
              : typeof source === "function"
                ? "Cannot capture the view. Try attaching a screenshot."
                : "Cannot read this image. Choose another one.",
          );
        }
        return;
      } finally {
        if (!signal.aborted) {
          job.current = null;
          setBusy(false);
        }
      }
      if (!signal.aborted) onChange(result);
    },
    [disabled, onChange],
  );

  useLayoutEffect(() => {
    const form = picker.current?.form;
    if (!form) return;
    const events = new AbortController();
    const options = { signal: events.signal };
    function receive(event: ClipboardEvent | DragEvent) {
      const data = "clipboardData" in event ? event.clipboardData : event.dataTransfer;
      if (!data?.files.length) return;
      event.preventDefault();
      void prepare(data.files);
    }
    // The composer sends on textarea Enter as well as on form submission.
    function blockSend(event: SubmitEvent | KeyboardEvent) {
      if (!job.current) return;
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
        if (!(event.target instanceof HTMLTextAreaElement)) return;
      }
      event.preventDefault();
      event.stopPropagation();
    }
    form.addEventListener("paste", receive, options);
    form.addEventListener("drop", receive, options);
    form.addEventListener(
      "dragover",
      (event) => {
        if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
      },
      options,
    );
    form.addEventListener("keydown", blockSend, options);
    form.addEventListener("submit", blockSend, options);
    return () => events.abort();
  }, [prepare]);

  function dismiss() {
    job.current?.abort();
    job.current = null;
    setBusy(false);
    setError("");
    if (!busy && image) onChange(null);
    attach.current?.focus();
  }

  const action = busy ? "Cancel image processing" : image ? "Remove image" : "Dismiss image error";
  return (
    <>
      <div className="attachments" aria-busy={busy}>
        <input
          type="file"
          ref={picker}
          hidden
          disabled={disabled}
          aria-label="Choose image"
          accept={accepted}
          onChange={(event) => {
            const { files } = event.currentTarget;
            if (files?.length) void prepare(files);
            event.currentTarget.value = "";
          }}
        />
        <button
          ref={attach}
          type="button"
          aria-label="Attach image"
          title="Attach image"
          disabled={disabled}
          onClick={() => picker.current?.click()}
        >
          <Paperclip />
        </button>
        <button
          type="button"
          aria-label="Capture view"
          title="Capture view"
          disabled={disabled}
          onClick={() => void prepare(capture)}
        >
          <Camera />
        </button>
      </div>
      {(image || busy || error) && (
        <div className="attachment-tray">
          {image && (
            <button
              className="attachment-thumbnail"
              type="button"
              aria-label="Preview image"
              title="Preview image"
              aria-haspopup="dialog"
              onClick={() => preview.current?.showModal()}
            >
              <img alt="" src={image} draggable={false} />
            </button>
          )}
          <span role={error ? "alert" : "status"}>
            {error || (busy ? "Preparing image…" : "Image attached")}
          </span>
          <button
            type="button"
            title={action}
            aria-label={action}
            disabled={disabled}
            onClick={dismiss}
          >
            <X />
          </button>
        </div>
      )}
      {image && (
        <dialog
          ref={preview}
          className="attachment-preview"
          aria-label="Image preview"
          onKeyDown={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            aria-label="Close preview"
            title="Close preview"
            onClick={() => preview.current?.close()}
          >
            <X />
          </button>
          <img src={image} alt="Attached image" draggable={false} />
        </dialog>
      )}
    </>
  );
}
