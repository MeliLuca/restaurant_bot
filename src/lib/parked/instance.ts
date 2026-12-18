import { claimParked, consumeParked, discardParked, parkOrder } from "./api";
import { deviceId } from "./device-id";
import { createParkedSync } from "./sync";

export const parkedSync = createParkedSync({
  device: deviceId,
  park: parkOrder,
  claim: claimParked,
  consume: consumeParked,
  discard: discardParked,
});
