import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/utils/connect";
import ReferenceCV from "@/models/ReferenceCV";
import TailoredCV from "@/models/TailoredCV";
import { atsReport } from "@/lib/ats/score";
import { readField, sameFieldOn, setField } from "@/lib/cv-field";

// Saves one missing detail, such as an end date, to a tailored CV and to the
// same place on My CV, so the next tailored CV does not miss it again.
// Free users may do this too: it adds to a role without showing the rest of it.
// Body: { path: "work.0.endDate", value: "Present" }.
export async function POST(request, { params }) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return Response.json({ error: "Not found" }, { status: 404 });

  try {
    const body = await request.json().catch(() => null);
    const userId = session.user.id;

    await connectDB();
    const cv = await TailoredCV.findOne({ _id: id, userId }).lean();
    if (!cv) return Response.json({ error: "Not found" }, { status: 404 });

    const change = readField(cv, body);
    if (change.error) return Response.json({ error: change.error }, { status: 400 });

    const pathOf = ({ section, index, field }) => (section === "basics" ? `basics.${field}` : `${section}.${index}.${field}`);
    await TailoredCV.updateOne({ _id: id, userId }, { $set: { [pathOf(change)]: change.value } });

    const reference = await ReferenceCV.findOne({ userId }).lean();
    const same = reference && sameFieldOn(reference, cv, change);
    if (same) await ReferenceCV.updateOne({ userId }, { $set: { [pathOf(same)]: change.value } });

    return Response.json({
      data: {
        value: change.value,
        savedToMyCv: Boolean(same),
        // Scored on the full CV, which a free user's page does not hold.
        atsScore: atsReport(setField(cv, change), cv.jobData),
      },
    });
  } catch (error) {
    console.error("CV field save error:", error);
    return Response.json({ error: "Couldn't save this detail. Try again." }, { status: 500 });
  }
}
