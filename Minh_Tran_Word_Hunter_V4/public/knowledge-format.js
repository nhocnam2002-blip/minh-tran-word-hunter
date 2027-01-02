'use strict';

// Shared by the editor and Worker. Persist text and a small set of typed
// nodes only. No client-supplied HTML, attributes, styles or arbitrary URLs.
(function(factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else window.WhKnowledgeFormat=factory();
})(()=>{
  const tags=new Set('p br strong em u s h2 h3 h4 h5 blockquote ul ol li div span section aside details summary table thead tbody tfoot tr th td pre code small'.split(' '));
  const classes=new Set(['div.wc-table','details.wc-topic','code.language-text',
    'div.knowledge-table-wrap','table.knowledge-table','section.knowledge-note',
    'section.knowledge-example','section.knowledge-example.listening-example',
    'div.knowledge-drills','details.knowledge-drill','div.knowledge-answer',
    'div.knowledge-guide-grid','article']);
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function element(kind){
    if(typeof kind!=='string')return;
    if(tags.has(kind))return [kind,''];
    if(classes.has(kind)){
      const [tag,...names]=kind.split('.');
      return [tag,names.length?' class="'+names.join(' ')+'"':''];
    }
    if(/^link:(?:#(?:b2(?:[1-9]|10)|tra)|https:\/\/dictionary\.cambridge\.org\/[a-z0-9/_-]{1,160})$/.test(kind))return ['a',' href="'+escape(kind.slice(5))+'"'];
    if(/^pair:cw(?:0[1-9]|[1-4]\d|50)$/.test(kind))return ['button',' type="button" class="tiny ghost" data-ref="'+kind.slice(5)+'"'];
  }
  function render(nodes){
    let count=0;
    function visit(node,depth){
      if(++count>7000||depth>24)throw Error('Nội dung quá phức tạp.');
      if(typeof node==='string')return escape(node);
      if(!Array.isArray(node)||!element(node[0]))throw Error('Định dạng không được hỗ trợ.');
      const [tag,attrs]=element(node[0]);
      if(tag==='br'&&node.length===1)return '<br>';
      if(tag==='br')throw Error('Dòng trống không hợp lệ.');
      return '<'+tag+attrs+'>'+node.slice(1).map(n=>visit(n,depth+1)).join('')+'</'+tag+'>';
    }
    if(!Array.isArray(nodes)||!nodes.length)throw Error('Chưa có nội dung.');
    return nodes.map(n=>visit(n,0)).join('');
  }
  return {render,element,escape};
});
