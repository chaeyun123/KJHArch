import { Suspense } from "react";
import ArchiveApp from "@/components/ArchiveApp";
import { Loading } from "@/components/BaseballIcons";

export default function Home() {
  return (
    <Suspense fallback={<Loading />}>
      <ArchiveApp />
    </Suspense>
  );
}
