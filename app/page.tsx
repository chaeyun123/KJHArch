import { Suspense } from "react";
import ArchiveApp from "@/components/ArchiveApp";

export default function Home() {
  return (
    <Suspense fallback={<p className="empty">불러오는 중…</p>}>
      <ArchiveApp />
    </Suspense>
  );
}
