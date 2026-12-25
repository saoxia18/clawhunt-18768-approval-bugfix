import { ApprovalRepository } from '../repositories/approvalRepository.js';
import { HttpError, type Approval, type DecisionAction } from '../types.js';

export interface DecideInput {
  id: number;
  decision: DecisionAction;
  expectedVersion: number;
  actor?: string;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function normalizeDecision(input: unknown): 'approved' | 'rejected' | null {
  if (input === 'approve' || input === 'approved') return 'approved';
  if (input === 'reject' || input === 'rejected') return 'rejected';
  return null;
}

export class ApprovalService {
  constructor(
    private readonly repo: ApprovalRepository,
    private readonly onUpdated?: (item: Approval) => void,
  ) {}

  list(page: number, pageSize: number) {
    return this.repo.list(page, pageSize);
  }

  getById(id: number): Approval {
    if (!Number.isInteger(id) || id < 1) {
      throw new HttpError(400, 'invalid approval id');
    }
    const item = this.repo.findById(id);
    if (!item) {
      throw new HttpError(404, `approval ${id} not found`);
    }
    return item;
  }

  async decide(input: DecideInput): Promise<Approval> {
    const { id, decision, expectedVersion } = input;
    const status = normalizeDecision(decision);
    if (!status) {
      throw new HttpError(400, 'decision must be approve or reject');
    }
    if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
      throw new HttpError(400, 'expected_version must be a positive integer');
    }
    const current = this.repo.findById(id);
    if (!current) {
      throw new HttpError(404, `approval ${id} not found`);
    }
    if (current.version !== expectedVersion) {
      throw new HttpError(409, 'version conflict', {
        current_version: current.version,
        approval: current,
      });
    }

    await sleep(Number(process.env.DECISION_LATENCY_MS || 80));

    const updated = this.repo.updateUnconditional(id, status);
    if (!updated) {
      throw new HttpError(404, `approval ${id} not found`);
    }
    this.onUpdated?.(updated);
    return updated;
  }
}
