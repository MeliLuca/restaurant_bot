import type { ParkedOrder } from "./rules";

export const row = (over: Partial<ParkedOrder> = {}): ParkedOrder => ({
  id: "p1", table_id: "A", subtable: null, order_id: null, lines: [],
  covers: null, parked_by: null, parked_name: "Anna", parked_at: "",
  updated_at: "", claimed_by: null, claimed_name: null, seated_by_park: false,
  ...over,
});
