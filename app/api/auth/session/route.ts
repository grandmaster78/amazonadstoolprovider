// Session status and sign-out endpoints
// GET /api/auth/session — return auth status (no tokens)
// DELETE /api/auth/session — destroy session
// Requirements: 2.1, 2.2, 2.4, 2.5

import { NextResponse } from "next/server";
import { sessionService } from "@/lib/session";

export async function GET() {
  const session = await sessionService.getSession();

  if (!session) {
    return NextResponse.json({ authenticated: false });
  }

  return NextResponse.json({
    authenticated: true,
    profileId: session.profileId,
    profileName: session.profileName,
  });
}

export async function DELETE() {
  await sessionService.destroySession();
  return NextResponse.json({ success: true });
}
