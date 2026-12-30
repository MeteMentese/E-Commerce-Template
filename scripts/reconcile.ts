/** Checks open payments and expires unpaid orders: npm run payments:reconcile */
import "dotenv/config";
import { reconcilePayments } from "../src/features/payments/reconcile";
import { getDb } from "../src/lib/database/client";
import { flushEmails } from "../src/lib/email/send";

async function main() {
  const payments = await reconcilePayments();
  const emailsSent = await flushEmails(50);
  console.log(JSON.stringify({ payments, emailsSent }));
  await getDb().$disconnect();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
