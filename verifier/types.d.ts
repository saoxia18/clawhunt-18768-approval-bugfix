export {};

declare global {
  interface Window {
    __approvalsStore?: {
      getState: () => {
        items: Array<{ id: number; status: string; version: number }>;
        page: number;
        pageSize: number;
        total: number;
        connected: boolean;
      };
      subscribe: (listener: () => void) => () => void;
    };
  }
}
