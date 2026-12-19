'use strict';

window.ReasyBoard=class {
  constructor(sort){this.sort=sort;this.versions={};this.rows=new Map();}
  apply(result){
    if(!result.versions){this.versions={};this.rows.clear();return result.board;}
    const entries=result.versions;
    for(const key of this.rows.keys())if(!Object.hasOwn(entries,key))this.rows.delete(key);
    for(const row of result.board)this.rows.set(row.id,row);
    this.versions=entries;
    return [...this.rows.values()].sort(this.sort);
  }
};
