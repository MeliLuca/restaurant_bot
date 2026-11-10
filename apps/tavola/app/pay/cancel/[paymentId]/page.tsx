import Link from "next/link";
import { tablePathForPayment } from "~/lib/payments/mock-checkout";

// The provider sends the guest here after giving up. Nothing was charged.

export const dynamic = "force-dynamic";

export default async function PayCancelPage({ params }: { params: { paymentId: string } }) {
  const back = await tablePathForPayment(params.paymentId);
  return (
    <main style={{ maxWidth: 420, margin: "0 auto", padding: 24, fontFamily: "system-ui, sans-serif" }}>
      <h1 style={{ fontSize: 22 }}>Pagamento annullato</h1>
      <p>Non è stato addebitato nulla. Puoi tornare al tavolo e riprovare.</p>
      <p>
        <Link href={back}>Torna al tavolo</Link>
      </p>
    </main>
  );
}
