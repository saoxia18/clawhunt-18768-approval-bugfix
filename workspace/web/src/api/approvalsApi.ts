export interface Approval {
  id: number;
  title: string;
  requester: string;
  amount: number;
  status: 'pending' | 'approved' | 'rejected';
  version: number;
  updated_at: string;
}

export interface ApprovalPage {
  items: Approval[];
  total: number;
  page: number;
  pageSize: number;
}

export async function fetchApprovals(page = 1, pageSize = 20): Promise<ApprovalPage> {
  const res = await fetch(`/api/approvals?page=${page}&pageSize=${pageSize}`);
  if (!res.ok) throw new Error(`Failed to load approvals: ${res.status}`);
  return res.json();
}

export async function fetchApproval(id: number): Promise<Approval> {
  const res = await fetch(`/api/approvals/${id}`);
  if (!res.ok) throw new Error(`Failed to load approval ${id}: ${res.status}`);
  return res.json();
}

export async function postDecision(
  id: number,
  decision: 'approve' | 'reject',
  expectedVersion: number,
): Promise<{ status: number; body: any }> {
  const res = await fetch(`/api/approvals/${id}/decide`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision, expected_version: expectedVersion }),
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}
