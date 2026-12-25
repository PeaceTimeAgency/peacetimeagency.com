
import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      error: "The pre-interview request form has been retired.",
    },
    { status: 410 }
  );
}
