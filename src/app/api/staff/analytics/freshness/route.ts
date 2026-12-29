import { NextResponse } from "next/server";
import { getStaffSession } from "@/lib/staff/auth";
import { getStaffAnalyticsFreshness } from "@/lib/staff/analytics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function respond(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET() {
  try {
    const staff = await getStaffSession();

    if (!staff || staff.accessStatus !== "active") {
      return respond({ error: "Unauthorized" }, 401);
    }

    if (staff.role === "recruiter") {
      return respond({ error: "Forbidden" }, 403);
    }

    const results = await getStaffAnalyticsFreshness();
    return respond({ results });
  } catch {
    return respond({ error: "Analytics freshness unavailable" }, 503);
  }
}
