import "server-only";
import { readFile,rm } from "node:fs/promises";
import { resolve,sep } from "node:path";
import { boxContent,boxDelete,BoxError } from "../platform/cpacbox";

/**
 * Where the bytes of a repair photo live (repair CR-098). `local` = PHOTO_STORAGE_DIR on the server's disk (keys
 * `YYYY/MM/<id>.<ext>`); `cpacbox` = CPAC BOX file ids. A moved photo keeps its disk keys, so it can be pointed back.
 * The only place that reads, and the one shared by the app and the migration / verify scripts.
 */
export type StoredPhoto = {
  storage: "local" | "cpacbox";
  storage_key: string | null; thumb_key: string | null;
  box_file_id: string | null; box_thumb_id: string | null;
  content_type: string; thumb_content_type: string;
};
export function storageRoot() {
 const directory=process.env.PHOTO_STORAGE_DIR;
 if(!directory&&process.env.APP_ENV!=="development")throw new Error("PHOTO_STORAGE_DIR must be a persistent directory");
 return resolve(directory??"data/photos");
}
export function filePath(key:string) {
 const root=storageRoot(),path=resolve(root,key);if(!path.startsWith(root+sep))throw new Error("Invalid storage key");return path;
}
export async function deleteFile(key:string) {await rm(filePath(key),{force:true});}

/** Not found: the row points at a file that is not there (disk) or no longer there (CPAC BOX 404). */
export class StoredFileMissing extends Error {}

/** The photo's bytes (full or thumbnail) as a stream, with the content type to send. */
export async function readStored(p:StoredPhoto,thumb:boolean):Promise<{body:ReadableStream<Uint8Array>|Uint8Array<ArrayBuffer>;contentType:string}> {
 const fallbackType=thumb?p.thumb_content_type:p.content_type;
 if(p.storage==="cpacbox"){
  const id=thumb?p.box_thumb_id:p.box_file_id;if(!id)throw new StoredFileMissing();
  let response:Response;
  try{response=await boxContent(id);}catch(error){if(error instanceof BoxError&&error.status===404)throw new StoredFileMissing();throw error;}
  // CPAC BOX may convert an image after upload (e.g. HEIC → JPEG): its Content-Type wins over the stored one.
  return {body:response.body??new Uint8Array(),contentType:response.headers.get("content-type")??fallbackType};
 }
 const key=thumb?p.thumb_key:p.storage_key;if(!key)throw new StoredFileMissing();
 try{return {body:new Uint8Array(await readFile(filePath(key))),contentType:fallbackType};}
 catch{throw new StoredFileMissing();}
}

/** Removes every file the row refers to (both places for a moved photo). A CPAC BOX failure is logged with the file
 * id and does not stop the caller: the bytes then only waste quota, no other row uses them (one file per row). */
export async function deleteStored(p:Pick<StoredPhoto,"storage_key"|"thumb_key"|"box_file_id"|"box_thumb_id">) {
 for(const key of new Set([p.storage_key,p.thumb_key]))if(key)await deleteFile(key);
 for(const id of new Set([p.box_file_id,p.box_thumb_id]))if(id){
  try{await boxDelete(id);}
  catch(error){console.error(JSON.stringify({event:"cpacbox_delete_failed",fileId:id,status:error instanceof BoxError?error.status:0}));}
 }
}

/** CR-099: removes a clip's file (disk and / or CPAC BOX); a CPAC BOX failure is logged, like photos. */
export async function deleteStoredVideo(v:{storage_key:string|null;box_file_id:string|null}) {
 await deleteStored({storage_key:v.storage_key,thumb_key:null,box_file_id:v.box_file_id,box_thumb_id:null});
}
