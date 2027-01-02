import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/site/page-header";

export const metadata: Metadata = { title: "Privacy notice", description: "How CBTS uses the information in your admission application." };

export default function PrivacyPage() {
  return (
    <>
      <PageHeader title="Privacy notice" />
      <div className="page-width py-12 lg:py-16">
        <div className="max-w-[70ch] space-y-5 text-lg leading-relaxed">
          <p>CBTS uses information you provide to administer your admission application, communicate with you and assess your eligibility. Application records and uploaded documents are restricted to you and authorized seminary staff.</p>
          <p>The portal does not store passwords in application records. You may contact the Registrar to request an export or deletion review. Requests are handled by staff in accordance with institutional recordkeeping obligations.</p>
          <p>If you have questions about how your information is used, <Link href="/contact" className="text-link">contact the seminary</Link> before you submit.</p>
        </div>
      </div>
    </>
  );
}
