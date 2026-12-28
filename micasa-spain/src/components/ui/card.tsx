import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const Card = ({ className, ...props }: ComponentProps<"section">) => (
  <section className={cn("rounded-card border bg-surface p-5 sm:p-6", className)} {...props} />
);
export const CardTitle = ({ className, ...props }: ComponentProps<"h2">) => <h2 className={cn("text-xl", className)} {...props} />;
