export type ApprovalStatus = 'pending' | 'approved' | 'rejected';
export type DecisionAction = 'approve' | 'reject' | 'approved' | 'rejected';

export interface Approval {
  id: number;
  title: string;
  requester: string;
  amount: number;
  status: ApprovalStatus;
  version: number;
  updated_at: string;
}

export interface ApprovalPage {
  items: Approval[];
  total: number;
  page: number;
  pageSize: number;
}

export interface WsApprovalEvent {
  type: 'approval.updated';
  approval: Approval;
  version: number;
}

export class HttpError extends Error {
  status: number;
  details?: Record<string, unknown>;

  constructor(status: number, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.details = details;
  }
}
