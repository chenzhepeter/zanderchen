// Build small articulated models as indexed, vertex-coloured meshes. Each rigid
// piece is authored relative to a joint. Bake it in the bind pose only once.
const T=globalThis.THREE;
const box=new T.BoxGeometry(1,1,1);
const ball=new T.SphereGeometry(1,10,6);
const cylinder=new T.CylinderGeometry(.92,1,1,10);
const plate=new T.Shape();
plate.moveTo(-.38,-.38);plate.lineTo(.38,-.38);plate.lineTo(.38,.38);plate.lineTo(-.38,.38);plate.closePath();
export const bevel=new T.ExtrudeGeometry(plate,{depth:.76,bevelEnabled:true,bevelSize:.12,bevelThickness:.12,bevelSegments:2});
bevel.translate(0,0,-.38);
const colour=new T.Color(),normal=new T.Vector3(),point=new T.Vector3();
const transform=new T.Object3D(),normalTransform=new T.Matrix3();

// Tileable, mip-filtered fibre and finish grain. UVs are baked in the bind pose
// so the pattern travels with sleeves without another skinning or lighting pass.
function grain(fabric){
  const width=128,data=new Uint8Array(width*width*4);
  let seed=7237;
  for(let y=0;y<width;y++)for(let x=0;x<width;x++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=seed/4294967296;
    const weave=(x+2*y)%4===0||y%4===1&&x%4===2;
    const value=fabric?255-noise*52-(weave?45:0):255-noise*24-(y%32===1?12:0);
    const i=(y*width+x)*4;
    data[i]=data[i+1]=data[i+2]=value;data[i+3]=255;
  }
  const map=new T.DataTexture(data,width,width);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
  map.generateMipmaps=map.needsUpdate=true;
  return map;
}
export const cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.81,metalness:.045,map:grain(true)});
export const enamel=new T.MeshStandardMaterial({vertexColors:true,roughness:.45,metalness:.45,map:grain(false)});

export class Model {
  constructor(bones=null){
    this.bones=bones;
    if(bones)this.bind=new T.Matrix4();
    this.positions=[];this.normals=[];this.colours=[];this.triangles=[];this.uv=[];
    this.joints=[];this.weights=[];
  }
  at(joint,width=1,height=1,depth=1){
    // Fit the clothing in local space before baking the joint's bind pose.
    // This leaves the animated skeleton and the lengths of its limbs unscaled.
    this.bind.makeScale(width,height,depth).premultiply(joint.matrixWorld);
    this.boneIndex=this.bones.indexOf(joint);
    return this;
  }
  add(geometry,tint,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    transform.position.set(x,y,z);
    transform.rotation.set(rx,ry,rz);
    transform.scale.set(w,h,d);
    transform.updateMatrix();
    if(this.bind)transform.matrix.premultiply(this.bind);
    normalTransform.getNormalMatrix(transform.matrix);
    colour.setHex(tint);
    const {position,normal:directions}=geometry.attributes;
    const base=this.positions.length/3;
    for(let i=0;i<position.count;i++){
      point.fromBufferAttribute(position,i).applyMatrix4(transform.matrix);
      normal.fromBufferAttribute(directions,i).applyNormalMatrix(normalTransform);
      this.positions.push(point.x,point.y,point.z);
      this.normals.push(normal.x,normal.y,normal.z);
      this.uv.push((point.x+point.z*.67)*3.6,(point.y-point.z*.74)*3.6);
      const shade=.94+.18*normal.y;
      // Preserve the separation between dark layers in the shaded office.
      this.colours.push((colour.r+.006)*shade,(colour.g+.006)*shade,(colour.b+.006)*shade);
      if(this.bones){
        this.joints.push(this.boneIndex,0,0,0);
        this.weights.push(1,0,0,0);
      }
    }
    if(geometry.index){
      for(const index of geometry.index.array)this.triangles.push(index+base);
    }else{
      for(let i=0;i<position.count;i++)this.triangles.push(i+base);
    }
    return this;
  }
  box(...args){return this.add(box,...args);}
  ball(...args){return this.add(ball,...args);}
  tube(...args){return this.add(cylinder,...args);}

  // Elliptical sections, ordered from bottom to top: height, radii, centre offsets.
  shell(tint,sections,segments=12,rx=0,blend=0){
    const offset=this.joints.length;
    const vertices=[],faces=[];
    for(const [y,w,d,z=0,x=0] of sections){
      for(let j=0;j<segments;j++){
        const angle=j*Math.PI*2/segments;
        vertices.push(x+w*Math.sin(angle),y,z+d*Math.cos(angle));
      }
    }
    for(let row=0;row<sections.length-1;row++){
      for(let j=0;j<segments;j++){
        const a=row*segments+j,b=row*segments+(j+1)%segments;
        faces.push(a,b,a+segments,b,b+segments,a+segments);
      }
    }
    const last=(sections.length-1)*segments;
    for(let i=1;i<segments-1;i++)faces.push(0,i+1,i,last,last+i,last+i+1);
    const shell=new T.BufferGeometry();
    shell.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    shell.setIndex(faces);
    shell.computeVertexNormals();
    this.add(shell,tint,0,0,0,1,1,1,rx);
    if(blend){
      const parent=this.bones.indexOf(this.bones[this.boneIndex].parent);
      for(let i=0;i<vertices.length/3;i++){
        const t=Math.max(0,Math.min(1,1+vertices[i*3+1]/blend))*.47;
        const at=offset+i*4;
        this.joints[at+1]=parent;
        this.weights[at]=1-t;
        this.weights[at+1]=t;
      }
    }
    return this;
  }
  geometry(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.colours,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    g.setIndex(this.triangles);
    if(this.bones){
      g.setAttribute('skinIndex',new T.Uint16BufferAttribute(this.joints,4));
      g.setAttribute('skinWeight',new T.Float32BufferAttribute(this.weights,4));
    }
    return g;
  }
}
