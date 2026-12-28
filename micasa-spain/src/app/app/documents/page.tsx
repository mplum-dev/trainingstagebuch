"use client";
import { FileText } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/toast";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { UploadButton } from "@/components/upload-button";
import { useData } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { date } from "@/lib/logic";

export default function Documents() {
  const { t, locale } = useI18n();
  const { snap, addDocument } = useData();
  const { attempt } = useToast();
  const router = useRouter();
  const upload = (f: File) => attempt(async () => {
    const doc = await addDocument(f, snap.properties.length === 1 ? snap.properties[0].id : null);
    router.push(`/app/documents/view?id=${doc.id}`);
  });
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-5 text-3xl">{t("nav.documents")}</h1>
      <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2"><UploadButton onFile={upload} label={t("d.upload")} /><p className="text-sm text-muted">{t("d.hint")}</p></div>
      <Card>
        {snap.documents.length ? (
          <ul className="-my-2 divide-y">{snap.documents.map((d) => (
            <li key={d.id}><Link href={`/app/documents/view?id=${d.id}`} className="flex min-h-16 items-center gap-4 py-3">
              <FileText className="size-6 shrink-0 text-green" aria-hidden />
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{d.title}</span><span className="text-sm text-muted">{date(d.created_at, locale)} · {t(`cat.${d.category}`)}</span></span>
              {d.analysis && <Badge tone="good">{t("d.analyzed")}</Badge>}
            </Link></li>
          ))}</ul>
        ) : <p className="text-muted">{t("d.none")}</p>}
      </Card>
    </div>
  );
}
