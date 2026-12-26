import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";

// The one-time invitation link, shown to the admin right after it is created (only its hash is stored), so it can
// be shared on WhatsApp or from their own email when the platform's email is not working.
export function InviteLinkBox({ link, emailSent }: { link: string; emailSent: boolean | null }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: "Couldn't copy", description: "Select the link and copy it by hand." });
    }
  };
  return (
    <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950">
      <p className="font-medium">
        {emailSent ? "Invitation emailed. You can also share this link:" : "Share this link with them yourself:"}
      </p>
      <p className="break-all rounded bg-white/70 px-2 py-1 font-mono text-xs">{link}</p>
      <Button size="sm" variant="outline" className="w-full gap-1.5 bg-white" onClick={() => void copy()}>
        {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy link"}
      </Button>
      <p className="text-xs text-emerald-900/80">
        Works once and for 14 days. It is shown only now; send the invitation again for a new link.
      </p>
    </div>
  );
}
