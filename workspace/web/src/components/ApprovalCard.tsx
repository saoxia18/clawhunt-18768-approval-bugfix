import type { Approval } from '../api/approvalsApi';

interface Props {
  approval: Approval;
  onDecide: (id: number, action: 'approve' | 'reject') => void;
}

export function ApprovalCard({ approval, onDecide }: Props) {
  return (
    <div className="card" data-testid={`approval-card-${approval.id}`} data-id={approval.id}>
      <div className="card-header">
        <span className="card-title">{approval.title}</span>
        <span className={`badge badge-${approval.status}`} data-testid="status-badge">
          {approval.status}
        </span>
      </div>
      <div className="card-meta">
        Requester: {approval.requester} · Amount: ${approval.amount} · v{approval.version}
      </div>
      <div className="card-actions">
        <button
          type="button"
          data-testid="approve-btn"
          onClick={() => onDecide(approval.id, 'approve')}
        >
          Approve
        </button>
        <button
          type="button"
          data-testid="reject-btn"
          onClick={() => onDecide(approval.id, 'reject')}
        >
          Reject
        </button>
      </div>
    </div>
  );
}
