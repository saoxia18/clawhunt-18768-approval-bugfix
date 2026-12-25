import type { NextFunction, Request, Response } from 'express';
import { ApprovalService } from '../services/approvalService.js';
import { HttpError } from '../types.js';

export function createApprovalController(service: ApprovalService) {
  return {
    list(req: Request, res: Response, next: NextFunction) {
      try {
        const page = Number(req.query.page ?? 1);
        const pageSize = Number(req.query.pageSize ?? 20);
        res.json(service.list(page, pageSize));
      } catch (err) {
        next(err);
      }
    },
    getOne(req: Request, res: Response, next: NextFunction) {
      try {
        const id = Number(req.params.id);
        res.json(service.getById(id));
      } catch (err) {
        next(err);
      }
    },
    async decide(req: Request, res: Response, next: NextFunction) {
      try {
        const id = Number(req.params.id);
        const ifMatchRaw = req.headers['if-match'];
        const ifMatch = typeof ifMatchRaw === 'string' ? Number(ifMatchRaw.replace(/^W\//, '').replace(/"/g, '')) : undefined;
        const expectedVersion = req.body?.expected_version ?? ifMatch;
        const updated = await service.decide({
          id,
          decision: req.body?.decision,
          expectedVersion,
        });
        res.json(updated);
      } catch (err) {
        if (err instanceof HttpError && err.status === 409 && err.details) {
          res.status(409).json({
            error: 'version_conflict',
            message: err.message,
            ...err.details,
          });
          return;
        }
        next(err);
      }
    },
  };
}
