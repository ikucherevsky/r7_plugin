// Встраивается в замыкание SDK. Порядок for…in определяет первое совпадение.
// Блоки соседних записей объединяем без сортировки. Границы отсеивают
// заведомые промахи, точную проверку по-прежнему выполняет bbox.contains.
const r7Areas = (() => {
  const cache = new WeakMap();
  function build(map) {
    const list = [];
    for (const key in map) list.push(map[key]);
    function group(first, end) {
      let c1=Infinity, r1=Infinity, c2=-Infinity, r2=-Infinity;
      let left, right;
      if (end-first > 16) {
        const mid = Math.floor((first+end)/2);
        left = group(first,mid);
        right = group(mid,end);
        c1 = Math.min(left.c1,right.c1);
        r1 = Math.min(left.r1,right.r1);
        c2 = Math.max(left.c2,right.c2);
        r2 = Math.max(left.r2,right.r2);
      } else {
        for (let i=first;i<end;i++) {
          const b=list[i].bbox;
          c1=Math.min(c1,b.c1); r1=Math.min(r1,b.r1);
          c2=Math.max(c2,b.c2); r2=Math.max(r2,b.r2);
        }
      }
      return {c1,r1,c2,r2,left,right,first,end};
    }
    return {list,root:group(0,list.length)};
  }
  function lookup(node,list,col,row) {
    if (col<node.c1 || col>node.c2 || row<node.r1 || row>node.r2) return;
    if (node.left) return lookup(node.left,list,col,row) || lookup(node.right,list,col,row);
    for (let i=node.first;i<node.end;i++)
      if (list[i].bbox.contains(col,row)) return list[i];
  }
  return {
    invalidate(map) { cache.delete(map); },
    first(map,col,row) {
      let index=cache.get(map);
      if (!index) {
        index=build(map);
        cache.set(map,index);
      }
      return lookup(index.root,index.list,col,row);
    }
  };
})();
