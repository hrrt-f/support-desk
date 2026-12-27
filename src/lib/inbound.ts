import { z } from "zod";
import { checkReading, type Email, type Reading, ReadingSchema } from "./reading.ts";

const EmailSchema = z.object({
  messageId: z.string().min(1).max(500),
  fromEmail: z.email().max(320),
  fromName: z.string().max(200).default(""),
  subject: z.string().max(500).default(""),
  body: z.string().max(20_000),
  photos: z.number().int().min(0).max(50).default(0),
});

interface Options {
  secret: string;
  read: (email: Email) => Promise<unknown>;
  store: (email: Email, reading: Reading) => Promise<number>;
}

const UNREAD: Reading = {
  intents: ["other"], order_number: null, item: null, quotes: [], summary: "The AI couldn't read this email.", suspicious: false, sure: false,
};

/** The webhook the mail provider calls for each new email. */
export const inboundHandler = ({ secret, read, store }: Options) => async (request: Request): Promise<Response> => {
  if (!secret || request.headers.get("x-webhook-secret") !== secret) return Response.json({ error: "Not allowed" }, { status: 401 });
  const parsed = EmailSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Not an email this desk understands" }, { status: 400 });
  const email = { ...parsed.data, fromName: parsed.data.fromName || parsed.data.fromEmail };

  // If the model fails or answers nonsense, the email still arrives and a person reads it.
  let reading = UNREAD;
  try {
    const answer = ReadingSchema.safeParse(await read(email));
    if (answer.success) reading = checkReading(answer.data, email);
  } catch (error) {
    console.error("Reading failed:", error instanceof Error ? error.message : error);
  }
  try {
    return Response.json({ case: await store(email, reading) });
  } catch (error) {
    console.error("Storing failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Try again" }, { status: 500 }); // the mail provider retries; message_id prevents doubles
  }
};
