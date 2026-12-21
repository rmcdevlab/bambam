import { live } from "@/server/platform/http";
import { getContactController, saveContactController } from "@/server/car_booking/controller";

export const GET = live(getContactController);
export const PATCH = live(saveContactController);
