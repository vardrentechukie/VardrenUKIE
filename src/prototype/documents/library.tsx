"use client";
import { brandPdfOptions } from "./brand-pdf";
import { brand } from "@/config/brand";
import * as React from "react";
import { Download, FileText, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SearchField } from "@/components/ui/search-field";
import { Ref } from "@/components/ui/ref";
import { toast } from "@/components/ui/toast";
import { services, dataSource } from "@/services";
import { flushOperationalWrites, persistOperationalWrites } from "../operational-collection";
import { useVardren, D, nextRef } from "../store";
import { Body, Group, ListRow, ScreenHeader } from "../mobile/kit";
import { documentTemplates, templateContent, type OperationalDocument } from "./templates";

export function Documents() {
  const s=useVardren();
  const isAdmin=s.can("admin");
  const canManage=s.can("ops.supervise")||s.can("command")||isAdmin;
  const [query,setQuery]=React.useState("");
  const [selected,setSelected]=React.useState<string | null>(s.screen.params?.ref ?? null);
  const [editor,setEditor]=React.useState(false);
  const [working,setWorking]=React.useState<OperationalDocument | null>(null);
  const [busy,setBusy]=React.useState(false);
  const [pdfBusy,setPdfBusy]=React.useState(false);
  const [history,setHistory]=React.useState<{id:string;archivedAt:string;snapshot:OperationalDocument}[] | null>(null);
  const [historyBusy,setHistoryBusy]=React.useState(false);
  const [uploadOpen,setUploadOpen]=React.useState(false);
  const [uploadFile,setUploadFile]=React.useState<File | null>(null);
  const [uploadTitle,setUploadTitle]=React.useState("");
  const [uploading,setUploading]=React.useState(false);
  const [noteOpen,setNoteOpen]=React.useState(false);
  const [pdfNote,setPdfNote]=React.useState("");
  const [copyBusy,setCopyBusy]=React.useState(false);
  const visible=s.documents.filter((item)=>(!item.siteId||item.siteId===s.site.id)&&(item.status==="published"||canManage));
  const list=visible.filter((item)=>`${item.title} ${item.kind} ${item.ref}`.toLowerCase().includes(query.toLowerCase()));
  const current=visible.find((item)=>item.ref===selected);
  const newDocument=(id:string)=>{
    const template=documentTemplates.find((item)=>item.id===id);if(!template)return;
    const ref=nextRef("DOC-"+s.site.code);
    setWorking({id:ref,ref,title:template.name,kind:template.name,templateId:template.id,content:templateContent(template),status:"draft",siteId:s.site.id,updatedAt:new Date().toISOString(),updatedBy:D.me.name});
  };
  const save=async(status:OperationalDocument["status"])=>{
    if(!working||busy)return;
    if(working.title.trim().length<2||(status==="published"&&!working.content.trim()&&!working.attachment)){toast({tone:"warning",title:"Complete the document",description:"Add a title and content before publishing."});return;}
    setBusy(true);
    const doc={...working,title:working.title.trim(),status,updatedAt:new Date().toISOString(),updatedBy:D.me.name};
    try{
      s.setDocuments((items)=>[doc,...items.filter((item)=>item.ref!==doc.ref)]);
      if(s.online) await flushOperationalWrites(); else await persistOperationalWrites();
      setSelected(doc.ref);setEditor(false);setWorking(null);setHistory(null);
      toast(s.online ? {tone:"success",title:status==="published"?"Document published":"Draft saved"} : {tone:"warning",title:"Saved on this device",description:"The document will sync when connected."});
    }catch(error){toast({tone:"critical",title:"Document not saved",description:error instanceof Error?error.message:"Retry saving."});}
    finally{setBusy(false);}
  };
  const download=(doc:OperationalDocument)=>{
    const content=`${D.ORG.name}\n${doc.title}\n${doc.ref} · ${doc.status}\nUpdated ${doc.updatedAt} by ${doc.updatedBy}\n\n${doc.content}\n\nCONFIDENTIAL\n`;
    const url=URL.createObjectURL(new Blob([content],{type:"text/plain;charset=utf-8"}));
    const link=document.createElement("a");link.href=url;link.download=`${doc.ref.replace(/[^a-z0-9-]/gi,"-")}.txt`;link.click();URL.revokeObjectURL(url);
  };
  const downloadPdf=async(doc:OperationalDocument)=>{
    if(pdfBusy)return;
    setPdfBusy(true);
    try{
      const [{createDocumentPdf},response]=await Promise.all([import("./pdf"),fetch("/fonts/vardren-poppins.woff")]);
      if(!response.ok)throw new Error("The document font could not be loaded.");
      const bytes=await createDocumentPdf({title:doc.title,reference:doc.ref,status:doc.status,updatedAt:doc.updatedAt,updatedBy:doc.updatedBy,content:doc.content,...(await brandPdfOptions({organizationName:D.ORG.name}))},new Uint8Array(await response.arrayBuffer()));
      const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:"application/pdf"}));
      const link=document.createElement("a");link.href=url;link.download=`${doc.ref.replace(/[^a-z0-9-]/gi,"-")}.pdf`;link.click();URL.revokeObjectURL(url);
    }catch(error){toast({tone:"critical",title:"PDF could not be created",description:error instanceof Error?error.message:"Try downloading the text version."});}
    finally{setPdfBusy(false);}
  };
  return <>
    <ScreenHeader title="Operational documents" subtitle={`${s.site.name} · published documents and drafts`} actions={<Button size="sm" onClick={()=>{setWorking(null);setEditor(true);}}>{canManage?<Plus/>:<Download/>} {canManage?"New / templates":"Templates"}</Button>}/>
    <Body>
      {canManage&&dataSource==="api"&&<Button variant="secondary" onClick={()=>setUploadOpen(true)}><Plus/> Upload document</Button>}
      <SearchField value={query} onValueChange={setQuery} placeholder="Search documents" aria-label="Search documents"/>
      {list.length?<Group>{list.map((doc)=><ListRow key={doc.ref} icon={FileText} title={doc.title} meta={<><Ref>{doc.ref}</Ref> · {doc.kind} · {doc.updatedAt?.slice(0,10)}</>} right={<Badge tone={doc.status==="draft"?"warning":"success"}>{doc.status==="draft"?"Draft":"Published"}</Badge>} onClick={()=>{setHistory(null);setSelected(doc.ref);}}/>)}</Group>:<p className="text-sm text-fg-muted">{query?"No matching documents.":"No documents are available for this site."}</p>}
    </Body>
    <Dialog open={!!current&&!editor&&!noteOpen} onOpenChange={(open)=>{if(!open)setSelected(null);}}><DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
      <DialogHeader><DialogTitle>{current?.title}</DialogTitle><DialogDescription>{current?.ref} · {current?.status} · updated {current?.updatedAt?.slice(0,10)}</DialogDescription></DialogHeader>
      <div className="rounded-md border border-border bg-surface p-4 text-sm"><div className="mb-4 flex items-center gap-3 border-b border-border pb-3"><img src={brand.assets.wordmark} alt="Vardren" className="max-h-10 max-w-28 object-contain"/><span className="font-semibold">{D.ORG.name}</span></div><div className="whitespace-pre-wrap break-words">{current?.content||"No content recorded."}</div><p className="mt-5 border-t border-border pt-3 text-xs font-semibold tracking-wide text-fg-muted">CONFIDENTIAL</p></div>
      {canManage&&current&&(current.siteId||isAdmin)&&<section className="grid gap-2"><div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold">Version history</h3><Button size="sm" variant="secondary" loading={historyBusy} onClick={async()=>{setHistoryBusy(true);try{await flushOperationalWrites();setHistory(await services.documents.history(current.ref));}catch(error){toast({tone:"critical",title:"History unavailable",description:error instanceof Error?error.message:"Retry when connected."});}finally{setHistoryBusy(false);}}}>Load history</Button></div>{history?.length===0&&<p className="text-xs text-fg-muted">No earlier versions yet.</p>}{history?.map((version)=><details key={version.id} className="rounded-md border border-border p-3 text-sm"><summary className="cursor-pointer">{version.snapshot.title} · {version.snapshot.status} · {new Date(version.archivedAt).toLocaleString("en-GB")}</summary><p className="mt-2 whitespace-pre-wrap break-words text-fg-secondary">{version.snapshot.content}</p><Button size="sm" variant="secondary" className="mt-3" onClick={()=>{setWorking({...current,title:version.snapshot.title,content:version.snapshot.content,kind:version.snapshot.kind,templateId:version.snapshot.templateId});setEditor(true);}}>Use this version’s text</Button></details>)}</section>}
      {current?.sourceRef&&<p className="text-xs text-fg-muted">Source reference: <Ref>{current.sourceRef}</Ref></p>}
      {current?.attachment&&<div className="rounded-md border border-border p-3 text-sm"><p className="font-semibold">{current.attachment.name}</p><p className="text-xs text-fg-muted">{(current.attachment.size/1024/1024).toFixed(2)} MB · SHA-256 {current.attachment.sha256}</p></div>}
      <DialogFooter>{current?.attachment?.type==="application/pdf"&&canManage&&(current.siteId||isAdmin)&&<Button variant="secondary" onClick={()=>{setPdfNote("");setNoteOpen(true);}}>Add PDF note</Button>}{current?.attachment&&<Button variant="secondary" onClick={async()=>{try{const result=await services.documents.fileUrl(current.ref);const link=document.createElement("a");link.href=result.url;link.rel="noreferrer";link.click();}catch(error){toast({tone:"critical",title:"Download unavailable",description:error instanceof Error?error.message:"Retry when connected."});}}}><Download/> Download original</Button>}{current&&!current.attachment&&<Button variant="secondary" onClick={()=>download(current)}><Download/> Download text</Button>}{current&&!current.attachment&&<Button variant="secondary" loading={pdfBusy} onClick={()=>downloadPdf(current)}><Download/> Download PDF</Button>}{canManage&&current&&(current.siteId||isAdmin)&&<Button onClick={()=>{setWorking({...current});setEditor(true);}}>Edit</Button>}</DialogFooter>
    </DialogContent></Dialog>
    <Dialog open={noteOpen} onOpenChange={(open)=>{if(!copyBusy)setNoteOpen(open);}}><DialogContent><DialogHeader><DialogTitle>Add a note to a PDF</DialogTitle><DialogDescription>Creates a new draft PDF with your note on an appended page. The original file stays unchanged.</DialogDescription></DialogHeader>
      <Field label="Note" required><Textarea rows={7} maxLength={10000} value={pdfNote} onChange={(event)=>setPdfNote(event.target.value)}/></Field>
      <DialogFooter><Button variant="secondary" disabled={copyBusy} onClick={()=>setNoteOpen(false)}>Cancel</Button><Button loading={copyBusy} disabled={!pdfNote.trim()} onClick={async()=>{
        if(!current?.attachment)return;setCopyBusy(true);
        try{
          await flushOperationalWrites();
          const signed=await services.documents.fileUrl(current.ref);
          const [{appendPdfNote},source,font,logo]=await Promise.all([import("./pdf"),fetch(signed.url),fetch("/fonts/vardren-poppins.woff"),fetch(brand.assets.wordmark)]);
          if(!source.ok||!font.ok||!logo.ok)throw new Error("The original file, logo or font could not be loaded.");
          const bytes=await appendPdfNote(new Uint8Array(await source.arrayBuffer()),{title:`Note for ${current.title}`,reference:current.ref,status:"draft",updatedAt:new Date().toISOString(),updatedBy:D.me.name,content:pdfNote,organizationName:D.ORG.name,logoPng:new Uint8Array(await logo.arrayBuffer()),accent:brand.colours.black},new Uint8Array(await font.arrayBuffer()));
          if(bytes.byteLength>10*1024*1024)throw new Error("The annotated copy is larger than the 10 MB upload limit.");
          const file=new File([new Uint8Array(bytes)],`${current.ref}-annotated.pdf`,{type:"application/pdf"});
          await services.documents.upload(file,s.site.id,`${current.title.slice(0,175)} – annotated copy`,current.ref);
          setNoteOpen(false);setSelected(null);s.retryRecords();toast({tone:"success",title:"Annotated copy saved as a draft"});
        }catch(error){toast({tone:"critical",title:"PDF copy not saved",description:error instanceof Error?error.message:"Retry when connected."});}finally{setCopyBusy(false);}
      }}>Save annotated copy</Button></DialogFooter>
    </DialogContent></Dialog>
    <Dialog open={uploadOpen} onOpenChange={(open)=>{if(!uploading)setUploadOpen(open);}}><DialogContent><DialogHeader><DialogTitle>Upload document</DialogTitle><DialogDescription>Files are uploaded as drafts for the current site. PDF, text, PNG or JPEG, up to 10 MB. Upload requires a connection.</DialogDescription></DialogHeader>
      <Field label="Title" required><Input value={uploadTitle} maxLength={200} onChange={(event)=>setUploadTitle(event.target.value)}/></Field>
      <Field label="File" required><Input type="file" accept=".pdf,.txt,.png,.jpg,.jpeg,application/pdf,text/plain,image/png,image/jpeg" onChange={(event)=>{const file=event.target.files?.[0]??null;setUploadFile(file);if(file&&!uploadTitle)setUploadTitle(file.name);}}/></Field>
      <DialogFooter><Button variant="secondary" disabled={uploading} onClick={()=>setUploadOpen(false)}>Cancel</Button><Button loading={uploading} disabled={!uploadFile||uploadTitle.trim().length<2} onClick={async()=>{if(!uploadFile)return;setUploading(true);try{await flushOperationalWrites();await services.documents.upload(uploadFile,s.site.id,uploadTitle);setUploadOpen(false);setUploadFile(null);setUploadTitle("");s.retryRecords();toast({tone:"success",title:"Document uploaded as a draft"});}catch(error){toast({tone:"critical",title:"Upload failed",description:error instanceof Error?error.message:"Retry when connected."});}finally{setUploading(false);}}}>Upload draft</Button></DialogFooter>
    </DialogContent></Dialog>
    <Dialog open={editor} onOpenChange={(open)=>{if(!open&&!busy&&(!working||window.confirm("Discard changes to this document?"))){setEditor(false);setWorking(null);}}}><DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
      <DialogHeader><DialogTitle>{working?"Edit document":"Choose a template"}</DialogTitle><DialogDescription>{working?working.status === "published" ? "Publishing updates the live document. Saving as a draft removes it from the published library until republished." : "Save a draft or publish it for the selected audience.":canManage ? "Choose a template to edit, or download its PDF using the download button." : "Download a template as a PDF using the download button."}</DialogDescription></DialogHeader>
      {!working?<div className="grid gap-2">{documentTemplates.map((item)=>{
        const templateDoc:OperationalDocument={id:`TEMPLATE-${item.id}`,ref:`TEMPLATE-${item.id}`,title:`${item.name} template`,kind:item.name,content:templateContent(item),status:"draft",templateId:item.id,updatedAt:"Not set",updatedBy:"Vardren"};
        return <div key={item.id} className="flex items-center gap-2 rounded-md border border-border p-2"><button className="min-w-0 flex-1 rounded-md p-1 text-left hover:bg-surface-hover" disabled={!canManage} onClick={()=>newDocument(item.id)}><span className="block text-sm font-semibold">{item.name}</span><span className="text-xs text-fg-muted">{item.description}</span></button><Button size="icon-sm" variant="ghost" aria-label={`Download ${item.name} template as PDF`} disabled={pdfBusy} onClick={()=>downloadPdf(templateDoc)}><Download/></Button></div>;
      })}</div>:<>
        <Field label="Title" required><Input value={working.title} maxLength={200} onChange={(event)=>setWorking({...working,title:event.target.value})}/></Field>
        <Field label="Audience"><select className="h-10 w-full rounded-md border border-border bg-surface px-2 text-sm" value={working.siteId??"all"} onChange={(event)=>setWorking({...working,siteId:event.target.value==="all"?undefined:event.target.value})}><option value={s.site.id}>{s.site.name}</option>{isAdmin&&<option value="all">All sites</option>}</select></Field>
        <Field label="Document content" required hint="Replace the headings with your own approved instructions and details."><Textarea rows={18} maxLength={150000} value={working.content} onChange={(event)=>setWorking({...working,content:event.target.value})}/></Field>
        <DialogFooter><Button variant="secondary" disabled={busy} onClick={()=>save("draft")}>Save draft</Button><Button loading={busy} onClick={()=>save("published")}>Publish</Button></DialogFooter>
      </>}
    </DialogContent></Dialog>
  </>;
}
