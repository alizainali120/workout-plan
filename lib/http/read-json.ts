import type {NextRequest} from 'next/server';
/** Returns null when the stream is too large, even if Content-Length is absent or false. */
export async function readBounded(request:NextRequest,maxBytes:number):Promise<string|null>{
 const declared=request.headers.get('content-length');if(declared&&(!/^\d+$/.test(declared)||Number(declared)>maxBytes))return null;
 if(!request.body)return '';const reader=request.body.getReader();let size=0;const chunks:Uint8Array[]=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes){await reader.cancel();return null}chunks.push(value)}}finally{reader.releaseLock()}
 const combined=new Uint8Array(size);let offset=0;for(const chunk of chunks){combined.set(chunk,offset);offset+=chunk.byteLength}return new TextDecoder('utf-8',{fatal:true}).decode(combined);
}
