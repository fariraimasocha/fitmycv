import { setRequestLocale } from "next-intl/server";

import MarketingPage from "@/components/content/MarketingPage";
import RemoteCompaniesDirectory from "@/components/content/RemoteCompaniesDirectory";
import { remoteCompanies } from "@/content/pages/remote-companies";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  absoluteTitle: `${remoteCompanies.seoTitle} | FitMyCV`,
  description: remoteCompanies.description,
  path: "/remote-companies",
  keywords: remoteCompanies.keywords,
});

export default function RemoteCompaniesPage() {
  setRequestLocale("en");
  return (
    <MarketingPage page={remoteCompanies}>
      <section className="px-5 pb-4 pt-2 sm:px-10 lg:px-16 xl:px-24">
        <RemoteCompaniesDirectory />
      </section>
    </MarketingPage>
  );
}
