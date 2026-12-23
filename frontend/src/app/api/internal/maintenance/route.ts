import { NextResponse } from "next/server";
import { endpoint,live } from "@/server/platform/http";
import { config } from "@/server/platform/config";
import { equal } from "@/server/platform/crypto";
import { maintenance } from "@/server/platform/jobs";
export const POST=live(endpoint(async request=>{
 const secret=process.env.MAINTENANCE_JOB_SECRET??config().APP_SESSION_SECRET;
 if(!equal(request.headers.get("authorization")??"",`Bearer ${secret}`))return NextResponse.json({error:{code:"UNAUTHENTICATED",message:"not authorized"}},{status:401});
 // repair CR-074: `?sla_digest=force` sends the SLA reminder now (outside production only, for tests).
 const force=request.nextUrl.searchParams.get("sla_digest")==="force"&&config().APP_ENV!=="production";
 // repair CR-093: `?date_reminder=force` sends the รอประเมินงาน reminder now (outside production only, for tests).
 const forceDate=request.nextUrl.searchParams.get("date_reminder")==="force"&&config().APP_ENV!=="production";
 // repair CR-095: `?holiday_sync=force` runs the ธปท. holiday import now (any environment; it only reads ธปท.).
 const forceHoliday=request.nextUrl.searchParams.get("holiday_sync")==="force";
 return NextResponse.json({data:await maintenance({forceSlaDigest:force,forceDateReminder:forceDate,forceHolidaySync:forceHoliday})});
}));
