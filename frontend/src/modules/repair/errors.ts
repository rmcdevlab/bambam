import { ApiError } from "@/lib/http";
import type { ContractorNameTakenDetails, DuplicateFoundDetails, DuplicateTicket, FieldCode, OwnTicketAwaitingRatingDetails, RepairErrorCode } from "./types";

// Error code → Thai copy, from docs/modules/repair/04-api-contract.md "Error codes"
// and the screen specs. Backend `message` is never shown to users.

export const GENERIC_ERROR = "ทำรายการไม่สำเร็จ ลองอีกครั้ง";

const messages: Partial<Record<RepairErrorCode, string>> = {
  FORBIDDEN: "คุณไม่มีสิทธิ์ทำรายการนี้",
  TICKET_NOT_FOUND: "ไม่พบงานนี้",
  PHOTO_NOT_FOUND: "มีรูปที่อัปโหลดไม่สำเร็จ ลองใหม่หรือลบรูปนั้น",
  PHOTO_TYPE_NOT_ALLOWED: "รองรับเฉพาะไฟล์รูปภาพ",
  PHOTO_TOO_LARGE: "รูปนี้ใหญ่เกิน 10 MB",
  PHOTO_STORAGE_FAILED: "บันทึกรูปไม่สำเร็จ ลองใหม่อีกครั้ง", // CR-098: CPAC BOX did not answer
  // CR-099 video clips
  VIDEO_TYPE_NOT_ALLOWED: "รองรับเฉพาะคลิป MP4 หรือ MOV",
  VIDEO_TOO_LARGE: "คลิปนี้ใหญ่เกิน 50 MB",
  VIDEO_TOO_LONG: "คลิปยาวเกิน 20 วินาที ตัดให้สั้นลงก่อนแนบ",
  VIDEO_STORAGE_FAILED: "บันทึกคลิปไม่สำเร็จ ลองใหม่อีกครั้ง",
  VIDEO_NOT_FOUND: "คลิปหมดอายุหรือไม่พบ กรุณาแนบคลิปใหม่",
  MASTER_DATA_CHANGED: "ข้อมูลบางอย่างเปลี่ยนไป กรุณาเลือกใหม่",
  CATEGORY_NOT_FOR_BUILDING: "หมวดงานนี้ไม่มีในอาคารที่เลือก กรุณาเลือกใหม่", // CR-025 (#5)
  TEAM_HANDLED_NOT_ALLOWED: "คุณไม่มีสิทธิ์ทำรายการนี้",
  DUPLICATE_FOUND: "มีคนแจ้งเรื่องนี้ไว้แล้ว ติดตามเคสเดิมแทนได้",
  OWN_TICKET_AWAITING_RATING: "คุณแจ้งเรื่องนี้ไว้แล้ว ช่างซ่อมเสร็จแล้ว ไปประเมินความพึงพอใจที่งานเดิม",
  NOT_TECHNICIAN: "เฉพาะช่างเท่านั้นที่ทำรายการนี้ได้",
  NOT_ADMIN_OWNER: "เฉพาะ Admin ผู้ดูแลงานนี้เท่านั้นที่ดำเนินการได้", // CR-083
  NOT_REPORTER: "เฉพาะผู้แจ้งเท่านั้นที่ประเมินความพึงพอใจได้",
  TICKET_CLOSED: "งานนี้ปิดไปแล้ว",
  SEND_BACK_DISABLED: "ตอนนี้ระบบปิดการส่งกลับให้แก้ ประเมินความพึงพอใจได้อย่างเดียว", // CR-066
  // CR-065 (#40–#43)
  TRANSFER_PENDING: "งานนี้มีการโยกที่รอรับอยู่แล้ว",
  TRANSFER_NOT_PENDING: "การโยกงานนี้ไม่ได้รอรับแล้ว",
  TRANSFER_TARGET_INVALID: "ผู้รับไม่มีสิทธิ์โยกงานแล้ว เลือกคนอื่น",
  NOT_TRANSFER_TARGET: "เฉพาะ Admin ที่ได้รับการโยกงานเท่านั้นที่ทำรายการนี้ได้",
  NOT_TRANSFER_SENDER: "เฉพาะผู้โยกงานเท่านั้นที่ยกเลิกได้",
  ALREADY_ADMIN_OWNER: "คุณเป็น Admin ผู้ดูแลงานนี้อยู่แล้ว", // CR-084
  INVALID_STATE: "งานนี้มีการเปลี่ยนแปลง โหลดข้อมูลล่าสุดให้แล้ว",
  ASSESSMENT_REQUIRED: "กดเริ่มดำเนินการ (กำหนดวันที่คาดว่าจะเสร็จ และผู้ดำเนินการซ่อม) ก่อนบันทึกผล", // CR-034 copy
  ASSIGNEE_INVALID: "ช่างคนนี้รับงานซ่อมไม่ได้แล้ว เลือกคนอื่น", // CR-034 (#9)
  REPAIRER_REQUIRED: "งานนี้ยังจัดหาผ่าน CPO อยู่ ระบุผู้ซ่อมก่อนบันทึกผล", // CR-064 (#10)
  DATE_REQUIRED: "ระบุวันที่คาดว่าจะเสร็จก่อน แล้วจึงทำรายการนี้ได้", // CR-072
  CONTRACTOR_NOT_FOUND: "ไม่พบช่างภายนอกนี้ หรือถูกปิดใช้งานแล้ว",
  CONTRACTOR_TYPE_NOT_FOUND: "ประเภทช่างบางรายการไม่มีในระบบแล้ว เลือกใหม่อีกครั้ง",
  CONTRACTOR_NAME_TAKEN: "มีช่างภายนอกชื่อนี้แล้ว",
  ALREADY_FOLLOWING: "คุณติดตามเคสนี้อยู่แล้ว",
  NOT_TEAM_HANDLED: "งานนี้มีการเปลี่ยนแปลง โหลดข้อมูลล่าสุดให้แล้ว",
  NOT_TEAM_WORKING: "งานนี้มีการเปลี่ยนแปลง โหลดข้อมูลล่าสุดให้แล้ว",
  ASSET_NOT_FOUND: "ไม่พบอุปกรณ์นี้",
  ASSET_CODE_TAKEN: "รหัสนี้มีอุปกรณ์อื่นใช้แล้ว",
  ASSET_CODE_LOCKED: "พิมพ์ป้าย QR ของอุปกรณ์นี้แล้ว จึงเปลี่ยนรหัสไม่ได้", // CR-036 (#32, BR-F13A-5)
  POINT_OUTSIDE_ROOM: "วางอุปกรณ์ในห้องที่เลือกเท่านั้น",
  FLOOR_NOT_FOUND: "ไม่พบชั้นนี้",
};

/** `TICKET_CLOSED` copy depends on where it happens (contract "Error codes"). */
export type TicketClosedContext = "confirm" | "follow" | "resolve" | "assess";

const ticketClosed: Record<TicketClosedContext, string> = {
  confirm: "งานนี้ปิดไปแล้ว",
  follow: "เคสนี้ปิดไปแล้ว",
  resolve: "งานนี้ถูกปิดไปแล้ว",
  assess: "งานนี้ถูกปิดไปแล้ว",
};

/** Thai message for an error from `api.ts` (toast / alert). Unknown errors → GENERIC_ERROR. */
export function errorMessage(err: unknown, ctx?: { ticketClosed?: TicketClosedContext }): string {
  if (!(err instanceof ApiError)) return GENERIC_ERROR;
  if (err.code === "TICKET_CLOSED" && ctx?.ticketClosed) return ticketClosed[ctx.ticketClosed];
  return messages[err.code as RepairErrorCode] ?? GENERIC_ERROR;
}

export function errorCode(err: unknown): RepairErrorCode | undefined {
  return err instanceof ApiError ? (err.code as RepairErrorCode) : undefined;
}

// ---- #5 409s (Stage 4, CR-009) ----

/** The open matches of a `createTicket` refused with 409 `DUPLICATE_FOUND` (→ S04 dialog); `null` for any other error. */
export function duplicateMatches(err: unknown): DuplicateTicket[] | null {
  if (!(err instanceof ApiError) || err.code !== "DUPLICATE_FOUND") return null;
  return (err.details as DuplicateFoundDetails | undefined)?.tickets ?? [];
}

/** The ticket id of a 409 `OWN_TICKET_AWAITING_RATING` (→ S07 of that ticket); `null` for any other error. */
export function ownTicketAwaitingRating(err: unknown): string | null {
  if (!(err instanceof ApiError) || err.code !== "OWN_TICKET_AWAITING_RATING") return null;
  return (err.details as OwnTicketAwaitingRatingDetails | undefined)?.ticketId ?? null;
}

/** The contractor that already has the name of a 409 `CONTRACTOR_NAME_TAKEN` (CR-023); `null` for any other error. */
export function contractorNameTaken(err: unknown): ContractorNameTakenDetails | null {
  if (!(err instanceof ApiError) || err.code !== "CONTRACTOR_NAME_TAKEN") return null;
  return (err.details as ContractorNameTakenDetails | undefined) ?? null;
}

// ---- field errors (VALIDATION_FAILED) ----

/** S03 "Validation" (CR-008, CR-014): `field` + `FieldCode` → message. */
const createTicketFieldMessages: Record<string, Partial<Record<FieldCode, string>>> = {
  categoryId: { REQUIRED: "กรุณาเลือกหมวดงาน", INVALID: "กรุณาเลือกหมวดงาน" },
  categoryOther: { REQUIRED: "ระบุหมวดงาน", TOO_LONG: "ไม่เกิน 100 ตัวอักษร", NOT_ALLOWED: "ระบุชื่อหมวดได้เฉพาะหมวดอื่น ๆ" },
  symptomIds: { MIN_ITEMS: "เลือกอาการอย่างน้อย 1 ข้อ หรือระบุอาการอื่นๆ", INVALID: "เลือกอาการอย่างน้อย 1 ข้อ" },
  symptomOther: { REQUIRED: "ระบุอาการที่พบ", TOO_LONG: "ไม่เกิน 100 ตัวอักษร" },
  buildingId: { REQUIRED: "กรุณาเลือกอาคาร", INVALID: "กรุณาเลือกอาคาร" },
  floorId: { REQUIRED: "กรุณาเลือกชั้น", INVALID: "กรุณาเลือกชั้น" },
  roomId: { REQUIRED: "เลือกห้องหรือจุดที่เกิด", INVALID: "เลือกห้องหรือจุดที่เกิด" },
  locationDetail: { TOO_LONG: "ไม่เกิน 100 ตัวอักษร", REQUIRED: "กรุณาระบุจุดที่เกิด" }, // CR-084 REQUIRED: free-text spot
  photoIds: {
    MIN_ITEMS: "แนบรูปอย่างน้อย 1 รูป",
    MAX_ITEMS: "แนบได้สูงสุด 5 รูป",
    INVALID: "มีรูปที่อัปโหลดไม่สำเร็จ ลองใหม่หรือลบรูปนั้น",
  },
  details: { TOO_LONG: "ไม่เกิน 500 ตัวอักษร" },
  "teamHandled.note": { REQUIRED: "กรุณาบอกสิ่งที่ทีมทำ", TOO_LONG: "ไม่เกิน 500 ตัวอักษร" },
  "teamHandled.photoIds": {
    MIN_ITEMS: "แนบรูปหลังทำอย่างน้อย 1 รูป",
    MAX_ITEMS: "แนบได้สูงสุด 5 รูป",
    INVALID: "มีรูปที่อัปโหลดไม่สำเร็จ ลองใหม่หรือลบรูปนั้น",
  },
};

/**
 * Field errors of a failed `createTicket` as `{ field: message }` (S03).
 * Empty when the error is not `VALIDATION_FAILED`.
 */
export function createTicketFieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || err.code !== "VALIDATION_FAILED") return {};
  const out: Record<string, string> = {};
  for (const [field, code] of Object.entries(err.fields)) {
    out[field] = createTicketFieldMessages[field]?.[code as FieldCode] ?? GENERIC_ERROR;
  }
  return out;
}

type FieldMessages = Record<string, Partial<Record<FieldCode, string>>>;

/** `{ field: message }` for a `VALIDATION_FAILED` error with the given copy; empty otherwise. */
export function fieldErrors(err: unknown, map: FieldMessages): Record<string, string> {
  if (!(err instanceof ApiError) || err.code !== "VALIDATION_FAILED") return {};
  const out: Record<string, string> = {};
  for (const [field, code] of Object.entries(err.fields)) out[field] = map[field]?.[code as FieldCode] ?? GENERIC_ERROR;
  return out;
}

/** S17 รับเรื่อง / เลื่อนวันเสร็จ. */
export const assessFieldMessages: FieldMessages = {
  // CR-072: DATE_REQUIRED — the job was started without a date, so this time a date is required.
  expectedDoneOn: { REQUIRED: "เลือกวันที่คาดว่าจะเสร็จ", INVALID: "เลือกวันที่คาดว่าจะเสร็จ", PAST: "เลือกวันนี้หรือหลังจากนี้", DATE_REQUIRED: "ครั้งนี้ต้องระบุวันที่คาดว่าจะเสร็จ" },
  undatedReason: { REQUIRED: "กรุณาใส่เหตุผลที่ยังระบุวันที่ไม่ได้", TOO_LONG: "ไม่เกิน 200 ตัวอักษร" }, // CR-072
  workBy: { REQUIRED: "เลือกประเภทผู้ดำเนินการซ่อม", INVALID: "เลือกประเภทผู้ดำเนินการซ่อม" }, // CR-034
  contractorId: { REQUIRED: "เลือกช่างภายนอก", INVALID: "เลือกช่างภายนอก" },
  assigneeId: { REQUIRED: "เลือกช่างผู้รับผิดชอบ", INVALID: "เลือกช่างผู้รับผิดชอบ" }, // CR-034
  reason: { REQUIRED: "กรุณาใส่เหตุผลที่เลื่อน", TOO_LONG: "ไม่เกิน 100 ตัวอักษร" },
};

/** #38 เปลี่ยนผู้ซ่อม (CR-064). */
export const repairerFieldMessages: FieldMessages = {
  workBy: { REQUIRED: "เลือกประเภทผู้ดำเนินการซ่อม", INVALID: "เลือกประเภทผู้ดำเนินการซ่อม", UNCHANGED: "เลือกผู้ซ่อมคนใหม่ ยังเป็นผู้ซ่อมเดิมอยู่" },
  contractorId: { REQUIRED: "เลือกช่างภายนอก", INVALID: "เลือกช่างภายนอก" },
  assigneeId: { REQUIRED: "เลือกช่างผู้รับผิดชอบ", INVALID: "เลือกช่างผู้รับผิดชอบ" },
  reason: { TOO_LONG: "ไม่เกิน 200 ตัวอักษร" },
};

/** S10 resolve. */
export const resolveFieldMessages: FieldMessages = {
  note: { REQUIRED: "กรุณาใส่รายละเอียดการซ่อม", TOO_LONG: "ไม่เกิน 500 ตัวอักษร" }, // CR-034
  photoIds: { MIN_ITEMS: "แนบรูปหลังซ่อมอย่างน้อย 1 รูป", MAX_ITEMS: "แนบได้สูงสุด 5 รูป", INVALID: "มีรูปที่อัปโหลดไม่สำเร็จ ลองใหม่หรือลบรูปนั้น" },
  contractorRating: { REQUIRED: "ให้คะแนนช่างภายนอก", INVALID: "ให้คะแนนช่างภายนอก" },
  contractorRatingComment: { TOO_LONG: "ไม่เกิน 500 ตัวอักษร" },
  // CR-062
  costType: { REQUIRED: "เลือกประเภทค่าใช้จ่าย", INVALID: "เลือกประเภทค่าใช้จ่าย" },
  costBudget: { REQUIRED: "กรอก Budget", INVALID: "กรอกจำนวนเงินมากกว่า 0 ทศนิยมไม่เกิน 2 ตำแหน่ง" },
  costPoNo: { REQUIRED: "กรอกเลขที่ IO", TOO_LONG: "ไม่เกิน 30 ตัวอักษร" },
};

/** S08 confirm + send back. */
export const reviewFieldMessages: FieldMessages = {
  rating: { REQUIRED: "เลือกคะแนน 1–5 ดาวก่อน", INVALID: "เลือกคะแนน 1–5 ดาวก่อน" },
  comment: { TOO_LONG: "ไม่เกิน 500 ตัวอักษร" },
  reason: { REQUIRED: "กรุณาบอกสิ่งที่ยังไม่เรียบร้อย", TOO_LONG: "ไม่เกิน 500 ตัวอักษร" },
  photoIds: { MAX_ITEMS: "แนบได้สูงสุด 5 รูป", INVALID: "มีรูปที่อัปโหลดไม่สำเร็จ ลองใหม่หรือลบรูปนั้น" },
};

/** S04 follow (#23). */
export const followFieldMessages: FieldMessages = {
  note: { TOO_LONG: "ไม่เกิน 500 ตัวอักษร" },
  photoIds: { MAX_ITEMS: "แนบได้สูงสุด 5 รูป", INVALID: "มีรูปที่อัปโหลดไม่สำเร็จ ลองใหม่หรือลบรูปนั้น" },
};

/** Hand-over dialog (#24, `_common.md` §7). */
/** #37 อัปเดตความคืบหน้า (CR-059). */
export const progressFieldMessages: FieldMessages = {
  note: { REQUIRED: "กรุณาเขียนความคืบหน้า", TOO_LONG: "ไม่เกิน 500 ตัวอักษร" },
  photoIds: { MAX_ITEMS: "แนบได้สูงสุด 5 รูป", INVALID: "มีรูปที่อัปโหลดไม่สำเร็จ ลองใหม่หรือลบรูปนั้น" },
};

/** #44 ปิดงานทีม (CR-079). */
export const teamCloseFieldMessages: FieldMessages = {
  note: { REQUIRED: "กรุณาบอกสิ่งที่ทีมทำ", TOO_LONG: "ไม่เกิน 500 ตัวอักษร" },
  photoIds: { MIN_ITEMS: "แนบรูปหลังทำอย่างน้อย 1 รูป", MAX_ITEMS: "แนบได้สูงสุด 5 รูป", INVALID: "มีรูปที่อัปโหลดไม่สำเร็จ ลองใหม่หรือลบรูปนั้น" },
};

export const handoverFieldMessages: FieldMessages = {
  reason: { REQUIRED: "กรุณาใส่เหตุผล", TOO_LONG: "ไม่เกิน 500 ตัวอักษร" },
};

/** S18 contractor form. */
export const contractorFieldMessages: FieldMessages = {
  name: { REQUIRED: "กรุณากรอกชื่อร้าน / บริษัท", TOO_LONG: "ไม่เกิน 100 ตัวอักษร" },
  typeIds: { MIN_ITEMS: "เลือกประเภทอย่างน้อย 1 ประเภท", INVALID: "เลือกประเภทอย่างน้อย 1 ประเภท" },
  contactName: { TOO_LONG: "ไม่เกิน 100 ตัวอักษร" },
  phone: { TOO_LONG: "ไม่เกิน 30 ตัวอักษร" },
  note: { TOO_LONG: "ไม่เกิน 500 ตัวอักษร" },
};

/** S29 asset dialog (CR-016). A point outside the plan comes back as `x` / `z` INVALID. */
export const assetFieldMessages: FieldMessages = {
  code: { REQUIRED: "กรุณาใส่รหัสอุปกรณ์", TOO_LONG: "ไม่เกิน 50 ตัวอักษร", INVALID: "ใช้ได้เฉพาะตัวอักษร ตัวเลข - และ _" },
  name: { REQUIRED: "กรุณาใส่ชื่ออุปกรณ์", TOO_LONG: "ไม่เกิน 100 ตัวอักษร" },
  roomId: { REQUIRED: "เลือกห้อง", INVALID: "เลือกห้อง" },
  assetTypeId: { REQUIRED: "เลือกประเภท", INVALID: "เลือกประเภท" },
  x: { INVALID: "วางในห้องเท่านั้น", REQUIRED: "วางในห้องเท่านั้น" },
  z: { INVALID: "วางในห้องเท่านั้น", REQUIRED: "วางในห้องเท่านั้น" },
};
