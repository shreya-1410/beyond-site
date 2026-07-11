import { getStore } from "@netlify/blobs";

export default async (req: Request) => {
  const store = getStore("beyond-content");

  if (req.method === "GET") {
    const data = await store.get("content", { type: "json" });
    return Response.json(data || {});
  }

  if (req.method === "POST") {
    const body = await req.json().catch(() => ({}));
    const { password, action, content } = body as {
      password?: string;
      action?: string;
      content?: Record<string, string>;
    };

    if (!password || password !== process.env.EDIT_PASSWORD) {
      return Response.json({ ok: false, error: "Incorrect password" }, { status: 401 });
    }

    if (action === "verify") {
      return Response.json({ ok: true });
    }

    if (action === "save") {
      await store.setJSON("content", content || {});
      return Response.json({ ok: true });
    }

    return Response.json({ ok: false, error: "Unknown action" }, { status: 400 });
  }

  return new Response("Method not allowed", { status: 405 });
};

export const config = { path: "/api/content" };
