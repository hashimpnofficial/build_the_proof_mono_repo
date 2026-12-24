import { withProofMedia, type MediaResolver } from '@/lib/media.js';
import { proofQuery } from './proof.schema.js';
import type { Request, Response } from 'express';
import { toProofDto } from './proof.mapper.js';
import type { createProofService } from './proof.service.js';

type ProofService = ReturnType<typeof createProofService>;

export function createProofController(deps: { proofService: ProofService; resolve?:MediaResolver; privateUrlTtlSeconds?: number }) {
  const { proofService,resolve=async()=>null } = deps;

  async function createProof(req: Request, res: Response) {
    const proof = await proofService.createProof(req.auth!, req.body);
    res.status(201).json({ data: await withProofMedia(toProofDto(proof),resolve,proof.files,{pages:true}) });
  }

  async function getProof(req: Request, res: Response) {
    const proof = await proofService.getProof(req.auth!, req.params.id as string);
    res.json({ data: await withProofMedia(toProofDto(proof),resolve,proof.files,{pages:true}) });
  }

  async function updateProof(req: Request, res: Response) {
    const proof = await proofService.updateProof(req.auth!, req.params.id as string, req.body);
    res.json({ data: await withProofMedia(toProofDto(proof),resolve,proof.files,{pages:true}) });
  }

  async function deleteProof(req: Request, res: Response) {
    await proofService.deleteProof(req.auth!, req.params.id as string);
    res.status(204).end();
  }

  async function listProofs(req: Request, res: Response) {
    const limit=Number(req.query.limit??20);
    const proofs = await proofService.listProofs(req.auth!, { ...proofQuery.parse(req.query), limit: limit + 1 });
    const hasMore=proofs.length>limit,items=proofs.slice(0,limit);
    res.json({
      data: await Promise.all(items.map((p) => withProofMedia(toProofDto(p),resolve,p.files))),
      meta: { nextCursor: hasMore?items.at(-1)!.id:null, hasMore },
    });
  }

  async function createUploadUrl(req: Request, res: Response) {
    const urlData = await proofService.createEvidenceUploadUrl(req.auth!, req.params.id as string, req.body);
    res.status(201).json({ data: urlData });
  }

  async function completeUpload(req: Request, res: Response) {
    const evidence = await proofService.completeEvidenceUpload(req.auth!, req.params.id as string, req.params.objectId as string, req.body.label, {description:req.body.description,presentation:req.body.presentation});
    res.json({ data: {...evidence, url: evidence.objectId ? await resolve(evidence.objectId) : evidence.url, expiresAt: new Date(Date.now() + (deps.privateUrlTtlSeconds ?? 300) * 1000).toISOString()} });
  }

  async function addLink(req: Request, res: Response) {
    const evidence = await proofService.addEvidenceLink(req.auth!, req.params.id as string, req.body.url, req.body.label, {description:req.body.description,presentation:req.body.presentation});
    res.status(201).json({ data: evidence });
  }

  async function removeEvidence(req: Request, res: Response) {
    await proofService.removeEvidence(req.auth!, req.params.id as string, req.params.fileId as string);
    res.status(204).end();
  }

  async function reorderEvidence(req: Request, res: Response) {
    await proofService.reorderEvidence(req.auth!, req.params.id as string, req.body.fileIds);
    res.status(204).end();
  }

  async function submitProof(req: Request, res: Response) {
    const proof = await proofService.submitProof(req.auth!, req.params.id as string);
    res.json({ data: await withProofMedia(toProofDto(proof),resolve,proof.files,{pages:true}) });
  }

  return {
    createProof,
    getProof,
    updateProof,
    deleteProof,
    listProofs,
    createUploadUrl,
    completeUpload,
    addLink,
    removeEvidence,
    reorderEvidence,
    async updateEvidence(req: Request, res: Response) {
      res.json({data:await proofService.updateEvidence(req.auth!,req.params.id as string,req.params.fileId as string,req.body)});
    },
    submitProof,
  };
}
