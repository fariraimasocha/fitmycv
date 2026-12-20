// The "Autopilot applied for you" email. It reuses the nurture shell so every
// product email shares one look. Relative imports so the check script can
// render it without the Next runtime.
import { buildNurtureEmail } from "./nurture-email.js";
import { SITE_URL, SUPPORT_EMAIL } from "./site.js";
import { sign } from "./sign.js";

/** The rendered email for one application. */
export function autopilotAppliedEmail({
  userName,
  jobTitle,
  company,
  contactEmail,
  applicationId,
  unsubscribeUrl,
}) {
  const role = jobTitle || "a role";
  const employer = company ? ` at ${company}` : "";
  return buildNurtureEmail(
    {
      subject: `Autopilot applied to ${role}${employer}`,
      preheader: "Your tailored CV and cover letter were sent for you.",
      heading: "One application sent.",
      paragraphs: [
        `Autopilot applied to ${role}${employer} for you.`,
        contactEmail
          ? `It emailed your tailored CV and cover letter to ${contactEmail}.`
          : "It sent your tailored CV and cover letter.",
        "The application is marked Applied, with a follow-up in 7 days. Replies from the employer move it forward on their own.",
      ],
      cta: ["Open the application", `/dashboard/applications/${applicationId}`],
    },
    { userName, unsubscribeUrl }
  );
}

/** Everything sendEmail needs for the notification. */
export function autopilotAppliedMessage(user, { jobTitle, company, contactEmail, applicationId }) {
  const id = String(user._id);
  const unsubscribeUrl = `${SITE_URL}/api/unsubscribe?u=${id}&s=${sign(id)}`;
  return {
    to: user.email,
    ...autopilotAppliedEmail({
      userName: user.name,
      jobTitle,
      company,
      contactEmail,
      applicationId,
      unsubscribeUrl,
    }),
    fromName: "Farirai from FitMyCV",
    replyTo: SUPPORT_EMAIL,
    headers: {
      "List-Unsubscribe": `<${unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}
