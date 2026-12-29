'use strict';
// Small, dependency-free Office Open XML workbook; strings are never interpreted as formulas.
(function(root){
  const enc=new TextEncoder();
  const xml=value=>String(value??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[ch]);
  const declaration='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel='http://schemas.openxmlformats.org/package/2006/relationships';
  const office='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const crcTable=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n>>>1)^(n&1?0xedb88320:0);return n>>>0;});
  function crc32(bytes){let crc=0xffffffff;for(const byte of bytes)crc=(crc>>>8)^crcTable[(crc^byte)&255];return (crc^0xffffffff)>>>0;}
  function zip(entries){
    const parts=[],directory=[];let offset=0,centralSize=0;
    for(const [path,value] of entries){
      const name=enc.encode(path),data=enc.encode(value),crc=crc32(data);
      const local=new Uint8Array(30+name.length),lh=new DataView(local.buffer);
      lh.setUint32(0,0x04034b50,true);lh.setUint16(4,20,true);lh.setUint16(6,0x800,true);
      lh.setUint16(12,33,true);lh.setUint32(14,crc,true);lh.setUint32(18,data.length,true);lh.setUint32(22,data.length,true);lh.setUint16(26,name.length,true);local.set(name,30);
      const central=new Uint8Array(46+name.length),ch=new DataView(central.buffer);
      ch.setUint32(0,0x02014b50,true);ch.setUint16(4,20,true);ch.setUint16(6,20,true);ch.setUint16(8,0x800,true);
      ch.setUint16(14,33,true);ch.setUint32(16,crc,true);ch.setUint32(20,data.length,true);ch.setUint32(24,data.length,true);ch.setUint16(28,name.length,true);ch.setUint32(42,offset,true);central.set(name,46);
      parts.push(local,data);directory.push(central);offset+=local.length+data.length;centralSize+=central.length;
    }
    const end=new Uint8Array(22),eh=new DataView(end.buffer);eh.setUint32(0,0x06054b50,true);eh.setUint16(8,entries.length,true);eh.setUint16(10,entries.length,true);eh.setUint32(12,centralSize,true);eh.setUint32(16,offset,true);
    const bytes=new Uint8Array(offset+centralSize+22);let pos=0;for(const part of [...parts,...directory,end]){bytes.set(part,pos);pos+=part.length;}return bytes;
  }
  function workbook(notes){
    const rows=[['Question phrase','Passage phrase','Vietnamese meaning'],...notes.map(note=>[note.question?.text||'',note.passage?.text||'',note.vi||''])];
    const sheet=declaration+'<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="3" width="40" customWidth="1"/></cols><sheetData>'+rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((value,j)=>'<c r="'+String.fromCharCode(65+j)+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+xml(value)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData><autoFilter ref="A1:C'+rows.length+'"/></worksheet>';
    return zip([
      ['[Content_Types].xml',declaration+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
      ['_rels/.rels',declaration+'<Relationships xmlns="'+rel+'"><Relationship Id="rId1" Type="'+office+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml',declaration+'<workbook xmlns="'+ns+'" xmlns:r="'+office+'"><sheets><sheet name="Vocabulary pairs" sheetId="1" r:id="rId1"/></sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels',declaration+'<Relationships xmlns="'+rel+'"><Relationship Id="rId1" Type="'+office+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
      ['xl/worksheets/sheet1.xml',sheet]
    ]);
  }
  const api={workbook};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.WhReadingNotesExport=api;
})(typeof window!=='undefined'?window:null);
