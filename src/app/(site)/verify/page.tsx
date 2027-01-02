import type { Metadata } from "next";
import { PageHeader } from "@/components/site/page-header";
import { VerifyForm } from "@/features/site/verify-form";

export const metadata: Metadata = { title: "Check a document", description: "Check that a CBTS admission letter or transcript is real." };

export default function VerifyPage() {
  return (
    <>
      <PageHeader title="Check a document" intro="Every admission letter and transcript has a code at the bottom. Enter it to see whether the document is real." />
      <div className="page-width py-12 lg:py-16"><VerifyForm /></div>
    </>
  );
}
