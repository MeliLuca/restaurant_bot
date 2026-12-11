import { OrderScreenSwitch } from "@/mobile/variants/switches";

export default function MobileOrderPage({
  params,
  searchParams,
}: {
  params: { tableId: string };
  searchParams: { s?: string };
}) {
  // subtable travels as ?s= because it is nullable and free-text
  return (
    <OrderScreenSwitch
      target={{
        kind: "table",
        tableId: params.tableId,
        subtable: searchParams.s ?? null,
      }}
    />
  );
}
