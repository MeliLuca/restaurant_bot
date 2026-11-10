import { TableApp } from "~/components/table-gate";

export default function TableLayout({
  params,
  children,
}: {
  params: { qrToken: string };
  children: React.ReactNode;
}) {
  return <TableApp qrToken={params.qrToken.toLowerCase()}>{children}</TableApp>;
}
