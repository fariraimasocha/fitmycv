import { auth } from "@/lib/auth";
import { requirePremium } from "@/lib/paywall";
import InboxEvent from "@/models/InboxEvent";
import User from "@/models/User";
import { connectDB } from "@/utils/connect";
import { GmailError, disconnectGmail, getGmailConnection, getGmailProfile } from "@/lib/gmail";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const paywall = requirePremium(session);
  if (paywall) return paywall;

  try {
    await connectDB();
    const connection = await getGmailConnection(session.user.id);
    let email = null;
    if (connection.connected) {
      email = await getGmailProfile(session.user.id).then((p) => p.email).catch(() => null);
    }
    return Response.json({ data: { ...connection, email } });
  } catch (error) {
    if (error instanceof GmailError) {
      return Response.json({ error: error.message, code: error.code }, { status: error.status });
    }
    console.error("Gmail GET error:", error);
    return Response.json({ error: "Couldn't check your Gmail connection." }, { status: 500 });
  }
}

export async function DELETE() {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const paywall = requirePremium(session);
  if (paywall) return paywall;

  try {
    await connectDB();
    await disconnectGmail(session.user.id);
    // The inbox records came from Gmail, so disconnecting drops them too.
    await InboxEvent.deleteMany({ userId: session.user.id });
    // Without a sender, email mode would fail every run. Prepare mode keeps
    // working, so only the mode resets.
    await User.updateOne(
      { _id: session.user.id },
      { $set: { "autopilot.mode": "prepare" } }
    );
    return Response.json({ data: { connected: false, canRead: false, canSend: false, email: null } });
  } catch (error) {
    console.error("Gmail DELETE error:", error);
    return Response.json({ error: "Couldn't disconnect Gmail. Try again." }, { status: 500 });
  }
}
