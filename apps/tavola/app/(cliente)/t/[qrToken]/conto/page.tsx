import { Suspense } from "react";
import { BillScreen } from "~/components/bill-screen";

export default function BillPage() {
  return (
    <Suspense>
      <BillScreen />
    </Suspense>
  );
}
