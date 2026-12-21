// The park's short hedge sections and the gallery's many tread and rail
// segments are static. Index their projected bounds once per map, keeping
// temporary door braces separate so navigation edits stay inexpensive.
import { BOUNDS } from './castle-shell.js';
export const collisionGrid=gridFor(BOUNDS);

// Both castle and the new districts use a north-west origin in metres.
export function gridFor(bounds){
  const size=5,cols=Math.ceil(bounds.x2/size),rows=Math.ceil(bounds.z2/size);
  const cellX=x=>Math.max(0,Math.min(cols-1,Math.floor(x/size)));
  const cellZ=z=>Math.max(0,Math.min(rows-1,Math.floor(z/size)));

  function cells(blocks,pad){
    const grid=Array.from({length:cols*rows},()=>[]);
    for(const b of blocks){
      const w=(b.ex??b.w/2)+pad,d=(b.ez??b.d/2)+pad;
      const end=cellX(b.x+w),last=cellZ(b.z+d);
      for(let j=cellZ(b.z-d);j<=last;j++)for(let i=cellX(b.x-w);i<=end;i++)grid[i+j*cols].push(b);
    }
    return grid;
  }

  return function createGrid(solids,rays){
    const ground=cells(solids,.5*Math.SQRT2),air=cells(rays,.001);
    return {
      nearby(x,z,r){return r<=.5?ground[cellX(x)+cellZ(z)*cols]:solids;},
      // Test only cells crossed by the shot. A block that spans two cells
      // can be visited twice, with the current nearest hit as the cutoff.
      trace(o,d,limit,braces,rayBox,impact,any){
        for(const b of braces){
          const hit=rayBox(o,d,b);
          if(hit>=limit)continue;
          if(any)return hit;
          limit=hit;
          if(impact)impact.block=b;
        }
        const [x,y,z]=o,[dx,dy,dz]=d;
        const sx=Math.sign(dx),sz=Math.sign(dz);
        let i=cellX(x),j=cellZ(z);
        const stepX=size/Math.abs(dx),stepZ=size/Math.abs(dz);
        let tx=sx?((i+(sx>0))*size-x)/dx:Infinity;
        let tz=sz?((j+(sz>0))*size-z)/dz:Infinity;
        const lo=y+Math.min(0,dy*limit),hi=y+Math.max(0,dy*limit);
        while(i>=0&&i<cols&&j>=0&&j<rows){
          for(const b of air[i+j*cols]){
            if(b.y>hi||b.y+b.h<lo)continue;
            const hit=rayBox(o,d,b);
            if(hit>=limit)continue;
            if(any)return hit;
            limit=hit;
            if(impact)impact.block=b;
          }
          if(Math.min(tx,tz)>=limit)break;
          if(tx<tz){i+=sx;tx+=stepX;}
          else{j+=sz;tz+=stepZ;}
        }
        return limit;
      },
    };
  };
}
