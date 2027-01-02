"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Loading } from "@/features/session/session";

/** /apply is the address we advertise. The dashboard sends signed-out visitors on to the sign-in page. */
export default function ApplyPage() {
  const router = useRouter();
  useEffect(() => router.replace("/apply/dashboard"), [router]);
  return <Loading label="Opening your application…" />;
}
