import { getStore } from "@netlify/blobs";

async function sendVolunteerEmail(volunteerEmail: string, volunteerName: string, seniorName: string, story: string) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { sent: false, reason: "no RESEND_API_KEY configured" };

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "Beyond <onboarding@resend.dev>",
      to: [volunteerEmail],
      subject: `${seniorName} shared their experience with you`,
      text: `Hi ${volunteerName},\n\n${seniorName} shared this about the time you spent together:\n\n"${story}"\n\nThank you for volunteering with Beyond.`,
    }),
  });

  return { sent: res.ok, reason: res.ok ? null : await res.text() };
}

export default async (req: Request) => {
  const store = getStore("beyond-experiences");

  if (req.method === "GET") {
    const data = await store.get("experiences", { type: "json" });
    return Response.json(data || []);
  }

  if (req.method === "POST") {
    const body = await req.json().catch(() => ({}));
    const { password, action, seniorName, volunteerName, volunteerEmail, story } = body as {
      password?: string;
      action?: string;
      seniorName?: string;
      volunteerName?: string;
      volunteerEmail?: string;
      story?: string;
    };

    if (!password || password !== process.env.EDIT_PASSWORD) {
      return Response.json({ ok: false, error: "Incorrect password" }, { status: 401 });
    }

    if (action !== "publish") {
      return Response.json({ ok: false, error: "Unknown action" }, { status: 400 });
    }

    if (!seniorName || !volunteerName || !story) {
      return Response.json({ ok: false, error: "Missing fields" }, { status: 400 });
    }

    const existing = (await store.get("experiences", { type: "json" })) || [];
    const entry = { seniorName, volunteerName, story, date: new Date().toISOString() };
    const updated = [entry, ...existing];
    await store.setJSON("experiences", updated);

    let emailResult = { sent: false, reason: "no volunteer email provided" };
    if (volunteerEmail) {
      emailResult = await sendVolunteerEmail(volunteerEmail, volunteerName, seniorName, story);
    }

    return Response.json({ ok: true, emailSent: emailResult.sent, emailReason: emailResult.reason });
  }

  return new Response("Method not allowed", { status: 405 });
};

export const config = { path: "/api/experiences" };
