// Keep marks registered with drawPlan as the camera turns or a visitor moves.
import assert from 'node:assert/strict'
import {bearings} from './minimap.js'
const me={id:'you',human:true,online:true,x:13,z:-6,yaw:.24}
const p={id:'a',online:true,x:15,z:-5}
const q={id:'b',online:true,human:true,x:12,z:-9}
const snapshot={profiles:[me,p,q,{...p,id:'away',online:false},{...q,id:'far',x:42}]}
const frame=bearings(snapshot,me,null,2000)
assert.deepEqual(frame,{x:13,z:-6,yaw:.24,dots:[{x:18,y:-9,human:false},{x:-9,y:27,human:true}]})
const pan=bearings(snapshot,me,{facing:()=>0},2000)
assert.equal(pan.yaw,0)
assert.deepEqual(pan.dots,frame.dots)
const predicted=bearings(snapshot,me,{facing:()=>Math.PI/2,ghostPosition:()=>({x:14,z:-6.5})},2000)
assert.equal(predicted.yaw,Math.PI/2)
assert.deepEqual(predicted.dots[0],{x:9,y:-13.5,human:false})
const walker={...p,trip:{start:1000,end:3000,path:[{x:12,z:-6},{x:15,z:-6}]}}
assert.equal(bearings({profiles:[me,walker]},me,null,2000).dots[0].x,4.5)
assert.equal(bearings(snapshot,{...me,x:null,z:null},null,2000),null)
console.log('Minimap passed for plan coordinates, ground truth, camera yaw, local motion, walking agents and public visibility.')
