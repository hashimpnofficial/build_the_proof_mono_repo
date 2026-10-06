import {describe,it,expect} from 'vitest';
import {createProofBody,contentBlock,updateProofBody} from '../proof.schema.js';
import {addLinkBody} from '../proof-evidence.schema.js';
import {enforceTransition} from '../proof.state.js';
import {canCreateProof,canEditProof} from '../proof.policy.js';
import type {Proof} from '@prisma/client';
const actor={userId:'owner',platformRole:'BUILDER' as const,memberships:[]};
describe('owner publication contracts',()=>{
 it('accepts an empty draft without inventing content',()=>{expect(createProofBody.parse({})).toEqual({title:'',summary:'',description:'',skillIds:[]});});
 it('preserves meaningful story and visibility fields',()=>{const input={title:'Example',approach:'Interviews',solution:'Accessible checkout',keyOutcomes:'Completed task',methods:'User testing',clientName:'Client',showClientName:false,durationText:'Four weeks',visibility:'PRIVATE'};expect(updateProofBody.parse(input)).toEqual(input);});
 it('rejects unsupported status and arbitrary HTML properties',()=>{expect(updateProofBody.safeParse({status:'PUBLISHED'}).success).toBe(false);expect(contentBlock.safeParse({id:'text',type:'text',value:'Hello',html:'<script>'}).success).toBe(false);});
 it('requires stored images and HTTPS links',()=>{expect(contentBlock.safeParse({id:'image',type:'image',url:'https://example.com/a.png'}).success).toBe(false);for(const url of ['javascript:alert(1)','http://example.com','data:text/html,test'])expect(addLinkBody.safeParse({url}).success).toBe(false);expect(addLinkBody.safeParse({url:'https://drive.google.com/file/d/example/view'}).success).toBe(true);});
 it('publishes directly and disallows publishing twice',()=>{expect(enforceTransition('DRAFT','submit')).toBe('PUBLISHED');expect(()=>enforceTransition('PUBLISHED','submit')).toThrow();});
 it('allows owners to edit published proofs but denies other identities',()=>{const proof={ownerId:'owner',status:'PUBLISHED'} as Proof;expect(canEditProof(actor,proof)).toBe(true);expect(canEditProof({...actor,userId:'stranger'},proof)).toBe(false);expect(canCreateProof({...actor,platformRole:'COMPANY_USER'})).toBe(false);});
});
