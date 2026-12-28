import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

/** Datei im Browser speichern */
export function download(name: string, content: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export const fileSize = (n: number, locale: string) => {
  const [v, u] = n >= 1024 ** 3 ? [n / 1024 ** 3, "GB"] : [n / 1024 ** 2, "MB"];
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(v)} ${u}`;
};
