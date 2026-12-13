// 相同特征向量（即使标签不同）留在同一折。按类别频数和总大小平衡分配。
export function groupFolds(X,y,k=5) {
  const counts=Array.from({length:k},()=>({total:0,labels:new Map()}));
  const groups=new Map();
  X.forEach((row,i)=>{
    const signature=row.join(',');
    if (!groups.has(signature)) groups.set(signature,[]);
    groups.get(signature).push(i);
  });
  const fold=new Array(y.length);
  for(const indices of [...groups.values()].sort((a,b)=>b.length-a.length)) {
    const score=bin=>indices.reduce((s,i)=>s+(bin.labels.get(y[i])||0),0);
    let best=0;
    for(let j=1;j<k;j++) {
      const diff=score(counts[j])-score(counts[best]);
      if(diff<0 || (diff===0 && counts[j].total<counts[best].total)) best=j;
    }
    const bin=counts[best];
    for(const index of indices) {
      fold[index]=best;
      bin.total++;
      bin.labels.set(y[index],(bin.labels.get(y[index])||0)+1);
    }
  }
  return fold;
}
