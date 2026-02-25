import { NextResponse } from "next/server";

const BACKEND_URL = process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:4000";

export async function GET(request: Request) {
  const cookies = request.headers.get("cookie") || "";

  try {
    const response = await fetch(`${BACKEND_URL}/api/auth/me`, {
      headers: {
        Cookie: cookies,
      },
      credentials: "include",
    });

    if (!response.ok) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch user" }, { status: 500 });
  }
}

