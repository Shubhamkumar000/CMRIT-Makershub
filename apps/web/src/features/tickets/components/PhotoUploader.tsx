import { MAX_TICKET_PHOTOS } from "@makershub/shared";
import { ImagePlus, Loader2, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "@/hooks/use-toast";
import { uploadsAPI } from "@/features/uploads/api";
import { errorMessage } from "@/lib/format";

const MAX_BYTES = 5 * 1024 * 1024;

// Up to MAX_TICKET_PHOTOS photos, uploaded as soon as they are picked.
export function PhotoUploader({ photos, onChange }: { photos: string[]; onChange: (photos: string[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const add = async (files: FileList | null) => {
    if (!files) return;
    const room = MAX_TICKET_PHOTOS - photos.length;
    const picked = [...files].slice(0, room);
    for (const file of picked) {
      if (!file.type.startsWith("image/"))
        return toast({ title: "Only images can be attached", variant: "destructive" });
      if (file.size > MAX_BYTES) return toast({ title: `${file.name} is larger than 5 MB`, variant: "destructive" });
    }
    setUploading(true);
    try {
      const uploaded = await Promise.all(picked.map((file) => uploadsAPI.uploadImage(file)));
      onChange([...photos, ...uploaded.map((u) => u.url)]);
    } catch (error) {
      toast({ title: "Could not upload the photo", description: errorMessage(error), variant: "destructive" });
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="flex flex-wrap gap-3">
      {photos.map((url) => (
        <div key={url} className="relative h-20 w-20 overflow-hidden rounded-lg border border-border">
          <img src={url} alt="Attached" className="h-full w-full object-cover" />
          <button
            type="button"
            onClick={() => onChange(photos.filter((p) => p !== url))}
            className="absolute right-1 top-1 rounded-full bg-black/60 p-0.5 text-white"
            aria-label="Remove photo"
          >
            <X size={12} />
          </button>
        </div>
      ))}
      {photos.length < MAX_TICKET_PHOTOS && (
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={uploading}
          className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border text-xs text-muted-foreground hover:border-primary/50 hover:text-foreground"
        >
          {uploading ? <Loader2 size={18} className="animate-spin" /> : <ImagePlus size={18} />}
          {uploading ? "Uploading" : "Add photo"}
        </button>
      )}
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => add(e.target.files)} />
    </div>
  );
}
