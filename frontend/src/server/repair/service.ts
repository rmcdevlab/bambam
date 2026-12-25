import "server-only";
import { sendBackEnabled } from "./options";
import { randomUUID } from "node:crypto";
export { list } from "../platform/http";
import { list } from "../platform/http";
import { transaction } from "../platform/db";
import { config } from "../platform/config";
import { one,rows,query,ref,page,uuid,ids,text,nullable,invalid,fail,escapeLike,type Row,type DB } from "../platform/query";
import { requirePermission as permit } from "../platform/permissions";
import type { User } from "../platform/service";
import * as repo from "./repository";
import { notifyTicket } from "./notify";
import { kickEmails } from "../platform/mailer";
import { cancelOnClose } from "./transfers";
import { holidays } from "../platform/holidays";
import { nextWorkingDay } from "@/lib/working-calendar";
export const can=(u:User,p:string)=>u.permissions.includes(p);
const report=(u:User)=>permit(u.permissions,"repair.ticket.report");
export const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Bangkok",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
export const nil="00000000-0000-0000-0000-000000000000";

export async function visible(id:string,u:User,db?:DB) {
 const r=await one("repair.GetTicketAccess",{id,viewer_id:u.id},db,"TICKET_NOT_FOUND");
 if(r.reporter_id!==u.id&&!r.viewer_subscribed&&!can(u,"repair.ticket.view_all")&&!can(u,"repair.ticket.work"))fail("FORBIDDEN","forbidden");return r;
}
export async function getTicket(id:string,u:User) {await visible(id,u);return repo.detail(id,u);}
function filter(url:URL,u:User,mine=false,withStatus=true) {
 const p=url.searchParams,scope=p.get("scope")==="all"&&!mine;
 if(p.has("scope")&&!["all","mine"].includes(p.get("scope")!))invalid({scope:"INVALID"});
 if(p.has("relation")&&!["all","reported","following"].includes(p.get("relation")!))invalid({relation:"INVALID"});
 if(page(url).page>10000)invalid({page:"INVALID"});
 if(p.has("priority")&&!["critical","high","medium","low"].includes(p.get("priority")!))invalid({priority:"INVALID"});
 if(p.has("closedReason")&&!["confirmed","auto_closed","admin_closed","team_handled"].includes(p.get("closedReason")!))invalid({closedReason:"INVALID"});
 for(const key of ["createdFrom","createdTo"])if(p.has(key)&&(!/^\d{4}-\d{2}-\d{2}T/.test(p.get(key)!)||!Number.isFinite(Date.parse(p.get(key)!))))invalid({[key]:"INVALID"});
 if(scope)permit(u.permissions,"repair.ticket.view_all");if(mine)report(u);
 const statuses=withStatus?(p.get("status")??"").split(",").filter(Boolean):[],steps=withStatus?(p.get("step")??"").split(",").filter(Boolean):[];
 for(const s of statuses)if(!["in_progress","team_working","resolved","closed"].includes(s))invalid({status:"INVALID"});
 for(const s of steps)if(!["team_working","awaiting_assessment","awaiting_date","in_repair","reworking","awaiting_rating","closed"].includes(s))invalid({step:"INVALID"});
 // CR-079: `team=true` = team jobs, open (team_working) or closed by the team — the lead tab ทีมแก้เอง.
 if(p.has("team")&&!["true","false"].includes(p.get("team")!))invalid({team:"INVALID"});
 // CR-065: `transfer=to_me` = the S11 รอคุณรับ tab (open tickets moved to the caller, oldest move first).
 if(p.has("transfer")&&p.get("transfer")!=="to_me")invalid({transfer:"INVALID"});
 const toMe=p.get("transfer")==="to_me";if(toMe)permit(u.permissions,"repair.ticket.transfer");
 // CR-075: `adminOwner=me` = S11 งานที่ดูแล (tickets the caller looks after as owner / category Admin).
 // CR-099: or any Admin's id (แดชบอร์ด ผู้รับผิดชอบ → S11), for whoever sees every ticket.
 const owner=p.get("adminOwner");if(p.has("adminOwner")&&owner!=="me"){uuid(owner,"adminOwner");if(!scope)invalid({adminOwner:"INVALID"});}
 // CR-099 (แดชบอร์ด → S11): the dashboard's การแก้ไข / ประเภทช่าง and its เลยกำหนด / ใกล้ครบกำหนด (watch = both).
 for(const [key,allowed] of [["source",["technician","team"]],["workBy",["in_house","outside"]],["dueState",["overdue","soon","watch"]]] as const)if(p.has(key)&&!(allowed as readonly string[]).includes(p.get(key)!))invalid({[key]:"INVALID"});
 let sort=p.get("sort")??(toMe?"transferAt:asc":statuses.length===1&&statuses[0]==="closed"?"closedAt:desc":"updatedAt:desc");if(!["createdAt:asc","createdAt:desc","closedAt:desc","updatedAt:desc","transferAt:asc"].includes(sort))invalid({sort:"INVALID"});
 if(mine&&sort==="updatedAt:desc")sort="updatedAt:desc";
 return {...page(url),viewer_id:u.id,scope_all:scope,relation:p.get("relation")??"all",statuses,steps,closed_reason:p.get("closedReason"),team:p.get("team")==="true",q:p.get("q")?escapeLike(p.get("q")!):null,
 category_id:p.get("categoryId")?uuid(p.get("categoryId"),"categoryId"):null,building_ids:(p.get("buildingId")??"").split(",").filter(Boolean).map(id=>uuid(id,"buildingId")),floor_id:p.get("floorId")?uuid(p.get("floorId"),"floorId"):null,
 priority:p.get("priority"),created_from:p.get("createdFrom"),created_to:p.get("createdTo"),awaiting_first:!scope,sort,transfer_to:toMe?u.id:null,admin_owner:owner==="me"?u.id:owner?uuid(owner,"adminOwner"):null,
 source:p.get("source")??"",work_by:p.get("workBy")??"",due_state:p.get("dueState")??"",due_today:null as string|null,due_soon_to:null as string|null};
}
/** CR-099: เลยกำหนด / ใกล้ครบกำหนด need today and the next working day (holiday calendar, CR-095), as on the dashboard. */
async function dated<T extends {due_state:string;due_today:string|null;due_soon_to:string|null}>(f:T):Promise<T> {
 if(!f.due_state)return f;const day=today();return {...f,due_today:day,due_soon_to:nextWorkingDay(day,await holidays())};
}
export async function tickets(url:URL,u:User,mine=false) {
 const f=await dated(filter(url,u,mine)),rs=await rows(mine?"repair.ListMyTickets":"repair.ListTickets",f),count=await one("repair.CountTickets",f);
 const data=mine?rs.map(r=>({id:r.id,ticketNo:r.ticket_no,status:r.status,step:repo.step(r),closedReason:r.closed_reason,priority:r.priority,
 category:r.category_id?{...ref(r,"category"),icon:r.category_icon??"wrench"}:null,categoryOther:r.category_other,title:r.title,building:ref(r,"building"),floor:ref(r,"floor"),room:ref(r,"room"),locationDetail:r.location_detail,viewerRelation:r.is_reporter?"reporter":"subscriber",awaitingMyConfirmation:r.is_reporter&&r.status==="resolved",rating:r.rating,sendBackCount:r.send_back_count,expectedDoneOn:r.expected_done_on,assignee:repo.staff(r,"assignee"),autoCloseAt:r.auto_close_at,resolvedAt:r.resolved_at,updatedAt:r.updated_at})):await Promise.all(rs.map(r=>repo.summary(r,u)));
 // CR-083: S11 column `Admin ผู้ดูแล` (staff, like the contractor name) — one query for the page.
 if(!mine&&can(u,"repair.ticket.view_all")){const owners=await repo.ownerAdmins(rs.map(r=>r.id));for(const t of data as {id:string;ownerAdmin?:unknown}[])t.ownerAdmin=owners.get(t.id);}
 return list(data,f,Number(count.count));
}
export async function counts(url:URL,u:User) {
 const r=await one("repair.CountTicketsByStatus",await dated(filter(url,u,false,false)));return Object.fromEntries(Object.entries(r).map(([k,v])=>[k.replace(/_count$/,"").replace(/_([a-z])/g,(_,c)=>c.toUpperCase()),Number(v)]));
}
export async function attach(db:DB,id:string,u:User,photoIds:string[],kind:string,eventId:string|null) {
 if(!photoIds.length)return;
 const owned=await rows("repair.LockAttachablePhotos",{ids:photoIds,uploader_id:u.id,not_before:new Date(Date.now()-24*3600000)},db);
 if(owned.length!==photoIds.length)fail("PHOTO_NOT_FOUND");
 await query("repair.MarkPhotosAttached",{ids:photoIds},db);await query("repair.InsertTicketPhotos",{photo_ids:photoIds,ticket_id:id,kind,event_id:eventId},db);
}
/** CR-099: one clip (#66) with the submission — the uploader's, not attached yet, at most 24 h old. */
export async function attachVideo(db:DB,id:string,u:User,videoId:string|null,kind:string,eventId:string|null) {
 if(!videoId)return;
 const owned=await rows("repair.LockAttachableVideo",{id:videoId,uploader_id:u.id,not_before:new Date(Date.now()-24*3600000)},db);
 if(!owned.length)fail("VIDEO_NOT_FOUND");
 await query("repair.MarkVideoAttached",{id:videoId},db);await query("repair.InsertTicketVideo",{video_id:videoId,ticket_id:id,kind,event_id:eventId},db);
}
/** CR-099: the optional `videoId` of a request body (null / absent = no clip). */
export const clip=(value:unknown,field="videoId")=>value==null||value===""?null:uuid(value,field);
// CR-063: the events each transaction adds, so its e-mails go out once per action (not once per event).
const added=new WeakMap<object,string[]>();
export async function event(db:DB,id:string,u:User,type:string,note:string|null=null,data:Row={},photos:string[]=[],kind:string|null=null,at=new Date(),videoId:string|null=null) {
 const eventId=randomUUID();await query("repair.InsertTicketEvent",{id:eventId,ticket_id:id,type,actor_id:u.id,note,data:JSON.stringify(data),created_at:at},db);
 if(kind){await attach(db,id,u,photos,kind,eventId);await attachVideo(db,id,u,videoId,kind,eventId);}
 added.set(db,[...(added.get(db)??[]),eventId]);
}
/** Queues this transaction's e-mails (CR-063); call last inside the transaction. */
export async function mail(db:DB,id:string,u:User) {const ids=added.get(db)??[];added.delete(db);await notifyTicket(db,id,u.id,ids);}

// CR-064: who does the work - ช่างของบริษัท (+ ช่างผู้รับผิดชอบ), ช่างภายนอก (+ the shop) or จัดหาผ่าน CPO (nobody named yet).
const WORK_BY=["in_house","contractor","cpo"];
type Repairer={workBy:string;contractorId:string|null;assigneeId:string|null};
async function repairerOf(b:Row,db:DB):Promise<Repairer> {
 const workBy=b.workBy;if(!WORK_BY.includes(workBy))invalid({workBy:workBy?"INVALID":"REQUIRED"});
 const contractorId=workBy==="contractor"?uuid(b.contractorId,"contractorId"):null,assigneeId=workBy==="in_house"?uuid(b.assigneeId,"assigneeId"):null;
 if(contractorId&&!Object.values(await one("repair.ActiveContractorExists",{id:contractorId},db))[0])fail("CONTRACTOR_NOT_FOUND");
 if(assigneeId&&!Object.values(await one("repair.IsTechnician",{id:assigneeId},db))[0])fail("ASSIGNEE_INVALID");
 return {workBy,contractorId,assigneeId};
}
const current=(t:Row):Repairer=>({workBy:t.work_by,contractorId:t.contractor_id??null,assigneeId:t.assignee_id??null});
const same=(a:Repairer,b:Repairer)=>a.workBy===b.workBy&&a.contractorId===b.contractorId&&a.assigneeId===b.assigneeId;
/** One side of a repairer_changed event, with names as they are now (history keeps them if renamed later). */
async function snapshot(r:Repairer,db:DB) {
 const n=await one("repair.RepairerNames",{contractor_id:r.contractorId,assignee_id:r.assigneeId},db);
 return {workBy:r.workBy,...(r.contractorId?{contractor:{id:r.contractorId,name:n.contractor_name}}:{}),...(r.assigneeId?{assignee:{id:r.assigneeId,name:n.assignee_name}}:{})};
}
// CR-062: the cost recorded with the result - GA / CAPEX need the amount in baht (> 0, 2 decimals), CAPEX the PO number.
function costOf(b:Row) {
 const type=b.costType;if(!["ga","capex","none"].includes(type))invalid({costType:type?"INVALID":"REQUIRED"});
 let budget:string|null=null;
 if(type!=="none"){
  const v=b.costBudget;if(v==null||v==="")invalid({costBudget:"REQUIRED"});
  const n=typeof v==="number"?v:typeof v==="string"&&/^\d+(\.\d{1,2})?$/.test(v.trim())?Number(v):NaN;
  if(!Number.isFinite(n)||n<=0||n>=1e12||Math.abs(n*100-Math.round(n*100))>1e-6)invalid({costBudget:"INVALID"});
  budget=n.toFixed(2);
 }
 return {type:type as string,budget,poNo:type==="capex"?text(b.costPoNo,"costPoNo",30,true):null};
}
const normalize=(s:string)=>s.trim().replace(/\s+/g," ").toLowerCase();
export async function duplicates(u:User,b:Row,db?:DB) {
 permit(u.permissions,"repair.ticket.report","repair.ticket.team_handle");
 return rows("repair.ListDuplicateTickets",{category_id:uuid(b.categoryId,"categoryId"),floor_id:uuid(b.floorId,"floorId"),room_id:uuid(b.roomId,"roomId"),spot:normalize(text(b.locationDetail,"locationDetail",100)),max_rows:10},db);
}
export async function create(u:User,b:Row) {
 const team=b.teamHandled;
 if(!team)report(u);
 if(team&&!can(u,"repair.ticket.team_handle"))fail("TEAM_HANDLED_NOT_ALLOWED","forbidden");
 const categoryId=uuid(b.categoryId,"categoryId"),floorId=uuid(b.floorId,"floorId"),buildingId=uuid(b.buildingId,"buildingId"),roomId=uuid(b.roomId,"roomId");
 const symptoms=ids(b.symptomIds,"symptomIds"),photos=ids(b.photoIds,"photoIds",0,5),symptomOther=text(b.symptomOther,"symptomOther",100),categoryOther=text(b.categoryOther,"categoryOther",100),location=text(b.locationDetail,"locationDetail",100),details=text(b.details,"details",500),assetCode=text(b.assetCode,"assetCode",50);
 if(!symptoms.length&&!symptomOther)invalid({symptomIds:"MIN_ITEMS"});
 // CR-079: `mode: "open"` opens the team job to close later (no note / after photos yet); `close` (default) = the F04 record.
 const mode=team?team.mode??"close":null;if(team&&mode!=="open"&&mode!=="close")invalid({"teamHandled.mode":"INVALID"});
 const closing=mode==="close",opening=mode==="open";
 if(opening&&((team.note!=null&&team.note!=="")||(Array.isArray(team.photoIds)&&team.photoIds.length)))invalid({"teamHandled.mode":"OPEN_HAS_RESULT"});
 const teamPhotos=closing?ids(team.photoIds,"teamHandled.photoIds",0,5):[],teamNote=closing?text(team.note,"teamHandled.note",500,true):"";
 if(opening&&team.videoId!=null)invalid({"teamHandled.mode":"OPEN_HAS_RESULT"});
 const video=clip(b.videoId),teamVideo=closing?clip(team.videoId,"teamHandled.videoId"):null;if(video&&video===teamVideo)invalid({"teamHandled.videoId":"INVALID"});
 // CR-100: photos or a clip (or both) - at least one of the two, for the report and for a team result closed now.
 if(!photos.length&&!video)invalid({photoIds:"MIN_ITEMS"});if(closing&&!teamPhotos.length&&!teamVideo)invalid({"teamHandled.photoIds":"MIN_ITEMS"});
 if(teamPhotos.some(id=>photos.includes(id)))invalid({"teamHandled.photoIds":"INVALID"});
 const id=randomUUID();
 await transaction(async db=>{added.delete(db);
  const cat=await one("repair.LockActiveCategory",{id:categoryId},db,"MASTER_DATA_CHANGED");
  if(categoryOther&&!cat.is_other)invalid({categoryOther:"NOT_ALLOWED"});
  for(const [name,args]of [["repair.ActiveFloorInBuilding",{floor_id:floorId,building_id:buildingId}],["repair.ActiveRoomOnFloor",{room_id:roomId,floor_id:floorId}]] as const){if(!Object.values(await one(name,args,db))[0])fail("MASTER_DATA_CHANGED");}
  // CR-084: a spot whose place the reporter types (พื้นที่ภายนอกอาคาร → อื่น ๆ) needs บอกจุดเพิ่มเติม.
  if(!location&&(await one("repair.RoomIsOther",{id:roomId},db)).is_other)invalid({locationDetail:"REQUIRED"});
  if(!cat.is_other&&!Object.values(await one("repair.CategoryUsedInBuilding",{category_id:categoryId,building_id:buildingId},db))[0])fail("CATEGORY_NOT_FOR_BUILDING");
  const priorities=await rows("repair.ActiveSymptomPriorities",{category_id:categoryId,ids:symptoms},db);if(priorities.length!==symptoms.length)fail("MASTER_DATA_CHANGED");
  await query("repair.LockDuplicateKey",{key:`${categoryId}:${floorId}:${roomId}`},db);
  const matches=(await duplicates(u,b,db)).filter(r=>r.blocks_report);
  const own=matches.find(m=>m.reporter_id===u.id&&m.status==="resolved");if(own)fail("OWN_TICKET_AWAITING_RATING","conflict",{ticketId:own.id});
  if(matches.length)fail("DUPLICATE_FOUND","conflict",{tickets:await Promise.all(matches.map(async m=>({...await repo.summary(await one("repair.GetTicket",{id:m.id,viewer_id:u.id},db),u,db),subscriberCount:0,blocksReport:true})))});
  const fmt=await one("repair.GetSettings",{},db),year=Number(today().slice(0,4)),counter=await one("repair.NextTicketCounter",{year},db);
  const ticketNo=`${fmt.ticket_prefix}-${fmt.ticket_year_format==="be"?year+543:year}-${String(counter.last_no).padStart(fmt.ticket_digits,"0")}`;
  const rank=["critical","high","medium","low"],priority=priorities.length?priorities.map(p=>p.priority).sort((a,b)=>rank.indexOf(a)-rank.indexOf(b))[0]:cat.default_priority;
  const assets=assetCode?await rows("repair.ActiveAssetIDByCode",{code:assetCode},db):[];
  await query("repair.InsertTicket",{id,ticket_no:ticketNo,status:closing?"closed":opening?"team_working":"in_progress",closed_reason:closing?"team_handled":null,closed_at:closing?new Date():null,priority,priority_source:priorities.length?"symptom":"category",category_id:categoryId,category_other:nullable(categoryOther),symptom_other:nullable(symptomOther),building_id:buildingId,floor_id:floorId,room_id:roomId,location_detail:nullable(location),details:nullable(details),asset_code:nullable(assetCode),asset_id:assets[0]?.id??null,reporter_id:u.id,created_at:new Date()},db);
  await query("repair.InsertTicketSymptoms",{ticket_id:id,symptom_ids:symptoms},db);
  await event(db,id,u,"created");await attach(db,id,u,photos,"report",null);await attachVideo(db,id,u,video,"report",null);
  if(closing)await event(db,id,u,"team_handled",teamNote,{},teamPhotos,"team",new Date(),teamVideo);
  await mail(db,id,u);
 });kickEmails();return repo.detail(id,u);
}
export async function action(id:string,action:string,u:User,b:Row) {
 if((action==="assess"||action==="resolve"||action==="repairer")&&!can(u,"repair.ticket.work"))fail("NOT_TECHNICIAN","forbidden");
 if(action==="follow")report(u);
 if(action==="close")permit(u.permissions,"repair.ticket.close_any");
 if(action==="progress")permit(u.permissions,"repair.ticket.update_progress");
 if(action==="handover"||action==="team-close")permit(u.permissions,"repair.ticket.handover_any","repair.ticket.team_handle");
 await transaction(async db=>{added.delete(db);
  const t=await one("repair.LockTicket",{id},db,"TICKET_NOT_FOUND"),now=new Date();
  if(action==="handover"){
   // CR-079: also while the team job is still open (team_working).
   if(t.status!=="team_working"&&(t.status!=="closed"||t.closed_reason!=="team_handled"))fail("NOT_TEAM_HANDLED");
   if(!can(u,"repair.ticket.handover_any")&&!(t.reporter_id===u.id&&can(u,"repair.ticket.team_handle")))fail("FORBIDDEN","forbidden");
   const reason=text(b.reason,"reason",500,true);await query("repair.HandOverTicket",{id,now},db);await event(db,id,u,"handed_over",reason);await mail(db,id,u);return;
  }
  if(t.status==="closed")fail("TICKET_CLOSED","conflict");
  if(action==="team-close"){
   // CR-079: the lead who opened the team job (or an Admin - same people as F05) closes it: what the team did + 1-5 after photos (BR-F04-2).
   if(t.status!=="team_working")fail("NOT_TEAM_WORKING","conflict");
   if(!can(u,"repair.ticket.handover_any")&&!(t.reporter_id===u.id&&can(u,"repair.ticket.team_handle")))fail("FORBIDDEN","forbidden");
   const note=text(b.note,"note",500,true),photos=ids(b.photoIds,"photoIds",1,5);
   await query("repair.TeamCloseTicket",{id,now},db);await event(db,id,u,"team_handled",note,{},photos,"team",now,clip(b.videoId));await mail(db,id,u);return;
  }
  const state=(want:string)=>{if(t.status!==want)fail("INVALID_STATE","conflict");};
  if((action==="assess"||action==="resolve"||action==="repairer")&&!can(u,"repair.ticket.work"))fail("NOT_TECHNICIAN","forbidden");
  // CR-083: only the job's Admin ผู้ดูแล (or Superadmin; anyone while the job has none) starts / dates / re-assigns / resolves it.
  if((action==="assess"||action==="resolve"||action==="repairer")&&!repo.looksAfter(u,repo.ownerAdminOf(await rows("repair.TicketAdminOwners",{ticket_id:id},db))))fail("NOT_ADMIN_OWNER","forbidden");
  if(action==="assess"){
   state("in_progress");
   // CR-072 (4): the first assessment may start without a date (`expectedDoneOn` null + `undatedReason`); once started
   // without one, the next assessment must give the date (DATE_REQUIRED), and a dated job never goes back to undated.
   const undated=b.expectedDoneOn==null&&!t.work_by;
   if(b.expectedDoneOn==null&&t.work_by)invalid({expectedDoneOn:t.expected_done_on?"REQUIRED":"DATE_REQUIRED"});
   const undatedReason=undated?text(b.undatedReason,"undatedReason",200,true):null;
   const date=undated?null:text(b.expectedDoneOn,"expectedDoneOn",10,true);
   if(date!==null){if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)invalid({expectedDoneOn:"INVALID"});if(date<today())invalid({expectedDoneOn:"PAST"});}
   const workBy=b.workBy;if(!WORK_BY.includes(workBy))invalid({workBy:workBy?"INVALID":"REQUIRED"});
   const reason=text(b.reason,"reason",100);if(t.expected_done_on&&t.send_back_count===0&&date!==t.expected_done_on&&!reason)invalid({reason:"REQUIRED"});
   const r=await repairerOf(b,db);
   // CR-064: a new repairer on an assessed job is its own timeline event (the same one #38 writes).
   const changed=!!t.work_by&&!same(current(t),r),from=changed?await snapshot(current(t),db):null;
   await query("repair.AssessTicket",{id,technician_id:u.id,expected_done_on:date,work_by:r.workBy,contractor_id:r.contractorId,assignee_id:r.assigneeId,now},db);
   await event(db,id,u,t.work_by?"assessment_changed":"assessed",null,{expectedDoneOn:date,workBy:r.workBy,...(undatedReason?{undatedReason}:{}),...(t.expected_done_on&&reason?{reason}:{}),...(changed?{repairerChanged:true}:{})},[],null,now);
   if(changed)await event(db,id,u,"repairer_changed",null,{fromRepairer:from,toRepairer:await snapshot(r,db)},[],null,new Date(now.getTime()+1));
  }else if(action==="repairer"){
   // CR-064 (#38): change who does the work without touching the date - e.g. CPO found a shop, or another technician takes over.
   state("in_progress");if(!t.work_by)fail("INVALID_STATE","conflict");if(!t.expected_done_on)fail("DATE_REQUIRED","conflict"); // CR-072
   const r=await repairerOf(b,db),reason=text(b.reason,"reason",200);
   if(same(current(t),r))invalid({workBy:"UNCHANGED"});
   const from=await snapshot(current(t),db);
   await query("repair.ChangeRepairer",{id,work_by:r.workBy,contractor_id:r.contractorId,assignee_id:r.assigneeId,now},db);
   await event(db,id,u,"repairer_changed",nullable(reason),{fromRepairer:from,toRepairer:await snapshot(r,db)});
  }else if(action==="resolve"){
   state("in_progress");if(!t.work_by)fail("ASSESSMENT_REQUIRED");if(!t.expected_done_on)fail("DATE_REQUIRED"); // CR-072
   if(t.work_by==="cpo")fail("REPAIRER_REQUIRED"); // CR-064: name the real repairer first
   const note=text(b.note,"note",500,true),photos=ids(b.photoIds,"photoIds",1,5),rating=t.work_by==="contractor"?b.contractorRating??null:null;
   if(t.work_by==="contractor"&&!t.contractor_rating&&rating==null)invalid({contractorRating:"REQUIRED"});if(rating!=null&&(!Number.isInteger(rating)||rating<1||rating>5))invalid({contractorRating:"INVALID"});
   const comment=nullable(text(b.contractorRatingComment,"contractorRatingComment",500)),cost=costOf(b);
   await query("repair.ResolveTicket",{id,technician_id:u.id,note,contractor_rating:rating,contractor_rating_comment:comment,cost_type:cost.type,cost_budget:cost.budget,cost_po_no:cost.poNo,now,auto_close_at:new Date(Date.now()+config().repairAutoCloseMs)},db);
   await event(db,id,u,"resolved",note,{},photos,"result",new Date(),clip(b.videoId));
  }else if(action==="confirm"||action==="send-back"){
   if(t.reporter_id!==u.id)fail("NOT_REPORTER","forbidden");state("resolved");
   if(action==="confirm"){
    if(b.rating==null)invalid({rating:"REQUIRED"});if(!Number.isInteger(b.rating)||b.rating<1||b.rating>5)invalid({rating:"INVALID"});const comment=text(b.comment,"comment",500);
    await query("repair.ConfirmTicket",{id,rating:b.rating,rating_comment:nullable(comment),now},db);await event(db,id,u,"confirmed",nullable(comment),{rating:b.rating},[],null,now);await cancelOnClose(db,[id],now);
   }else{if(!(await sendBackEnabled(db)))fail("SEND_BACK_DISABLED","conflict"); // CR-066
    const reason=text(b.reason,"reason",500,true);await query("repair.SendBackTicket",{id,now},db);await event(db,id,u,"sent_back",reason,{},ids(b.photoIds,"photoIds",0,5),"send_back",new Date(),clip(b.videoId));}
  }else if(action==="progress"){
   // CR-059: a progress update (message 1–500 + 0–5 photos) while the job is in repair or reworking — after เริ่มดำเนินการ, before the result.
   await visible(id,u,db);state("in_progress");if(!t.work_by)fail("INVALID_STATE","conflict");if(!t.expected_done_on)fail("DATE_REQUIRED","conflict"); // CR-072
   const note=text(b.note,"note",500,true),photos=ids(b.photoIds,"photoIds",0,5);
   await query("repair.TouchTicket",{id,now},db);await event(db,id,u,"progress_updated",note,{},photos,"progress",new Date(),clip(b.videoId));
  }else if(action==="close"){
   permit(u.permissions,"repair.ticket.close_any");const reason=text(b.reason,"reason",500,true);await query("repair.AdminCloseTicket",{id,now},db);await event(db,id,u,"admin_closed",reason,{},[],null,now);await cancelOnClose(db,[id],now);
  }else if(action==="follow"){
   report(u);if(t.reporter_id===u.id)fail("ALREADY_FOLLOWING","conflict");const inserted=await query("repair.InsertSubscriber",{ticket_id:id,user_id:u.id,now},db);if(!inserted.rowCount)fail("ALREADY_FOLLOWING","conflict");await event(db,id,u,"subscribed",nullable(text(b.note,"note",500)),{},ids(b.photoIds,"photoIds",0,5),"follow",new Date(),clip(b.videoId));
  }else fail("NOT_FOUND","not_found");
  await mail(db,id,u);
 });kickEmails();return getTicket(id,u);
}

export const categories=repo.categories;
export const buildings=repo.buildings;
export async function recentPlaces(u:User) {
 return (await rows("repair.ListRecentPlaces",{reporter_id:u.id})).map(r=>({building:ref(r,"building"),floor:ref(r,"floor"),room:ref(r,"room"),locationDetail:r.location_detail,lastReportedAt:r.last_reported_at}));
}
export async function technicians(u:User) {
 if(!can(u,"repair.ticket.work"))fail("NOT_TECHNICIAN","forbidden");
 return (await rows("repair.ListTechnicians")).map(r=>({id:r.id,name:r.name,roleName:r.role_name}));
}
export async function duplicateSummaries(u:User,b:Row) {
 return Promise.all((await duplicates(u,b)).map(async r=>{
  const raw=await one("repair.GetTicket",{id:r.id,viewer_id:u.id});
  return {...await repo.summary(raw,u),subscriberCount:Number(raw.subscriber_count),blocksReport:r.blocks_report};
 }));
}
