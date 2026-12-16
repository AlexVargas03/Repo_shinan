import assert from 'node:assert/strict'
import test from 'node:test'
import {payload} from './publication.js'
const draft={title:' A ',collective:' Comunidad ',region:'Lima',consent:true,owner:'local',price:1500,voice:'private',voice_permission:false}
test('Solo verde con permiso se puede preparar',()=>{
for(const cultural of [undefined,'yellow','red']) assert.throws(()=>payload({...draft,cultural}))
assert.throws(()=>payload({...draft,cultural:'green',consent:false}))
})
test('El envío conserva el diseño y excluye datos locales y voz privada',()=>{
const d=payload({...draft,cultural:'green'})
assert.equal(d.title,'A')
assert.equal(d.voice,null)
assert.ok(!('owner' in d || 'price' in d || 'cultural' in d))
})
