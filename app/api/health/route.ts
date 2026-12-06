import { NextResponse } from "next/server";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

export async function HEAD() {
  return new NextResponse(null, {
    status: 204,
    headers: NO_STORE_HEADERS,
  });
}

export async function GET() {
  return NextResponse.json(
    { ok: true },
    {
      status: 200,
      headers: NO_STORE_HEADERS,
    }
  );
}
