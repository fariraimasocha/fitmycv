import NextAuth from "next-auth";
import { cookies } from "next/headers";
import Google from "next-auth/providers/google";
import { MongoDBAdapter } from "@auth/mongodb-adapter";
import { connectDB } from "@/utils/connect";
import User from "@/models/User";
import { authConfig } from "@/auth.config";
import getMongoClient from "@/lib/mongodb-client";
import { sendMagicLinkEmail } from "@/lib/auth-email";
import { sendEmail } from "@/lib/email";
import { nurtureMessage } from "@/lib/nurture-email";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: MongoDBAdapter(getMongoClient),
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      allowDangerousEmailAccountLinking: true,
    }),
    // A second Google link, only for Autopilot. Requesting Gmail scopes at
    // sign-in would make every user consent to Gmail just to log in, so this
    // one is started from the Connect Gmail button instead. access_type
    // offline + prompt consent is what returns a refresh token.
    Google({
      id: "google-gmail",
      name: "Google",
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      allowDangerousEmailAccountLinking: true,
      authorization: {
        params: {
          scope:
            "openid email profile https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.readonly",
          access_type: "offline",
          prompt: "consent",
          include_granted_scopes: "true",
        },
      },
    }),
    // A plain email provider. next-auth/providers/email wraps Nodemailer,
    // which pulled nodemailer into the Worker bundle just to be ignored:
    // delivery goes through Cloudflare Email.
    {
      id: "email",
      type: "email",
      name: "Email",
      from: "noreply@fitmycv.link",
      maxAge: 24 * 60 * 60,
      sendVerificationRequest: async ({ identifier, url }) => {
        await sendMagicLinkEmail({ email: identifier, url });
      },
      options: {},
    },
  ],
  callbacks: {
    async jwt({ token, user, trigger }) {
      const isStale = Date.now() - (token.refreshedAt ?? 0) > 5 * 60_000;
      if (trigger === "signIn" || trigger === "update" || !token.id || isStale) {
        try {
          await connectDB();
          const dbUser = await User.findOne({ email: token.email }).select(
            "role isPremium onboardingCompleted polarSubscriptionStatus subscriptionCurrentPeriodEnd",
          );
          if (dbUser) {
            token.id = dbUser._id.toString();
            token.role = dbUser.role;
            token.isPremium = dbUser.isPremium || false;
            token.onboardingCompleted = dbUser.onboardingCompleted !== false;
            token.subscriptionStatus =
              dbUser.polarSubscriptionStatus || null;
            token.subscriptionCurrentPeriodEnd =
              dbUser.subscriptionCurrentPeriodEnd
                ? dbUser.subscriptionCurrentPeriodEnd.toISOString()
                : null;
            token.refreshedAt = Date.now();
          } else if (token.id && trigger !== "signIn") {
            // The account was deleted. Returning null ends this session
            // instead of letting the old token keep its id and premium flag.
            return null;
          }
        } catch (error) {
          console.error("Error in jwt callback:", error);
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (token.id) {
        session.user.id = token.id;
        session.user.role = token.role;
        session.user.isPremium = token.isPremium || false;
        session.user.onboardingCompleted = token.onboardingCompleted !== false;
        session.user.subscriptionStatus =
          token.subscriptionStatus || null;
        session.user.subscriptionCurrentPeriodEnd =
          token.subscriptionCurrentPeriodEnd || null;
      }
      return session;
    },
    async signIn({ user, profile, account }) {
      if (process.env.NODE_ENV === "development") {
        console.log(profile ?? user);
      }

      const email = profile?.email ?? user?.email;
      if (!email) return false;

      try {
        await connectDB();
        const userExists = await User.findOne({ email });

        if (!userExists) {
          // The Gmail link is always started from a signed-in dashboard, and
          // Auth.js links the account to that user. Creating a User for the
          // Gmail address here would leave an orphan when it differs from the
          // account email.
          if (account?.provider === "google-gmail") return true;

          // A cookie read failure must not block sign-in.
          const referredBy = await cookies().then((c) => c.get("ref")?.value || undefined, () => undefined);
          const created = await User.create({
            referredBy,
            name: profile?.name ?? user?.name ?? email.split("@")[0],
            email,
            image: profile?.picture ?? user?.image ?? undefined,
            nurtureStep: 0,
          });
          // Welcome email right away. A failure must not block sign-in;
          // nurtureStep stays 0 and the hourly cron retries it.
          try {
            await sendEmail(nurtureMessage(created, 0));
            await User.updateOne({ _id: created._id, nurtureStep: 0 }, { $set: { nurtureStep: 1 } });
          } catch (error) {
            console.error("Welcome email failed:", error);
          }
        }
        return true;
      } catch (error) {
        console.error("Error in signIn callback:", error);
        return false;
      }
    },
  },
  session: {
    strategy: "jwt",
  },
});
