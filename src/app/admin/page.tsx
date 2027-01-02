"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Loading } from "@/features/session/session";

export default function StaffHomePage() {
  const router = useRouter();
  useEffect(() => router.replace("/admin/applications"), [router]);
  return <Loading />;
}
