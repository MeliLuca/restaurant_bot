import { tablePathForPayment } from "~/lib/payments/mock-checkout";
import { PaymentStatusPoller } from "../../payment-status";

// The provider sends the guest here after paying. Polls the payment until it
// leaves created/pending.

export const dynamic = "force-dynamic";

export default async function PayReturnPage({ params }: { params: { paymentId: string } }) {
  const back = await tablePathForPayment(params.paymentId);
  return (
    <main style={{ maxWidth: 420, margin: "0 auto", padding: 24, fontFamily: "system-ui, sans-serif" }}>
      <PaymentStatusPoller paymentId={params.paymentId} backHref={back} />
    </main>
  );
}
