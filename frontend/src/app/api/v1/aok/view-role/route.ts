import { endpoint, live } from "@/server/platform/http";
import { ApiError } from "@/server/platform/errors";

// CR-088: handled by the API-mode branch of live() (server/platform/aok-role.ts). It does not exist
// in the normal database runtime, so production and normal local runs answer 404.
export const POST = live(endpoint(async () => { throw new ApiError("not_found", "NOT_FOUND", "not found"); }));
