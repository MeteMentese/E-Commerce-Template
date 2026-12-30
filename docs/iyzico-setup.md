# iyzico setup

The integration uses the hosted **Checkout Form**: customers type their card on iyzico's page. Card
numbers never reach this application. Official documentation: <https://docs.iyzico.com/en>

## What has and has not been verified

Written from the public documentation and the official Node SDK (2.0.72), and tested against a stand-in
API that signs its answers the same way. The request signature and the response signature are checked
against values produced by the SDK. **Nothing has been run against iyzico itself.** Test these points in
the sandbox first:

| Point                                        | Why it needs checking                                                                                                                                                                                                    |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Webhook signature                            | The documentation lists the values and their order but not the separator. The code joins them without one. If that is wrong, webhooks are refused with 401 and the callback and the scheduled job still settle payments. |
| `identityNumber`                             | iyzico's examples always send it, but the page does not say when it is required.                                                                                                                                         |
| No `shippingAddress` for digital-only orders | The page does not say when it can be left out.                                                                                                                                                                           |
| Statuses other than SUCCESS and FAILURE      | They are treated as "not finished yet".                                                                                                                                                                                  |

## 1. Sandbox account

1. Register at <https://sandbox-merchant.iyzipay.com/auth/register>.
2. Open **Settings → Merchant Settings → API Keys** and copy both keys:

   ```env
   PAYMENT_PROVIDER=iyzico
   IYZICO_API_KEY=sandbox-...
   IYZICO_SECRET_KEY=sandbox-...
   IYZICO_BASE_URL=https://sandbox-api.iyzipay.com
   ```

3. Restart the server. The banner changes to "iyzico test ortamı".

## 2. Identity number

iyzico asks for the buyer's T.C. kimlik number. By default checkout collects it, checks its checksum,
passes it to iyzico and **does not store it**. Collecting it is personal data processing, so mention it in
your KVKK text.

If iyzico agrees in writing that you may send a fixed value instead, set
`IYZICO_DEFAULT_IDENTITY_NUMBER` and the field disappears.

## 3. Callback

iyzico returns the customer to `APP_URL/api/payments/iyzico/callback`. The application sends this address
with each payment, so there is nothing to register. iyzico requires a valid HTTPS certificate for it.

On your own computer you therefore need an HTTPS tunnel, for example
[cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/):

```bash
cloudflared tunnel --url http://localhost:3000
```

Put the `https://…trycloudflare.com` address in `APP_URL`, add its host name to `allowedDevOrigins` in
`next.config.ts`, and use Supabase login: simulated login is refused when `APP_URL` is not localhost.
The easier way is a [preview deployment](deployment.md#preview-with-the-sandbox) with sandbox keys.

## 4. Webhook

1. In **Settings → Merchant Settings → Merchant Notifications** enter
   `https://YOUR-DOMAIN/api/payments/iyzico/webhook`.
2. Write to **entegrasyon@iyzico.com** and ask them to switch on the **X-IYZ-SIGNATURE-V3** header for
   your account. Without it every notification is refused, on purpose.
3. Make a sandbox payment and look at the logs. `webhook.rejected` with `SIGNATURE_INVALID` means the
   signature is built differently than assumed: ask iyzico for the exact rule and adjust
   `webhookSignature()` in `src/lib/payments/iyzico/verification.ts`.

Webhooks are a second path. They settle payments when a customer closes the browser before returning.

## 5. Test payments

Use iyzico's [test cards](https://docs.iyzico.com/en/add-ons/test-cards) with any future date and any CVC.

| Card               | Expected result                                                      |
| ------------------ | -------------------------------------------------------------------- |
| `5526080000000006` | Order confirmed                                                      |
| `4111111111111129` | Insufficient funds: order cancelled, stock returned, cart kept       |
| `4121111111111119` | Fraud suspect: order not fulfilled                                   |
| `5406670000000009` | Payment succeeds, refund is refused: shows how a failed refund looks |

Also try: closing the browser after paying (the order must confirm through the webhook or the scheduled
job), a partial refund, a full refund, and a digital product.

## 6. Go live

1. Finish iyzico's merchant application and get the live keys from <https://merchant.iyzipay.com>.
2. Set `IYZICO_BASE_URL=https://api.iyzipay.com` with the live keys in the **production** environment
   only. The live address is refused unless `APP_MODE=production`.
3. Enter the webhook address in the live panel and have the signature header switched on there as well.
4. Buy something cheap with a real card, then refund it in the admin panel. Do this yourself; no script
   in this repository makes real payments.

## Refunds

Refunds use the V2 endpoint, which works with the payment id and any amount up to the paid total.
Administrators issue them on the order page. iyzico accepts refunds for 365 days.

If iyzico does not answer, the refund is marked **Kontrol ediliyor** and its amount stays blocked. Look it
up in iyzico's panel, then choose the real result on the order page. This prevents paying back twice.

## Instalments

Only single payments are offered. The application requires the charged amount to equal the order total, and
instalment surcharges paid by the customer could change it. Before you add numbers to
`payments.enabledInstallments` in `commerce.ts`, test in the sandbox whether `paidPrice` stays the same
with your commission settings. If it does not, payments are flagged instead of confirmed.
