import { CheckCircle2, Clock, XCircle } from "lucide-react";
import type { GuideVerdict } from "@/lib/guide-index-filter";
import { cn } from "@/lib/utils";

const verdictTone: Record<
  GuideVerdict,
  { icon: typeof CheckCircle2; color: string; bg: string; border: string }
> = {
  Buy: {
    icon: CheckCircle2,
    color: "text-emerald-700",
    bg: "bg-emerald-50",
    border: "border-emerald-200",
  },
  Wait: {
    icon: Clock,
    color: "text-amber-600",
    bg: "bg-amber-50",
    border: "border-amber-200",
  },
  Skip: {
    icon: XCircle,
    color: "text-red-600",
    bg: "bg-red-50",
    border: "border-red-200",
  },
};

export function SeoVerdictBadge({ verdict }: { verdict: GuideVerdict }) {
  const tone = verdictTone[verdict];
  const Icon = tone.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
        tone.bg,
        tone.border,
        tone.color
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {verdict}
    </span>
  );
}
