"use client";
import { Switch as RadixSwitch } from "radix-ui";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const control = "w-full min-h-12 rounded-xl border bg-surface px-3.5 py-2.5 text-base text-ink placeholder:text-muted aria-invalid:border-danger";

type FieldProps = { label: string; hint?: ReactNode; error?: string; className?: string };
type Wired = { id: string; "aria-describedby"?: string; "aria-invalid"?: true };
export function Field({ label, hint, error, className, children }: FieldProps & { children: (p: Wired) => ReactNode }) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <label htmlFor={id} className="font-medium">{label}</label>
      {children({ id, ...(note ? { "aria-describedby": id + "n" } : {}), ...(error ? { "aria-invalid": true as const } : {}) })}
      {note && <p id={id + "n"} role={error ? "alert" : undefined} className={cn("text-sm", error ? "text-danger" : "text-muted")}>{note}</p>}
    </div>
  );
}
export const Input = ({ label, hint, error, wrap, className, ...props }: ComponentProps<"input"> & Omit<FieldProps, "className"> & { wrap?: string }) => (
  <Field {...{ label, hint, error }} className={wrap}>{(p) => <input {...p} className={cn(control, className)} {...props} />}</Field>
);
export const Textarea = ({ label, hint, error, wrap, className, ...props }: ComponentProps<"textarea"> & Omit<FieldProps, "className"> & { wrap?: string }) => (
  <Field {...{ label, hint, error }} className={wrap}>{(p) => <textarea {...p} rows={3} className={cn(control, className)} {...props} />}</Field>
);
export const Select = ({ label, hint, error, wrap, className, ...props }: ComponentProps<"select"> & Omit<FieldProps, "className"> & { wrap?: string }) => (
  <Field {...{ label, hint, error }} className={wrap}>{(p) => <select {...p} className={cn(control, className)} {...props} />}</Field>
);
export const Checkbox = ({ label, className, ...props }: ComponentProps<"input"> & { label: string }) => (
  <label className={cn("flex min-h-11 cursor-pointer items-start gap-3 py-2", className)}>
    <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-green" {...props} />
    <span>{label}</span>
  </label>
);
export function SwitchRow({ label, text, checked, onChange, disabled }: { label: string; text?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-6 py-3">
      <div>
        <label htmlFor={id} className="font-medium">{label}</label>
        {text && <p id={id + "t"} className="text-sm text-muted">{text}</p>}
      </div>
      <RadixSwitch.Root id={id} aria-describedby={text ? id + "t" : undefined} checked={checked} onCheckedChange={onChange} disabled={disabled}
        className="relative mt-0.5 h-7 w-12 shrink-0 rounded-full bg-muted/50 transition-colors before:absolute before:-inset-2 data-[state=checked]:bg-green disabled:opacity-50">
        <RadixSwitch.Thumb className="block size-5 translate-x-1 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-6 dark:data-[state=checked]:bg-on-green" />
      </RadixSwitch.Root>
    </div>
  );
}
