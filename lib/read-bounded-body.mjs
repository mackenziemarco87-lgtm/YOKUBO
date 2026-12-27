export async function readBoundedBody(request,limit) {
  if (!Number.isSafeInteger(limit) || limit<=0) throw new Error('Invalid body limit');
  const declared=request.headers.get('content-length');
  if(declared && (!/^\d+$/.test(declared) || Number(declared)>limit)) throw new Error('Body too large');
  const reader=request.body?.getReader(); if(!reader) throw new Error('Missing body');
  const chunks=[]; let size=0;
  for (;;) {
    const {done,value}=await reader.read(); if(done) break;
    size+=value.byteLength; if(size>limit) {await reader.cancel(); throw new Error('Body too large');}
    chunks.push(value);
  }
  return new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));
}
