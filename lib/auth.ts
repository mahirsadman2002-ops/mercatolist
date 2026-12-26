import NextAuth from "next-auth";
import type { Adapter, AdapterUser } from "next-auth/adapters";
import Apple from "next-auth/providers/apple";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import bcrypt from "bcryptjs";
import { appleWebClientId, appleWebClientSecret } from "@/lib/apple";
import { prisma } from "@/lib/prisma";
import { rateLimitByKey } from "@/lib/ratelimit";
import { passwordFingerprint } from "@/lib/session-version";
import { MOBILE_HANDOFF_COOKIE, MOBILE_HANDOFF_FRESH_MS } from "@/lib/mobile-handoff";

// Our User model stores the profile photo as `avatarUrl`, but the standard
// PrismaAdapter writes/reads NextAuth's `image` field. Without translating,
// createUser("... image ...") throws "Unknown argument `image`" on the FIRST
// OAuth sign-in of a new account (error=Configuration) — existing accounts are
// unaffected because they link/read instead of create. Map both directions.
function mercatoAdapter(): Adapter {
  const base = PrismaAdapter(prisma);
  const withImage = (u: any): AdapterUser =>
    ({ ...u, image: u?.avatarUrl ?? null }) as AdapterUser;
  return {
    ...base,
    createUser: async ({ id: _id, image, name, email, emailVerified }) => {
      const user = await prisma.user.create({
        data: {
          name: name || email?.split("@")[0] || "New User",
          email: email!,
          emailVerified,
          avatarUrl: image ?? null,
        },
      });
      return withImage(user);
    },
    updateUser: async ({ id, image, name, ...data }) => {
      const user = await prisma.user.update({
        where: { id },
        data: {
          ...data,
          ...(name != null ? { name } : {}),
          ...(image !== undefined ? { avatarUrl: image ?? null } : {}),
        } as any,
      });
      return withImage(user);
    },
  };
}

// Sign in with Apple on the website. Present only when the Services ID and
// the Apple key are configured (APPLE_SERVICES_ID + the APPLE_* key vars the
// app's Apple sign-in already uses). Accounts made with Apple in the iPhone
// app sign in to the same account here: Apple's user id is the same for the
// app and the website under one developer team, and both store it as an
// Account row with provider "apple".
async function appleProvider() {
  const clientId = appleWebClientId();
  const clientSecret = await appleWebClientSecret().catch(() => null);
  if (!clientId || !clientSecret) return [];
  return [
    Apple({
      clientId,
      clientSecret,
      // Same reasoning as Google below; callbacks.signIn requires Apple to
      // vouch for the address and events.linkAccount removes an unverified
      // row's password.
      allowDangerousEmailAccountLinking: true,
      // Apple sends the name only on the very first sign-in. The default
      // falls back to the email address as the name; leave it empty instead
      // so the adapter derives one from the part before the @.
      profile(profile) {
        const n = (profile as { user?: { name?: { firstName?: string; lastName?: string } } })
          .user?.name;
        const name = [n?.firstName, n?.lastName].filter(Boolean).join(" ").trim();
        return { id: profile.sub, name: name || null, email: profile.email, image: null };
      },
    }),
  ];
}

// Config is built per request because Apple's client secret is a short-lived
// token we sign ourselves (cached in lib/apple.ts).
export const { handlers, auth, signIn, signOut } = NextAuth(async () => ({
  adapter: mercatoAdapter(),
  session: { strategy: "jwt" },
  // Trust the X-Forwarded-Host header from Vercel / any proxy so cookies are
  // issued and validated against the actual production hostname. Without this,
  // NextAuth v5 can refuse to set the session cookie on custom domains, which
  // looks like a sign-in → redirect-back-to-login loop.
  trustHost: true,
  pages: {
    signIn: "/login",
    error: "/login",
    newUser: "/complete-profile",
  },
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      // Someone who registered with a password can also sign in with Google
      // (same address). Google only reaches here with a verified address (see
      // callbacks.signIn), so the person demonstrably owns the email.
      //
      // The risk this flag is named for: an attacker pre-registers
      // victim@gmail with their own password, and the victim's later Google
      // sign-in links to that row while the attacker's password still works.
      // events.linkAccount closes that: if the row never verified its email,
      // its password is removed at the moment Google is linked (which also
      // ends every session issued under that password).
      allowDangerousEmailAccountLinking: true,
    }),
    ...(await appleProvider()),
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        // Normalize so login resolves to the same row registration stored
        // (emails are stored lowercased).
        const email = (credentials.email as string).trim().toLowerCase();
        const password = credentials.password as string;

        // Throttle brute-force / credential-stuffing per target account.
        const rl = await rateLimitByKey("login", `login:${email}`);
        if (!rl.success) {
          throw new Error("Too many sign-in attempts. Please try again later.");
        }

        const user = await prisma.user.findUnique({
          where: { email },
        });

        if (!user || !user.hashedPassword) return null;
        // Banned accounts can't sign in (checked after the lookup so the
        // response is the same generic failure as a wrong password).
        if (user.isBanned) return null;

        // TODO: Re-enable email verification check when Resend is fully configured with the domain
        // if (!user.emailVerified) {
        //   throw new Error("EMAIL_NOT_VERIFIED");
        // }

        const isValid = await bcrypt.compare(password, user.hashedPassword);
        if (!isValid) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.avatarUrl,
        };
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account, profile }) {
      const ctx = {
        provider: account?.provider,
        email: user?.email,
        userId: user?.id,
        hasProfile: !!profile,
      };
      try {
        // Nothing is written here. This callback runs BEFORE Auth.js decides
        // whether the OAuth identity may use the account (account linking is
        // off), so mutating the row by email here used to mark an account
        // verified/claimed even when the sign-in was then rejected — locking
        // managed owners out of their claim link and letting a squatter's
        // row get auto-verified. The post-login work lives in events.signIn
        // and events.linkAccount.

        // Account linking by email relies on Google / Apple vouching for the
        // address. (Apple sends the flag as a boolean or the string "true".)
        const emailVerified = (profile as { email_verified?: boolean | string } | undefined)
          ?.email_verified;
        if (account?.provider === "google" && emailVerified !== true) return false;
        if (
          account?.provider === "apple" &&
          emailVerified !== true &&
          emailVerified !== "true"
        ) {
          return false;
        }
        return true;
      } catch (error) {
        console.error("[auth][signIn] FATAL:", ctx, error);
        throw error;
      }
    },

    async jwt({ token, user, account, trigger, session }) {
      const ctx = {
        hasUser: !!user,
        tokenEmail: token?.email,
        trigger,
      };
      try {
        if (user) {
          token.id = user.id as string;
        }

        // App sign-in: /mobile-signin sets a short-lived cookie naming the
        // hand-off it started. Recording it on the session it produced lets
        // /api/mobile/auth/handoff skip its confirmation page for exactly
        // that hand-off, for a couple of minutes (see that route).
        if (user && account) {
          try {
            const { cookies } = await import("next/headers");
            const jar = await cookies();
            const challenge = jar.get(MOBILE_HANDOFF_COOKIE)?.value;
            if (challenge && /^[A-Za-z0-9_-]{43}$/.test(challenge)) {
              token.handoffChallenge = challenge;
              token.handoffAt = Date.now();
            }
          } catch {
            // No request cookies available: the confirmation page is shown.
          }
        } else if (
          typeof token.handoffAt === "number" &&
          Date.now() - token.handoffAt > MOBILE_HANDOFF_FRESH_MS
        ) {
          delete token.handoffChallenge;
          delete token.handoffAt;
        }

        // `session` on an update trigger is whatever the browser posted to
        // /api/auth/session, so nothing from it is copied into the token —
        // role and name are always re-read from the database below.

        if (token.email) {
          try {
            const dbUser = await prisma.user.findUnique({
              where: { email: token.email },
              select: {
                id: true,
                role: true,
                name: true,
                avatarUrl: true,
                emailVerified: true,
                isBanned: true,
                hashedPassword: true,
              },
            });
            // Deleted or banned account: end the session. (A lookup that
            // throws falls through to the catch and keeps the existing token,
            // so a database blip doesn't sign everyone out.)
            if (!dbUser || dbUser.isBanned) return null;
            // Sessions issued before the latest password change are rejected.
            // (Tokens from before this check existed adopt the current value.)
            const pwv = passwordFingerprint(dbUser.hashedPassword);
            if (token.pwv === undefined) token.pwv = pwv;
            else if (token.pwv !== pwv) return null;
            if (dbUser) {
              token.id = dbUser.id;
              token.role = dbUser.role;
              token.name = dbUser.name;
              // Re-read every request so the banner clears the moment a user verifies.
              token.isEmailVerified = !!dbUser.emailVerified;
              // Strip data: URLs to prevent JWT cookie bloat (>4KB cookies break sessions).
              // Real CDN/S3 URLs are fine, but base64 fallbacks would balloon the cookie.
              if (
                dbUser.avatarUrl &&
                !dbUser.avatarUrl.startsWith("data:")
              ) {
                token.picture = dbUser.avatarUrl;
              } else {
                token.picture = null;
              }
            }
          } catch (innerError) {
            console.error(
              "[auth][jwt] inner DB error (non-blocking):",
              ctx,
              innerError,
            );
          }
        }
        return token;
      } catch (error) {
        console.error("[auth][jwt] FATAL:", ctx, error);
        throw error;
      }
    },

    async redirect({ url, baseUrl }) {
      try {
        if (url.startsWith("/")) return `${baseUrl}${url}`;
        if (new URL(url).origin === baseUrl) return url;
        return baseUrl;
      } catch (error) {
        console.error("[auth][redirect] FATAL:", { url, baseUrl }, error);
        return baseUrl;
      }
    },

    async session({ session, token }) {
      try {
        if (session.user) {
          session.user.id = token.id as string;
          session.user.role = token.role as string;
          session.user.name = token.name as string;
          session.user.image = (token.picture as string) || null;
          session.user.isEmailVerified = !!token.isEmailVerified;
        }
        return session;
      } catch (error) {
        console.error(
          "[auth][session] FATAL:",
          { sessionUserId: session?.user?.id, tokenId: token?.id },
          error,
        );
        throw error;
      }
    },
  },
  events: {
    // Fires when an OAuth identity is attached to a user row: both for a
    // brand-new account and when Google or Apple is linked to an existing one
    // by email.
    async linkAccount({ user, account }) {
      if ((account.provider !== "google" && account.provider !== "apple") || !user.id) return;
      try {
        // A row that never proved it owns the address may have been made by
        // someone else. Remove its password so only the verified owner (via
        // Google, or a password reset sent to the address) can get in.
        const { count } = await prisma.user.updateMany({
          where: { id: user.id, emailVerified: null, hashedPassword: { not: null } },
          data: { hashedPassword: null },
        });
        if (count > 0) {
          console.log("[auth][event:linkAccount] removed unverified password", {
            userId: user.id,
          });
        }
      } catch (error) {
        console.error("[auth][event:linkAccount] failed:", error);
      }
    },
    async signIn({ user, account, isNewUser }) {
      console.log("[auth][event:signIn]", {
        provider: account?.provider,
        email: user?.email,
        isNewUser,
      });
      // A successful OAuth login proves the user controls the address: mark it
      // verified, and treat a managed (imported) owner as having claimed
      // their account so the "claim your account" emails stop.
      if (
        (account?.provider === "google" || account?.provider === "apple") &&
        user?.id
      ) {
        try {
          const existing = await prisma.user.findUnique({
            where: { id: user.id },
            select: { emailVerified: true, isManaged: true, claimedAt: true },
          });
          if (existing) {
            const data: { emailVerified?: Date; claimedAt?: Date; isManaged?: boolean } = {};
            if (!existing.emailVerified) data.emailVerified = new Date();
            if (existing.isManaged && !existing.claimedAt) {
              data.claimedAt = new Date();
              data.isManaged = false;
            }
            if (Object.keys(data).length > 0) {
              await prisma.user.update({ where: { id: user.id }, data });
            }
          }
        } catch (error) {
          console.error("[auth][event:signIn] post-login update failed:", error);
        }
      }
      // For OAuth signups, attach pending Client-based collaborator invites.
      if (isNewUser && user?.id && user?.email) {
        const { attachPendingInvites } = await import(
          "@/lib/attach-pending-invites"
        );
        await attachPendingInvites(user.id, user.email);
      }
    },
  },
  logger: {
    error(error) {
      console.error("[auth][next-auth-error]", error);
    },
    warn(code) {
      console.warn("[auth][next-auth-warn]", code);
    },
  },
}));
