import { Footer } from "@/components/site/footer";
import { Header } from "@/components/site/header";
import { PageHeader } from "@/components/site/page-header";
import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <>
      <Header />
      <main id="main" className="flex-1">
        <PageHeader title="This page does not exist" intro="The address may be mistyped, or the page may have moved.">
          <ButtonLink href="/" tone="gold">Go to the home page</ButtonLink>
        </PageHeader>
      </main>
      <Footer />
    </>
  );
}
