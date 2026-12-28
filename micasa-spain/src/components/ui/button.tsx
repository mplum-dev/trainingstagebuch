import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-full font-medium text-center transition-[background-color,opacity,scale] active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100 [&_svg]:size-[1.1em] [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-green text-on-green hover:opacity-90",
        secondary: "bg-sand text-ink hover:bg-line",
        outline: "border bg-surface hover:bg-sand",
        ghost: "hover:bg-sand",
        danger: "bg-danger-tint text-danger hover:opacity-85",
        link: "min-h-11 rounded-md px-0 text-green underline underline-offset-4 decoration-1 hover:decoration-2",
      },
      size: { default: "min-h-11 px-5 py-2.5", lg: "min-h-13 px-7 py-3 text-lg", icon: "size-11" },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export function Button({ className, variant, size, asChild, type = "button", ...props }: ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp {...(asChild ? {} : { type })} className={cn(buttonVariants({ variant, size }), variant === "link" && "px-0", className)} {...props} />;
}
