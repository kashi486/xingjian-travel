// Chrome manifest versions use up to four numeric components.
const ExtensionCompatibility=(()=>{
  function parts(value){
    if(typeof value!=='string'||!/^\d+(?:\.\d+){0,3}$/.test(value))return null;
    const p=value.split('.').map(Number);
    return p.every(n=>Number.isInteger(n)&&n<=65535)?p.concat([0,0,0,0]).slice(0,4):null;
  }
  function compare(a,b){
    for(let i=0;i<4;i++)if(a[i]!==b[i])return a[i]-b[i];
    return 0;
  }
  function state(installed,versions){
    const got=parts(installed),min=parts(versions?.minimum),latest=parts(versions?.latest);
    if(!got||!min||!latest)return 'unknown';
    if(compare(got,min)<0)return 'outdated';
    if(compare(got,latest)>0)return 'newer';
    return compare(got,latest)<0?'updateAvailable':'compatible';
  }
  return {state};
})();
if(typeof module==='object')module.exports=ExtensionCompatibility;
