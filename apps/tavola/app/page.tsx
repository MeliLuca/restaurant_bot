import { IconQr } from "~/components/icons";

// No table chosen: guests always arrive through /t/[qrToken].
export default function Home() {
  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-[480px] flex-col justify-center px-6">
      <div className="mb-6 grid h-20 w-20 place-items-center rounded-[26px] bg-tomato text-white shadow-lift">
        <IconQr size={40} />
      </div>
      <h1 className="font-display text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em]">
        Scansiona il QR sul tuo tavolo
      </h1>
      <p className="mt-3 text-[17px] leading-relaxed text-ink-soft" lang="en">
        Scan the QR code on your table to order.
      </p>
    </main>
  );
}
