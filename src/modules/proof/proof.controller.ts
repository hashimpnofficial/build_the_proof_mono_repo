import type { Request, Response } from 'express';
import { toProofDto } from './proof.mapper.js';
import type { createProofService } from './proof.service.js';

type ProofService = ReturnType<typeof createProofService>;

export function createProofController(deps: { proofService: ProofService }) {
  const { proofService } = deps;

  async function createProof(req: Request, res: Response) {
    const proof = await proofService.createProof(req.auth!, req.body);
    res.status(201).json({ data: toProofDto(proof as any) });
  }

  async function getProof(req: Request, res: Response) {
    const proof = await proofService.getProof(req.auth!, req.params.id as string);
    res.json({ data: toProofDto(proof as any) });
  }

  async function updateProof(req: Request, res: Response) {
    const proof = await proofService.updateProof(req.auth!, req.params.id as string, req.body);
    res.json({ data: toProofDto(proof as any) });
  }

  async function deleteProof(req: Request, res: Response) {
    await proofService.deleteProof(req.auth!, req.params.id as string);
    res.status(204).end();
  }

  async function listProofs(req: Request, res: Response) {
    const proofs = await proofService.listProofs(req.auth!, req.query as any);
    res.json({
      data: proofs.map((p) => toProofDto(p as any)),
      meta: { nextCursor: null, hasMore: false },
    });
  }

  async function createUploadUrl(req: Request, res: Response) {
    const urlData = await proofService.createEvidenceUploadUrl(req.auth!, req.params.id as string, req.body);
    res.status(201).json({ data: urlData });
  }

  async function completeUpload(req: Request, res: Response) {
    const evidence = await proofService.completeEvidenceUpload(req.auth!, req.params.id as string, req.params.objectId as string, req.body.label);
    res.json({ data: evidence });
  }

  async function addLink(req: Request, res: Response) {
    const evidence = await proofService.addEvidenceLink(req.auth!, req.params.id as string, req.body.url, req.body.label);
    res.status(201).json({ data: evidence });
  }

  async function removeEvidence(req: Request, res: Response) {
    await proofService.removeEvidence(req.auth!, req.params.id as string, req.params.fileId as string);
    res.status(204).end();
  }

  async function reorderEvidence(req: Request, res: Response) {
    await proofService.reorderEvidence(req.auth!, req.params.id as string, req.body.fileIds);
    res.json({ success: true });
  }

  async function submitProof(req: Request, res: Response) {
    const proof = await proofService.submitProof(req.auth!, req.params.id as string);
    res.json({ data: toProofDto(proof as any) });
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
    submitProof,
  };
}
