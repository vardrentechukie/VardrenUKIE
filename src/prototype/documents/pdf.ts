import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";

export type PdfDocumentContent = { title:string; reference:string; status:string; updatedAt:string; updatedBy:string; content:string; organizationName?:string; logoPng?:Uint8Array; accent?:string; headerText?:string; footerText?:string; confidentiality?:string };
const PAGE_WIDTH=595, PAGE_HEIGHT=842, MARGIN=48, BODY_TOP=PAGE_HEIGHT-122, BODY_BOTTOM=70;

function wrap(text:string,font:PDFFont,size:number,width:number){
  const lines:string[]=[];let current="";
  for(const word of text.match(/\S+\s*|\s+/g)??[""]){
    if(current&&font.widthOfTextAtSize(current+word,size)>width){lines.push(current.trimEnd());current="";}
    for(const char of word){const next=current+char;if(current&&font.widthOfTextAtSize(next,size)>width){lines.push(current.trimEnd());current=char;}else current=next;}
  }
  lines.push(current.trimEnd());return lines;
}

/** Create a branded A4 document with a repeated header, confidentiality footer and page numbers. */
export async function createDocumentPdf(document:PdfDocumentContent,fontBytes:Uint8Array):Promise<Uint8Array>{
  const pdf=await PDFDocument.create();pdf.registerFontkit(fontkit);
  const font=await pdf.embedFont(fontBytes,{subset:true});
  let logo:PDFImage | undefined;
  if(document.logoPng){
    const bytes=document.logoPng,isJpeg=bytes[0]===0xff&&bytes[1]===0xd8;
    try{logo=isJpeg?await pdf.embedJpg(bytes):await pdf.embedPng(bytes);}catch{logo=undefined;} // an unreadable logo never blocks the document
  }
  const organization=document.organizationName?.trim() || "Vardren";
  const normalize=(text:string)=>text.replace(/\r\n?/g,"\n").replace(/\t/g,"    ");
  const isTemplate=document.reference.startsWith("TEMPLATE-");
  const lines=[document.title,`${document.reference} · ${isTemplate?"TEMPLATE":document.status.toUpperCase()}`,isTemplate?"Complete and approve before use":`Updated ${document.updatedAt} by ${document.updatedBy}`,"",...normalize(document.content).split("\n")];
  const supported=new Set(font.getCharacterSet());
  const clean=(text?:string)=>text?[...text].filter((character)=>supported.has(character.codePointAt(0)!)).join("").trim():"";
  const headerText=clean(document.headerText),footerText=clean(document.footerText),confidentiality=clean(document.confidentiality);
  const unsupported=[...new Set([...lines.join("")+organization+`CONFIDENTIAL Page 0123456789 of `].filter((character)=>!supported.has(character.codePointAt(0)!)))];
  if(unsupported.length)throw new Error("The PDF font cannot display some characters. Download the text version to preserve them.");
  const hex=/^#[0-9a-f]{6}$/i.test(document.accent??"")?document.accent!:"#000000";
  const color=rgb(parseInt(hex.slice(1,3),16)/255,parseInt(hex.slice(3,5),16)/255,parseInt(hex.slice(5,7),16)/255);
  const ink=rgb(0.12,0.16,0.21),muted=rgb(0.38,0.42,0.47);
  const header=(page:PDFPage)=>{
    let textX=MARGIN;
    if(logo){const scale=Math.min(100/logo.width,36/logo.height);const w=logo.width*scale,h=logo.height*scale;page.drawImage(logo,{x:MARGIN,y:PAGE_HEIGHT-49-h/2,width:w,height:h});textX=MARGIN+w+12;}
    const available=PAGE_WIDTH-MARGIN-textX;
    const orgLines=wrap(organization,font,9,available);
    orgLines.forEach((line,index)=>page.drawText(line,{x:textX,y:PAGE_HEIGHT-48-index*11,size:9,font,color:ink}));
    if(headerText)page.drawText(headerText.slice(0,120),{x:textX,y:PAGE_HEIGHT-48-orgLines.length*11,size:8,font,color:muted});
    page.drawLine({start:{x:MARGIN,y:PAGE_HEIGHT-80},end:{x:PAGE_WIDTH-MARGIN,y:PAGE_HEIGHT-80},thickness:1.2,color});
  };
  let page=pdf.addPage([PAGE_WIDTH,PAGE_HEIGHT]),y=BODY_TOP;header(page);
  const write=(line:string,size:number,leading:number)=>{
    if(y-leading<BODY_BOTTOM){page=pdf.addPage([PAGE_WIDTH,PAGE_HEIGHT]);header(page);y=BODY_TOP;}
    if(line)page.drawText(line,{x:MARGIN,y:y-size,size,font,color:ink});y-=leading;
  };
  lines.forEach((line,index)=>{const size=index===0?16:index<3?9:11,leading=index===0?25:index<3?16:17;for(const part of wrap(line,font,size,PAGE_WIDTH-MARGIN*2))write(part,size,leading);});
  const pages=pdf.getPages();
  pages.forEach((item,index)=>{
    item.drawLine({start:{x:MARGIN,y:54},end:{x:PAGE_WIDTH-MARGIN,y:54},thickness:0.6,color:rgb(0.8,0.82,0.85)});
    item.drawText((confidentiality||"CONFIDENTIAL").slice(0,200),{x:MARGIN,y:36,size:8,font,color:muted});
    if(footerText)item.drawText(footerText.slice(0,200),{x:MARGIN,y:24,size:7,font,color:muted});
    const label=`Page ${index+1} of ${pages.length}`;
    item.drawText(label,{x:PAGE_WIDTH-MARGIN-font.widthOfTextAtSize(label,8),y:36,size:8,font,color:muted});
  });
  pdf.setTitle(document.title);pdf.setSubject(document.reference);pdf.setCreator("Vardren");
  return pdf.save();
}

/** Append a note as new pages; the source PDF bytes are left unchanged. */
export async function appendPdfNote(source:Uint8Array,note:PdfDocumentContent,fontBytes:Uint8Array):Promise<Uint8Array>{
  const original=await PDFDocument.load(source);
  const appendix=await PDFDocument.load(await createDocumentPdf(note,fontBytes));
  const pages=await original.copyPages(appendix,appendix.getPageIndices());
  pages.forEach((page)=>original.addPage(page));
  original.setTitle(note.title);
  return original.save();
}
