
import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      error: "The legacy creator card submission form has been retired.",
    },
    { status: 410 }
  );
}
