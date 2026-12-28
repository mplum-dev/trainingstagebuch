import { cn } from "@/lib/utils";

const tones = { neutral: "bg-sand text-ink", good: "bg-tint text-green", warn: "bg-warn-tint text-warn", danger: "bg-danger-tint text-danger" };
export const Badge = ({ tone = "neutral", className, children }: { tone?: keyof typeof tones; className?: string; children: React.ReactNode }) => (
  <span className={cn("num inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-medium", tones[tone], className)}>{children}</span>
);
