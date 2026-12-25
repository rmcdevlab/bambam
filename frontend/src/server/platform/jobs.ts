import "server-only";
import { pool } from "./db";
import { query,rows,type Row } from "./query";
import { config } from "./config";
import { deleteOldEmails,expireStaleEmails,kickEmails,startMailer } from "./mailer";
import { deleteStored, deleteStoredVideo } from "../repair/photo-store";
import { notifyAssessReminder,notifyTicket } from "../repair/notify";
import { cancelOnClose } from "../repair/transfers";
import { runSlaDigest } from "../repair/sla";
import { runDateReminder } from "../repair/date-reminder";
import { holidays } from "./holidays";
import { runHolidaySync } from "./holiday-sync";
import { addWorkingHours,bangkokDay,isWorkingDay,responseDueAt,RESPONSE_SLA_HOURS } from "@/lib/working-calendar";
/** CR-072 (2): how long a ticket may wait for เริ่มดำเนินการ before its Admin ผู้ดูแล is reminded (CR-077: and between
 * reminders). CR-095: working hours — this clock-hour figure only narrows the query; `lib/working-calendar.ts` decides. */
const ASSESS_REMIND_MS=RESPONSE_SLA_HOURS*3600_000;
const globalJobs=globalThis as typeof globalThis & {bambamJobs?:ReturnType<typeof setInterval>};
/** `forceSlaDigest` / `forceDateReminder`: send that reminder now, whatever the hour or day (non-production maintenance call, e2e).
 * `forceHolidaySync`: run the ธปท. holiday import now (internal maintenance call). */
export async function maintenance({forceSlaDigest=false,forceDateReminder=false,forceHolidaySync=false}:{forceSlaDigest?:boolean;forceDateReminder?:boolean;forceHolidaySync?:boolean}={}) {
 const db=await pool().connect();let locked=false;
 try{
  locked=(await db.query("SELECT pg_try_advisory_lock(56004) AS locked")).rows[0].locked;
  if(!locked)return {skipped:true};
  // repair CR-095: the weekly ธปท. holiday import first, so this run's SLA rules see the fresh calendar. Its own
  // transaction; a failure is logged (and retried within 6 h) without stopping the rest.
  let holidaySync=null;
  try{holidaySync=await runHolidaySync(db,new Date(),forceHolidaySync);}catch{console.error(JSON.stringify({event:"holiday_sync_failed"}));}
  await db.query("BEGIN");
  let closed,reminded:Row[]=[];
  try{
   closed=await rows("repair.AutoCloseDueTickets",{now:new Date()},db);
   const events=await rows("repair.InsertAutoClosedEvents",{ticket_ids:closed.map(t=>t.id),now:new Date()},db);
   // CR-063: everyone on the ticket hears that it closed itself (no actor → nobody is left out).
   for(const e of events)await notifyTicket(db,e.ticket_id,null,[e.id]);
   // CR-065 (BR-F08B-2): a pending move ends with the job, without e-mail.
   await cancelOnClose(db,closed.map(t=>t.id));
   // CR-072 (2): tickets nobody started 24 h after reaching the queue → a reminder to their Admin ผู้ดูแล;
   // CR-077: again every 24 h until someone starts the job.
   // CR-095: SLA ขั้นรับเคส = 24 working hours from the report / hand-over; again every 24 working hours; never on a
   // non-working day.
   const now=new Date(),off=await holidays(db);
   reminded=isWorkingDay(bangkokDay(now),off)?(await rows("repair.DueAssessReminders",{due_before:new Date(now.getTime()-ASSESS_REMIND_MS)},db))
    .filter(t=>now>=responseDueAt(t.queued_at,off)&&(!t.assess_reminded_at||now>=addWorkingHours(new Date(t.assess_reminded_at),RESPONSE_SLA_HOURS,off))):[];
   for(const t of reminded)await notifyAssessReminder(db,t.id,now,responseDueAt(t.queued_at,off));
   if(reminded.length)await query("repair.MarkAssessReminded",{ids:reminded.map(t=>t.id),now:new Date()},db);
   await db.query("COMMIT");
  }
  catch(error){await db.query("ROLLBACK");throw error;}
  // CR-074: the daily SLA reminder (09:00 Bangkok, once a day). Its own transaction: a failure never undoes auto-close.
  let slaDigest=0;
  try{await db.query("BEGIN");slaDigest=await runSlaDigest(db,new Date(),forceSlaDigest);await db.query("COMMIT");}
  catch{await db.query("ROLLBACK");console.error(JSON.stringify({event:"sla_digest_failed"}));}
  // repair CR-093: the รอประเมินงาน reminder (Monday / Thursday 09:00 Bangkok). Its own transaction as well.
  let dateReminder=0;
  try{await db.query("BEGIN");dateReminder=await runDateReminder(db,new Date(),forceDateReminder);await db.query("COMMIT");}
  catch{await db.query("ROLLBACK");console.error(JSON.stringify({event:"date_reminder_failed"}));}
  if(closed.length||reminded.length||slaDigest||dateReminder)kickEmails();
  const expired=await query("platform.DeleteExpiredSessions",{},db);
  const orphaned=await rows("repair.DeleteUnattachedPhotos",{older_than:new Date(Date.now()-24*3600000)},db);
  for(const p of orphaned)await deleteStored(p as Parameters<typeof deleteStored>[0]); // CR-098: disk and / or CPAC BOX
  const orphanedVideos=await rows("repair.DeleteUnattachedVideos",{older_than:new Date(Date.now()-24*3600000)},db);
  for(const v of orphanedVideos)await deleteStoredVideo(v as Parameters<typeof deleteStoredVideo>[0]); // CR-099
  const expiredEmails=await expireStaleEmails(db);
  const deletedEmails=await deleteOldEmails(db); // CR-078: outbox retention (90 days)
  return {closed:closed.length,assessReminders:reminded.length,slaDigest,dateReminder,holidaySync,expiredSessions:expired.rowCount,orphanedPhotos:orphaned.length,orphanedVideos:orphanedVideos.length,expiredEmails,deletedEmails};
 }finally{if(locked)await db.query("SELECT pg_advisory_unlock(56004)");db.release();}
}
export function startJobs() {
 // CR-063: the e-mail sender runs in every instance that has SMTP configured, whatever schedules maintenance.
 startMailer();
 const {MAINTENANCE_SCHEDULER:mode,maintenanceIntervalMs}=config();
 if(mode==="external"||globalJobs.bambamJobs)return;
 let running=false;
 const tick=async()=>{if(running)return;running=true;try{await maintenance();}catch{console.error(JSON.stringify({event:"maintenance_failed"}));}finally{running=false;}};
 globalJobs.bambamJobs=setInterval(tick,maintenanceIntervalMs);globalJobs.bambamJobs.unref();void tick();
}
