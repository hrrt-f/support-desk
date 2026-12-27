import { createClient } from "@supabase/supabase-js";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { inboundHandler } from "../../../src/lib/inbound.ts";
import { emailText, INSTRUCTIONS, ReadingSchema } from "../../../src/lib/reading.ts";

const env = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Set ${name}`);
  return value;
};
const openai = new OpenAI({ apiKey: env("OPENAI_API_KEY"), timeout: 30_000 });
const model = env("OPENAI_MODEL");
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));

Deno.serve(inboundHandler({
  secret: env("INBOUND_SECRET"),
  read: async (email) => {
    const response = await openai.responses.parse({
      model,
      store: false,
      input: [{ role: "system", content: INSTRUCTIONS }, { role: "user", content: emailText(email) }],
      text: { format: zodTextFormat(ReadingSchema, "reading") },
    });
    return response.output_parsed;
  },
  store: async (email, reading) => {
    const { data, error } = await db.rpc("receive_email", {
      message_id: email.messageId, from_email: email.fromEmail, from_name: email.fromName,
      subject: email.subject, body: email.body, photos: email.photos, reading,
    });
    if (error) throw new Error(error.message);
    return data as number;
  },
}));
