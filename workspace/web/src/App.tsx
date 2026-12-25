import { useEffect, useState } from 'react';
import { approvalsStore, type ApprovalsState } from './store/approvalsStore';
import { ApprovalCard } from './components/ApprovalCard';
import { Pagination } from './components/Pagination';

export function App() {
  const [state, setState] = useState<ApprovalsState>(approvalsStore.getState());

  useEffect(() => {
    const unsub = approvalsStore.subscribe(() => setState({ ...approvalsStore.getState() }));
    approvalsStore.connect();
    void approvalsStore.loadPage(1, 20);
    return unsub;
  }, []);

  return (
    <main className="page">
      <header className="topbar">
        <h1>Approval Workbench</h1>
        <span className={`conn ${state.connected ? 'online' : 'offline'}`} data-testid="ws-status">
          {state.connected ? 'Live' : 'Offline'}
        </span>
      </header>
      {state.lastError && <div className="notice">{state.lastError}</div>}
      <section className="grid" data-testid="approval-list">
        {state.items.map((item) => (
          <ApprovalCard
            key={item.id}
            approval={item}
            onDecide={(id, action) => void approvalsStore.decide(id, action)}
          />
        ))}
      </section>
      <Pagination
        page={state.page}
        total={state.total}
        pageSize={state.pageSize}
        onChange={(p) => void approvalsStore.loadPage(p, state.pageSize)}
      />
    </main>
  );
}
