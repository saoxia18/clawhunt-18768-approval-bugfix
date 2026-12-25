import { fetchApprovals, postDecision, type Approval } from '../api/approvalsApi';

export interface ApprovalsState {
  items: Approval[];
  page: number;
  pageSize: number;
  total: number;
  connected: boolean;
  lastError: string | null;
}

type Listener = () => void;

class ApprovalsStore {
  private state: ApprovalsState = {
    items: [],
    page: 1,
    pageSize: 20,
    total: 0,
    connected: false,
    lastError: null,
  };
  private listeners = new Set<Listener>();
  private ws: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  getState = (): ApprovalsState => this.state;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private setState(partial: Partial<ApprovalsState>) {
    this.state = { ...this.state, ...partial };
    this.listeners.forEach((l) => l());
  }

  private replaceItem(item: Approval) {
    const exists = this.state.items.some((it) => it.id === item.id);
    const items = exists
      ? this.state.items.map((it) => (it.id === item.id ? item : it))
      : [item, ...this.state.items];
    this.setState({ items });
  }

  async loadPage(page = this.state.page, pageSize = this.state.pageSize): Promise<void> {
    const data = await fetchApprovals(page, pageSize);
    this.setState({ items: data.items, page: data.page, pageSize: data.pageSize, total: data.total });
  }

  applyWsRaw(raw: string | Blob): void {
    if (typeof raw !== 'string') return;
    let msg: any;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (msg.type === 'hello') return;
    const incoming: Approval | undefined = msg.approval || (msg.id && msg.status ? msg : undefined);
    if (!incoming || typeof incoming.id !== 'number') return;
    this.replaceItem(incoming as Approval);
  }

  setConnected(connected: boolean) {
    this.setState({ connected });
  }

  connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    this.ws = ws;
    ws.onopen = () => {
      this.setConnected(true);
      void this.loadPage().catch(() => undefined);
    };
    ws.onmessage = (ev) => this.applyWsRaw(ev.data as string);
    ws.onclose = () => {
      this.setConnected(false);
      if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
      this.reconnectTimer = setTimeout(() => this.connect(), 1000);
    };
  }

  async decide(id: number, action: 'approve' | 'reject'): Promise<void> {
    const current = this.state.items.find((it) => it.id === id);
    if (!current) return;
    const snapshot = { ...current };
    const optimistic: Approval = {
      ...current,
      status: action === 'approve' ? 'approved' : 'rejected',
    };
    this.replaceItem(optimistic);

    const result = await postDecision(id, action, current.version);
    if (result.status === 200) {
      this.replaceItem(result.body as Approval);
    } else if (result.status === 409) {
      this.replaceItem(snapshot);
      this.setState({ lastError: 'version conflict' });
    } else {
      this.replaceItem(snapshot);
      this.setState({ lastError: result.body?.error || `error ${result.status}` });
    }
  }
}

export const approvalsStore = new ApprovalsStore();

declare global {
  interface Window {
    __approvalsStore?: {
      getState: () => ApprovalsState;
      subscribe: (listener: () => void) => () => void;
    };
  }
}

window.__approvalsStore = {
  getState: approvalsStore.getState,
  subscribe: approvalsStore.subscribe,
};
