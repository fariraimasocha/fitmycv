import { redirect } from "next/navigation";

// Saved jobs is now a tab in Find jobs. Old links and bookmarks still work.
export default function SavedJobsPage() {
  redirect("/dashboard/jobs?tab=saved");
}
