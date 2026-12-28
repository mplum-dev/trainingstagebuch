"use client";
import { useEffect, useState } from "react";
import { useData } from "@/lib/data";
import type { Property } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Villa } from "./villa";

export function useFileUrl(path: string | null) {
  const { store } = useData();
  const [state, setState] = useState<{ path: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!path) return;
    let url = "", alive = true;
    store.fileUrl(path).then((u) => { url = u; if (alive) setState({ path, url: u }); else if (u.startsWith("blob:")) URL.revokeObjectURL(u); }, () => alive && setState({ path, url: null }));
    return () => { alive = false; if (url.startsWith("blob:")) URL.revokeObjectURL(url); };
  }, [path, store]);
  return state && state.path === path ? { url: state.url, failed: state.url === null } : { url: null, failed: false };
}

export function PropertyImage({ property, className }: { property: Property; className?: string }) {
  const { url } = useFileUrl(property.image_path);
  return (
    <div className={cn("overflow-hidden bg-sand", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- Signierte Kurzzeit-Adressen lassen sich nicht über next/image laden. */}
      {property.image_path ? url && <img src={url} alt={property.name} className="size-full object-cover" /> : <Villa />}
    </div>
  );
}
