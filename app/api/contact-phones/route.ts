import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitResponse } from "@/lib/ratelimit";

// Phone numbers of sellers, brokers and advisors are shown to signed-in users
// only. Public pages and API responses never include them (they are cached and
// shared by every visitor); the website and the app ask this route instead.
//
//   GET /api/contact-phones?users=<id>,<id>,…           advisors (role BROKER)
//   GET /api/contact-phones?listing=<id|slug>[&token=…]  a listing's lister and
//                                                        co-brokers, only when
//                                                        the listing shows phones
//
// → { success, data: { [userId]: { phone, brokeragePhone } } }

const MAX_USERS = 50;
const PUBLIC_STATUSES = ["ACTIVE", "UNDER_CONTRACT", "SOLD"];

type Phones = Record<string, { phone: string | null; brokeragePhone: string | null }>;

const noStore = { "Cache-Control": "private, no-store" };

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { success: false, error: "Sign in to see phone numbers." },
      { status: 401, headers: noStore }
    );
  }

  // Keyed on the account: someone scripting reveals hits the wall quickly.
  const rl = await rateLimit(request, "view", session.user.id);
  if (!rl.success) return rateLimitResponse(rl.retryAfterSec);

  const params = request.nextUrl.searchParams;
  const data: Phones = {};

  try {
    const listingKey = params.get("listing");
    if (listingKey) {
      const listing = await prisma.businessListing.findFirst({
        where: { OR: [{ id: listingKey }, { slug: listingKey }], deletedAt: null },
        select: {
          status: true,
          listedById: true,
          isGhostListing: true,
          shareToken: true,
          showPhoneNumber: true,
          listedBy: { select: { id: true, phone: true, brokeragePhone: true } },
          coBrokers: { select: { id: true, phone: true, brokeragePhone: true } },
        },
      });

      const isOwner = listing?.listedById === session.user.id;
      const isAdmin = session.user.role === "ADMIN";
      const visible =
        listing &&
        (isOwner || isAdmin || PUBLIC_STATUSES.includes(listing.status)) &&
        (!listing.isGhostListing ||
          isOwner ||
          isAdmin ||
          (!!listing.shareToken && params.get("token") === listing.shareToken));

      if (visible && (listing.showPhoneNumber || isOwner || isAdmin)) {
        for (const u of [listing.listedBy, ...listing.coBrokers]) {
          if (u) data[u.id] = { phone: u.phone, brokeragePhone: u.brokeragePhone };
        }
      }
    }

    const ids = (params.get("users") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, MAX_USERS);
    if (ids.length > 0) {
      const advisors = await prisma.user.findMany({
        where: { id: { in: ids }, role: "BROKER", isBanned: false },
        select: { id: true, phone: true, brokeragePhone: true },
      });
      for (const a of advisors) data[a.id] = { phone: a.phone, brokeragePhone: a.brokeragePhone };
    }

    return NextResponse.json({ success: true, data }, { headers: noStore });
  } catch (error) {
    console.error("[contact-phones] error:", error);
    return NextResponse.json(
      { success: false, error: "Couldn't load phone numbers." },
      { status: 500, headers: noStore }
    );
  }
}
