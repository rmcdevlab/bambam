import "server-only";
import { mkdir,writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { NextResponse, type NextRequest } from "next/server";
import type { User } from "../platform/service";
import { one,query,fail } from "../platform/query";
import { config } from "../platform/config";
import { boxUpload,BoxError,storageFailure } from "../platform/cpacbox";
import { deleteFile,deleteStored,filePath,readStored,StoredFileMissing,type StoredPhoto } from "./photo-store";
import { visible } from "./service";
import { photo } from "./repository";
export async function upload(request:NextRequest,u:User) {
 const length=Number(request.headers.get("content-length"));if(length>11*1024*1024)fail("PHOTO_TOO_LARGE","invalid");
 const reader=request.body?.getReader();if(!reader)fail("PHOTO_TYPE_NOT_ALLOWED","invalid");
 const chunks:Uint8Array[]=[];let size=0;
 try {for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>11*1024*1024)fail("PHOTO_TOO_LARGE","invalid");chunks.push(value);}}finally{await reader.cancel();}
 const form=await new Response(new Uint8Array(Buffer.concat(chunks)),{headers:{"Content-Type":request.headers.get("content-type")??""}}).formData(),file=form.get("file");if(!(file instanceof File))fail("PHOTO_TYPE_NOT_ALLOWED","invalid");
 if(file.size>10*1024*1024)fail("PHOTO_TOO_LARGE","invalid");const data=Buffer.from(await file.arrayBuffer());
 const heic=data.length>12&&data.toString("ascii",4,8)==="ftyp"&&/heic|heix|hevc|hevx/.test(data.toString("ascii",8,24));
 let format="",thumb:Buffer|undefined;
 if(heic)format="heic";else{
  try{const metadata=await sharp(data,{limitInputPixels:50_000_000}).metadata();format=metadata.format??"";
   if(!["jpeg","png","webp"].includes(format))fail("PHOTO_TYPE_NOT_ALLOWED","invalid");
   thumb=await sharp(data,{limitInputPixels:50_000_000}).resize({width:480,height:480,fit:"inside",withoutEnlargement:true}).jpeg({quality:75}).toBuffer();
  }catch{fail("PHOTO_TYPE_NOT_ALLOWED","invalid");}
 }
 const id=randomUUID(),ext=format==="jpeg"?"jpg":format,contentType=`image/${format}`,thumbType=thumb?"image/jpeg":contentType;
 const row={id,uploader_id:u.id,content_type:contentType,size_bytes:data.length,thumb_content_type:thumbType};
 // repair CR-098: FILE_STORAGE=cpacbox → CPAC BOX (full + our own thumbnail as two files; HEIC = one file for both).
 if(config().FILE_STORAGE==="cpacbox"){
  const uploaded:string[]=[];
  try{
   const full=await boxUpload(data,`${id}.${ext}`,contentType);uploaded.push(full.id);
   const small=thumb?await boxUpload(thumb,`${id}_thumb.jpg`,"image/jpeg"):full;if(thumb)uploaded.push(small.id);
   await query("repair.InsertPhoto",{...row,storage:"cpacbox",storage_key:null,thumb_key:null,box_file_id:full.id,box_thumb_id:small.id});
  }catch(error){
   await deleteStored({storage_key:null,thumb_key:null,box_file_id:uploaded[0]??null,box_thumb_id:uploaded[1]??null});
   if(error instanceof BoxError)storageFailure(error,"cpacbox_upload_failed","PHOTO_STORAGE_FAILED");
   throw error;
  }
  return photo(id);
 }
 const dir=new Date().toISOString().slice(0,7).replace("-","/"),key=`${dir}/${id}.${ext}`,thumbKey=thumb?`${dir}/${id}_thumb.jpg`:key;
 await mkdir(dirname(filePath(key)),{recursive:true,mode:0o700});
 try{
  await writeFile(filePath(key),data,{flag:"wx",mode:0o600});if(thumb)await writeFile(filePath(thumbKey),thumb,{flag:"wx",mode:0o600});
  await query("repair.InsertPhoto",{...row,storage:"local",storage_key:key,thumb_key:thumbKey,box_file_id:null,box_thumb_id:null});
 }catch(error){await Promise.all([deleteFile(key),deleteFile(thumbKey)]);throw error;}
 return photo(id);
}
export async function open(id:string,thumb:boolean,u:User) {
 const p=await one("repair.GetPhoto",{id},undefined,"PHOTO_NOT_FOUND");
 if(!p.ticket_id){if(p.uploader_id!==u.id)fail("FORBIDDEN","forbidden");}
 else if(!(p.kind==="report"&&p.ticket_status!=="closed"))await visible(p.ticket_id,u);
 let file:Awaited<ReturnType<typeof readStored>>;
 try{file=await readStored(p as StoredPhoto,thumb);}
 catch(error){if(error instanceof StoredFileMissing)fail("PHOTO_NOT_FOUND","not_found");storageFailure(error,"cpacbox_read_failed","PHOTO_STORAGE_FAILED",(thumb?p.box_thumb_id:p.box_file_id)??undefined);}
 return new NextResponse(file!.body,{headers:{"Content-Type":file!.contentType,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
