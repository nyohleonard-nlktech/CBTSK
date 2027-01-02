import { ApplicationProvider } from "@/features/applicant/application-context";
import { PortalShell } from "@/features/applicant/portal-shell";
import { RequireSession } from "@/features/session/session";

export default function ApplicantPortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireSession>
      <ApplicationProvider>
        <PortalShell>{children}</PortalShell>
      </ApplicationProvider>
    </RequireSession>
  );
}
