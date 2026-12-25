import { Router } from 'express';
import { createApprovalController } from '../controllers/approvalController.js';
import { ApprovalService } from '../services/approvalService.js';

export function buildApprovalRouter(service: ApprovalService): Router {
  const router = Router();
  const controller = createApprovalController(service);
  router.get('/', controller.list);
  router.get('/:id', controller.getOne);
  router.post('/:id/decide', controller.decide);
  return router;
}
