import { BillViewSwitch } from "@/mobile/variants/switches";

export default function MobileBillPage({
  params,
}: {
  params: { orderId: string };
}) {
  return <BillViewSwitch orderId={params.orderId} />;
}
