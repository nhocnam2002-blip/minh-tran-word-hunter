import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCat} from '../public/pet-model.mjs';
import {catProfile} from '../public/pet-coat.mjs';

function pose(cat, posture, start=0){
  for(let i=0;i<25;i++)cat.pose({time:start+i/45,...posture});
  cat.group.updateMatrixWorld(true);
}

for(const [id,shirt] of [['cow','hoodie'],['tiger','jersey'],['chubby','tank']]){
  test(id+' uses a skinned body, fitted wardrobe and articulated face',()=>{
    const cat=createCat(id);
    const joint=name=>cat.group.getObjectByName(name);
    try{
      const fur=[],skins=[];
      cat.group.traverse(obj=>{
        if(obj.geometry?.attributes.fiber)fur.push(obj.geometry);
        else if(obj.isSkinnedMesh)skins.push(obj);
        assert.ok(!obj.isSprite);
        if(obj.material)assert.ok(!obj.material.map,'No projected face photos');
      });
      assert.ok(fur.length>=5);
      assert.equal(skins.length,2);
      const skeleton=skins[0].skeleton;
      assert.equal(skins[1].skeleton,skeleton);
      const skin=skins[0].geometry.attributes;
      assert.ok(skin.position.count>5000);
      for(let i=0;i<skin.skinWeight.count;i++){
        let sum=0;
        for(let j=0;j<4;j++){
          sum+=skin.skinWeight.array[i*4+j];
          assert.ok(skin.skinIndex.array[i*4+j]<skeleton.bones.length);
        }
        assert.ok(Math.abs(1-sum)<1e-5);
      }
      const total=fur.map(g=>g.index.count);
      cat.setLOD(false);
      fur.forEach((g,i)=>assert.ok(g.drawRange.count>0&&g.drawRange.count<total[i]));
      cat.setLOD(true);
      fur.forEach((g,i)=>assert.equal(g.drawRange.count,total[i]));
      pose(cat,{});
      const head=joint('head');
      assert.ok(head.children.length>4);
      const origin=head.matrixWorld.elements[13];
      const tail=joint('tail12').matrixWorld.elements;
      if(id==='cow'){
        assert.ok(tail[13]>.92&&tail[12]>-1.1);
      }else assert.ok(tail[12]<-1.28);
      cat.outfit(shirt);
      const garment=joint('cat-'+shirt);
      assert.equal(garment.skeleton,skeleton);
      pose(cat,{headDown:1,crouch:.15,chew:.95},1);
      const dipped=head.matrixWorld.elements[13];
      assert.ok(dipped>.40&&dipped<origin-.46);
      pose(cat,{crouch:.94,roll:Math.PI*.84},2);
      assert.ok(head.matrixWorld.elements[13]>.3);
      pose(cat,{sit:1,groom:1},3);
      assert.ok(joint('foreRight3').matrixWorld.elements[13]>.55);
      pose(cat,{stride:1,run:1,gait:2.43},4);
      skeleton.update();
      assert.ok(skeleton.boneMatrices.every(Number.isFinite));
      pose(cat,{mood:'energetic'},5);
      const raised=tail[13];
      pose(cat,{mood:'exhausted'},5);
      assert.ok(raised>tail[13]);
      assert.ok(head.matrixWorld.elements[13]<origin);
      pose(cat,{mood:'tired',yawn:1},6);
      skeleton.update();
      assert.ok(skeleton.boneMatrices.every(Number.isFinite));
      pose(cat,{mood:'hungry',crouch:.94,roll:Math.PI*.84},7);
      assert.ok(head.matrixWorld.elements[13]>.3);
      cat.outfit(null);
      assert.equal(garment.visible,false);
    }finally{
      cat.dispose();
    }
  });
}

test('breed customisation can vary pigment and strand budget separately',()=>{
  const base=catProfile('tiger');
  const kitten=catProfile('tiger',{age:.25,coat:'calico',furType:'long'});
  assert.ok(kitten.size<base.size&&kitten.furLength>base.furLength);
  assert.equal(kitten.coat,'calico');
  assert.equal(catProfile('cow',{furType:'hairless'}).density,0);
  assert.equal(catProfile('tiger').coat,'tabby');
});
