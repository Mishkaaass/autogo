import sharp from 'sharp';
import {MAX_PHOTO_BYTES} from './commerce-policy';
// Re-encode server-side; do not trust browser metadata stripping or MIME labels.
let decoding=0;
export async function normalizeJpeg(bytes:Buffer):Promise<Buffer>{
  if(decoding>=2)throw new Error('Image processing busy');
  decoding++;
  try{
  if(bytes.length<4||bytes.length>MAX_PHOTO_BYTES||bytes[0]!==255||bytes[1]!==216||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)throw new Error('Expected a bounded JPEG');
  const image=sharp(bytes,{limitInputPixels:2_000_000,failOn:'warning'});
  const info=await image.metadata();
  if(info.format!=='jpeg'||!info.width||!info.height||info.width*info.height>2_000_000)throw new Error('Invalid JPEG dimensions');
  const pipeline=image.rotate().resize({width:1200,height:1200,fit:'inside',withoutEnlargement:true});
  for(const quality of [78,55]){const output=await pipeline.clone().jpeg({quality}).toBuffer();if(output.length<=MAX_PHOTO_BYTES)return output;}
  throw new Error('Image too large');
  }finally{decoding--;}
}
