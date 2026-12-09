import { setRequestLocale } from "next-intl/server";

import MarketingPage from "@/components/content/MarketingPage";
import RemoteBoardsDirectory from "@/components/content/RemoteBoardsDirectory";
import { remoteJobBoards } from "@/content/pages/remote-job-boards";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  absoluteTitle: `${remoteJobBoards.seoTitle} | FitMyCV`,
  description: remoteJobBoards.description,
  path: "/remote-job-boards",
  keywords: remoteJobBoards.keywords,
});

export default function RemoteJobBoardsPage() {
  setRequestLocale("en");
  return (
    <MarketingPage page={remoteJobBoards}>
      <section className="px-5 pb-4 pt-2 sm:px-10 lg:px-16 xl:px-24">
        <RemoteBoardsDirectory />
      </section>
    </MarketingPage>
  );
}
