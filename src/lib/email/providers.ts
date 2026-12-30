import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Env } from "@/lib/env";
import type { RenderedEmail } from "./templates";

export interface EmailProvider {
  /** `id` is stable across retries, so providers can drop duplicates. */
  send(message: RenderedEmail & { id: string; to: string }): Promise<void>;
}

/** Development only (enforced by parseEnv): writes emails to .data/emails. */
const consoleProvider: EmailProvider = {
  async send(message) {
    const dir = path.join(process.cwd(), ".data", "emails");
    await mkdir(dir, { recursive: true });
    const file = path.join(dir, `${message.id}.html`);
    await writeFile(file, message.html, "utf8");
    if (!process.env.VITEST) {
      console.log(
        `[dev email] "${message.subject}" saved to ${path.relative(process.cwd(), file)}`,
      );
    }
  },
};

/** https://resend.com/docs/api-reference/emails/send-email */
function createResendProvider(env: Env): EmailProvider {
  return {
    async send(message) {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
          "Idempotency-Key": message.id,
        },
        body: JSON.stringify({
          from: env.EMAIL_FROM,
          to: [message.to],
          subject: message.subject,
          html: message.html,
          text: message.text,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error(`RESEND_HTTP_${response.status}`);
    },
  };
}

/** To add a provider: implement EmailProvider, add its name to env.ts, add a case. */
export function createEmailProvider(env: Env): EmailProvider {
  switch (env.EMAIL_PROVIDER) {
    case "resend":
      return createResendProvider(env);
    case "console":
      if (env.APP_MODE !== "development") throw new Error("Console email is disabled");
      return consoleProvider;
  }
}
