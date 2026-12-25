import { appPath } from "@/lib/app-path";
import "server-only";
import { sendBackEnabled } from "./options";
import { rows, one, ref, camel, type Row, type DB } from "../platform/query";
import type { User } from "../platform/service";
import { cachedHolidays } from "../platform/holidays";
import { bangkokDay, responseDueAt, workingDaysAfter } from "@/lib/working-calendar";
export const photo = (id:string)=>({id,thumbUrl:appPath(`/api/v1/repair/photos/${id}?size=thumb`),url:appPath(`/api/v1/repair/photos/${id}?size=full`)});
/** CR-099: a clip as the API shows it (#66 answer, ticket detail). */
export const video = (r:{id:string;duration_ms:number|string;size_bytes:number|string})=>({id:r.id,url:appPath(`/api/v1/repair/videos/${r.id}`),durationSec:Math.round(Number(r.duration_ms)/100)/10,sizeBytes:Number(r.size_bytes)});
export const staff=(r:Row,p:string)=>r[`${p}_id`]?{...ref(r,p),roleName:r[`${p}_role_name`]}:null;
export const person=(r:Row,p:string)=>r[`${p}_id`]?{...ref(r,p),department:r[`${p}_department`]??null}:null;
// CR-072: "awaiting assessment" = nobody started the job (no repairer chosen), not "no date" — a job may start without one.
// CR-081: started without an expected date → awaiting_date (รอประเมินงาน) until the technician sets one.
export function step(r:Row) {return r.status==="closed"?"closed":r.status==="resolved"?"awaiting_rating":r.status==="team_working"?"team_working":!r.work_by?"awaiting_assessment":!r.expected_done_on?"awaiting_date":r.send_back_count>0?"reworking":"in_repair";}
/** CR-065 `Admin ผู้ดูแล` from TicketAdminOwners rows: the owner Admin → the category's Admins → every Admin (nobody set). */
export function ownerAdminOf(owners:Row[]) {
 const pick=(kind:string)=>owners.filter(o=>o.kind===kind).map(o=>({id:o.id,name:o.name,department:o.department??null}));
 const own=pick("owner"),cat=pick("category");
 return own.length?{kind:"owner",admins:own}:cat.length?{kind:"category",admins:cat}:{kind:"all",admins:[]};
}
/** CR-083: `Admin ผู้ดูแล` of many tickets at once (S11 rows). */
export async function ownerAdmins(ticketIds:string[],db?:DB) {
 const all=ticketIds.length?await rows("repair.TicketAdminOwnersForTickets",{ticket_ids:ticketIds},db):[];
 return new Map(ticketIds.map(id=>[id,ownerAdminOf(all.filter(o=>o.ticket_id===id))]));
}
/** CR-083: only the job's Admin ผู้ดูแล works it (start, date, repairer, result); Superadmin works every job, and a job
 * with nobody set (`all`) belongs to every Admin. */
export const looksAfter=(u:User,owner:{kind:string;admins:{id:string}[]})=>u.role==="super_admin"||owner.kind==="all"||owner.admins.some(a=>a.id===u.id);
/** CR-065: a pending move as the API shows it (`TicketSummary.pendingTransfer`). */
export const transferOf=(t:Row|undefined)=>t?{id:t.id,from:person(t,"from"),to:person(t,"to"),reason:t.reason,at:t.created_at}:null;
export async function summary(r:Row,u:User,db?:DB) {
 const symptoms=await rows("repair.ListSymptomsForTickets",{ticket_ids:[r.id]},db);
 // CR-065: staff only (view_all), like the contractor name.
 const pending=u.permissions.includes("repair.ticket.view_all")&&r.status!=="closed"?(await rows("repair.PendingTransfersForTickets",{ticket_ids:[r.id]},db))[0]:undefined;
 const photos=await rows("repair.FirstReportPhotos",{ticket_ids:[r.id]},db);
 const types=r.contractor_id?await rows("repair.ListTypesForContractors",{contractor_ids:[r.contractor_id]},db):[];
 // CR-095: SLA ขั้นรับเคส due (24 working hours from reaching the queue) while nobody has started; working days past T.
 const off=await cachedHolidays(),today=bangkokDay(new Date()),awaiting=r.status==="in_progress"&&!r.work_by;
 const responseDue=awaiting&&r.queued_at?responseDueAt(r.queued_at,off).toISOString():null;
 const daysLate=r.status==="in_progress"&&r.expected_done_on&&r.expected_done_on<today?Math.max(1,workingDaysAfter(r.expected_done_on,today,off)):null;
 return {id:r.id,ticketNo:r.ticket_no,status:r.status,step:step(r),closedReason:r.closed_reason,priority:r.priority,prioritySource:r.priority_source,
 category:r.category_id?{...ref(r,"category"),icon:r.category_icon??"wrench"}:null,categoryOther:r.category_other,symptoms:symptoms.map(s=>({id:s.id,name:s.name})),symptomOther:r.symptom_other,
 building:ref(r,"building"),floor:ref(r,"floor"),room:ref(r,"room"),locationDetail:r.location_detail,
 thumbUrl:photos[0]?photo(photos[0].photo_id).thumbUrl:null,reporter:person(r,"reporter"),technician:person(r,"holder"),
 viewerRelation:r.reporter_id===u.id?"reporter":r.viewer_subscribed?"subscriber":u.permissions.includes("repair.ticket.work")?"technician":"none",
 awaitingMyConfirmation:r.status==="resolved"&&r.reporter_id===u.id,expectedDoneOn:r.expected_done_on,workBy:r.work_by,
 contractor:u.permissions.includes("repair.ticket.view_all")?ref(r,"contractor"):null,contractorTypes:types.map(t=>t.name),assignee:staff(r,"assignee"),
 autoCloseAt:r.auto_close_at,sendBackCount:r.send_back_count,rating:r.rating,createdAt:r.created_at,responseDueAt:responseDue,daysLate,assessedAt:r.assessed_at,resolvedAt:r.resolved_at,closedAt:r.closed_at,updatedAt:r.updated_at,
 pendingTransfer:transferOf(pending)};
}
/** CR-065: transfer events are staff only; CR-066: only for people who can move jobs (`repair.ticket.transfer`, Admin / Superadmin). */
const TRANSFER_EVENTS=new Set(["transfer_requested","transfer_accepted","transfer_declined","transfer_cancelled","transfer_taken"]);
/** CR-064: contractor names stay staff-only (`view_all`, like `TicketSummary.contractor`) in repairer_changed too. */
function eventData(e:Row,u:User) {
 const d=e.data??{};
 if(e.type!=="repairer_changed"||u.permissions.includes("repair.ticket.view_all"))return d;
 const hide=(x:Row|undefined)=>{if(!x)return x;const rest={...x};delete rest.contractor;return rest;};
 return {...d,fromRepairer:hide(d.fromRepairer),toRepairer:hide(d.toRepairer)};
}
export async function detail(id:string,u:User,db?:DB) {
 const r=await one("repair.GetTicket",{id,viewer_id:u.id},db,"TICKET_NOT_FOUND");
 const s=await summary(r,u,db),photos=await rows("repair.ListTicketPhotos",{ticket_id:id},db),allEvents=await rows("repair.ListTicketEvents",{ticket_id:id},db);
 const byEvent=(eventId:string)=>photos.filter(p=>p.event_id===eventId).map(p=>photo(p.photo_id));
 // CR-099: at most one clip for the report and one per event.
 const clips=await rows("repair.ListTicketVideos",{ticket_id:id},db);
 const clipOf=(eventId:string|undefined|null,kind?:string)=>{const c=clips.find(v=>kind?v.kind===kind:eventId&&v.event_id===eventId);return c?video({id:c.video_id,duration_ms:c.duration_ms,size_bytes:c.size_bytes}):null;};
 const actions:string[]=[],blocked:Record<string,string>={},staff=u.permissions.includes("repair.ticket.view_all")||u.permissions.includes("repair.ticket.work");
 const events=u.permissions.includes("repair.ticket.transfer")?allEvents:allEvents.filter(e=>!TRANSFER_EVENTS.has(e.type));
 // CR-064: a CPO job (nobody named yet) records no result until the repairer is named; the repairer changes via #38.
 // CR-072: a job started without a date (DATE_REQUIRED) needs the date before anything but the assessment.
 // CR-083: the technician's steps (start / date, repairer, result) only for the job's Admin ผู้ดูแล (`looksAfter`).
 const ownerAdmin=staff?ownerAdminOf(await rows("repair.TicketAdminOwners",{ticket_id:id},db)):null;
 if(r.status==="in_progress"&&u.permissions.includes("repair.ticket.work")&&ownerAdmin&&!looksAfter(u,ownerAdmin))blocked.assess="NOT_ADMIN_OWNER";
 else if(r.status==="in_progress"&&u.permissions.includes("repair.ticket.work")){actions.push("assess");
  if(!r.work_by)blocked.resolve="ASSESSMENT_REQUIRED";else if(!r.expected_done_on)blocked.resolve="DATE_REQUIRED";else{actions.push("change_repairer");if(r.work_by==="cpo")blocked.resolve="REPAIRER_REQUIRED";else actions.push("resolve");}}
 // CR-059: progress updates while in repair or reworking (assessed, not yet resolved).
 if(r.status==="in_progress"&&r.expected_done_on&&u.permissions.includes("repair.ticket.update_progress"))actions.push("update_progress");
 if(r.status==="resolved"&&r.reporter_id===u.id){actions.push("confirm");if(await sendBackEnabled(db))actions.push("send_back");} // CR-066: the send-back switch
 if(r.status!=="closed"&&u.permissions.includes("repair.ticket.close_any"))actions.push("close");
 // CR-065 (F32): move (Admin, nothing pending) · accept / decline (the receiver) · cancel (the sender).
 const pending=r.status!=="closed"?(await rows("repair.PendingTransfersForTickets",{ticket_ids:[id]},db))[0]:undefined;
 // CR-079: an open team job (team_working) has no technician / Admin owner working it yet → nothing to move.
 if(r.status!=="closed"&&r.status!=="team_working"&&!pending&&u.permissions.includes("repair.ticket.transfer")){actions.push("transfer");
  // CR-084: โยกมาที่ตัวเอง — unless the caller already is the job's only Admin ผู้ดูแล.
  if(!(ownerAdmin?.admins.length===1&&ownerAdmin.admins[0].id===u.id))actions.push("take_transfer");}
 if(pending?.to_id===u.id)actions.push("accept_transfer","decline_transfer");
 if(pending?.from_id===u.id)actions.push("cancel_transfer");
 // F05 + CR-079: forward a team job (closed by the team, or still open) · close an open one (the lead who opened it, or Admin).
 const teamLead=u.permissions.includes("repair.ticket.handover_any")||(r.reporter_id===u.id&&u.permissions.includes("repair.ticket.team_handle"));
 if(teamLead&&r.status==="team_working")actions.push("team_close");
 if(teamLead&&(r.closed_reason==="team_handled"||r.status==="team_working"))actions.push("handover");
 return {...s,details:r.details,asset:r.linked_asset_code?{code:r.linked_asset_code,name:r.linked_asset_name}:null,
 photos:photos.filter(p=>p.kind==="report").map(p=>photo(p.photo_id)),video:clipOf(null,"report"),subscriberCount:Number(r.subscriber_count),ratingComment:r.rating_comment,
 result:r.result_note==null?null:{note:r.result_note,photos:byEvent(events.find(e=>e.type==="resolved")?.id),video:clipOf(events.find(e=>e.type==="resolved")?.id),by:person(r,"resolved_by"),at:r.resolved_at,
 contractorRating:u.permissions.includes("repair.ticket.view_all")?r.contractor_rating:null,contractorRatingComment:u.permissions.includes("repair.ticket.view_all")?r.contractor_rating_comment:null,
 // CR-062: staff only (technician / Admin), like the contractor rating.
 cost:staff&&r.cost_type?{type:r.cost_type,budget:r.cost_budget==null?null:Number(r.cost_budget),poNo:r.cost_po_no}:null},
 timeline:events.map(e=>({id:e.id,type:e.type,actor:person(e,"actor"),at:e.created_at,note:e.note,photos:byEvent(e.id),video:clipOf(e.id),data:eventData(e,u)})),allowedActions:actions,blockedActions:blocked,ownerAdmin};
}
export async function buildings() {
 const [b,f,r]=await Promise.all([rows("repair.ListActiveBuildings"),rows("repair.ListActiveFloors"),rows("repair.ListActiveRooms")]);
 return b.map(b=>({id:b.id,name:b.name,buildingType:ref(b,"building_type"),floors:f.filter(f=>f.building_id===b.id).map(f=>({id:f.id,name:f.name,level:f.level,rooms:r.filter(r=>r.floor_id===f.id).map(r=>({id:r.id,name:r.name,areaType:r.area_type,...(r.is_other?{isOther:true}:{})}))}))})); // CR-084 isOther
}
export async function categories() {
 const [cats,syms,links]=await Promise.all([rows("repair.ListActiveCategories"),rows("repair.ListActiveSymptoms"),rows("repair.ListCategoryBuildingTypes")]);
 return cats.filter(c=>c.is_other||syms.some(s=>s.category_id===c.id)).map(c=>({...camel(c),buildingTypeIds:links.filter(l=>l.category_id===c.id).map(l=>l.building_type_id),symptoms:syms.filter(s=>s.category_id===c.id).map(s=>({id:s.id,name:s.name,priority:s.priority}))}));
}
export async function contractor(r:Row,db?:DB) {
 const types=await rows("repair.ListTypesForContractors",{contractor_ids:[r.id]},db);
 return {...camel(r),types:types.map(t=>({id:t.id,name:t.name})),avgRating:Number(r.rated_count)>0?Number(r.avg_rating):null};
}
