import { notFound, redirect } from "next/navigation";
import { completeMockCheckout, loadMockCheckout } from "~/lib/payments/mock-checkout";

// Fake provider checkout for development and tests. Plain on purpose.

export const dynamic = "force-dynamic";

function euros(cents: number, currency: string) {
  return new Intl.NumberFormat("it-IT", { style: "currency", currency }).format(cents / 100);
}

export default async function MockCheckoutPage({ params }: { params: { paymentId: string } }) {
  const p = await loadMockCheckout(params.paymentId);
  if (!p) notFound();

  async function pay() {
    "use server";
    redirect(await completeMockCheckout(params.paymentId, "succeeded"));
  }
  async function refuse() {
    "use server";
    redirect(await completeMockCheckout(params.paymentId, "canceled"));
  }

  const open = p.status === "created" || p.status === "pending";
  return (
    <main style={{ maxWidth: 420, margin: "0 auto", padding: 24, fontFamily: "system-ui, sans-serif" }}>
      <p style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: 1, opacity: 0.6 }}>
        Pagamento di prova (mock)
      </p>
      <h1 style={{ fontSize: 22, margin: "8px 0" }}>Tavolo {p.tableLabel}</h1>
      <p style={{ fontSize: 32, fontWeight: 700, margin: "16px 0" }}>{euros(p.amountCents, p.currency)}</p>
      {open ? (
        <div style={{ display: "flex", gap: 12 }}>
          <form action={pay} style={{ flex: 1 }}>
            <button type="submit" style={{ width: "100%", padding: 14, fontSize: 16 }}>
              Paga
            </button>
          </form>
          <form action={refuse} style={{ flex: 1 }}>
            <button type="submit" style={{ width: "100%", padding: 14, fontSize: 16 }}>
              Rifiuta
            </button>
          </form>
        </div>
      ) : (
        <p>Questo pagamento non è più aperto (stato: {p.status}).</p>
      )}
    </main>
  );
}
