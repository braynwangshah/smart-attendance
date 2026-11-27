export async function compressSelfie(source:Blob):Promise<Blob>{
  const bitmap=await createImageBitmap(source);
  try{
    const canvas=document.createElement("canvas");const context=canvas.getContext("2d");if(!context)throw new Error("Kamera tidak bisa diproses di perangkat ini.");
    let edge=Math.min(1024,Math.max(bitmap.width,bitmap.height));let result:Blob;
    do{
      const scale=edge/Math.max(bitmap.width,bitmap.height);canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));context.drawImage(bitmap,0,0,canvas.width,canvas.height);
      let quality=.7;result=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Foto gagal diproses.")),"image/jpeg",quality));
      while(result.size>300*1024&&quality>.3){quality=Math.max(.3,quality-.08);result=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Foto gagal diproses.")),"image/jpeg",quality));}
      if(result.size<=300*1024||edge<=512)break;edge=Math.max(512,Math.round(edge*.85));
    }while(true);
    return result;
  }finally{bitmap.close();}
}

export type SelfieStamp={timestamp:string;timezone:string;name:string;projectName:string;address:string;latitude:number;longitude:number};
export async function stampSelfie(source:Blob, stamp:SelfieStamp):Promise<Blob>{
  const bitmap=await createImageBitmap(source);
  try{
    const canvas=document.createElement("canvas");const edge=Math.min(1024,Math.max(bitmap.width,bitmap.height));const scale=edge/Math.max(bitmap.width,bitmap.height);canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const context=canvas.getContext("2d");if(!context)throw new Error("Foto tidak bisa diproses di perangkat ini.");
    context.drawImage(bitmap,0,0,canvas.width,canvas.height);
    const date=new Date(stamp.timestamp);const dateText=new Intl.DateTimeFormat("id-ID",{timeZone:stamp.timezone,day:"2-digit",month:"short",year:"numeric"}).format(date);const timeText=new Intl.DateTimeFormat("id-ID",{timeZone:stamp.timezone,hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).format(date);
    const pad=Math.max(12,canvas.width*.025);const fontSize=Math.max(12,canvas.width*.019);const lineHeight=fontSize*1.35;const contentWidth=canvas.width-pad*2;
    context.font=`${Math.round(fontSize)}px system-ui, sans-serif`;
    const wrap=(text:string)=>{const words=text.split(/\s+/);const lines:string[]=[];let line="";for(const word of words){const next=line?`${line} ${word}`:word;if(context.measureText(next).width>contentWidth&&line){lines.push(line);line=word;}else line=next;}if(line)lines.push(line);return lines;};
    const detailLines=[`Nama: ${stamp.name}`,`Lokasi: ${stamp.projectName}`,`Alamat: ${stamp.address||"Alamat belum diatur admin"}`,`GPS: ${stamp.latitude.toFixed(6)}, ${stamp.longitude.toFixed(6)}`,`Waktu: ${dateText}, ${timeText} ${stamp.timezone}`].flatMap(wrap);
    const headerSize=fontSize*1.18;const bandHeight=pad*2+headerSize+lineHeight*detailLines.length+pad*.5;context.fillStyle="rgba(14,31,53,.84)";context.fillRect(0,canvas.height-bandHeight,canvas.width,bandHeight);
    let y=canvas.height-bandHeight+pad+headerSize*.5;context.textAlign="left";context.textBaseline="middle";context.fillStyle="#fff";context.font=`700 ${Math.round(headerSize)}px system-ui, sans-serif`;context.fillText("BUKTI KEHADIRAN",pad,y);y+=headerSize+lineHeight*.25;
    context.font=`${Math.round(fontSize)}px system-ui, sans-serif`;context.fillStyle="rgba(255,255,255,.94)";for(const line of detailLines){context.fillText(line,pad,y);y+=lineHeight;}
    const stamped=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Cap waktu foto gagal dibuat.")),"image/jpeg",.88));
    return await compressSelfie(stamped);
  }finally{bitmap.close();}
}
