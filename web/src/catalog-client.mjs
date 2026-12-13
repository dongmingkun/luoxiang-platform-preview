// 在 Worker 发送 ready 之后才转移数据。缺少模块 Worker 时使用同一套计算逻辑。
function workerClient() {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./catalog-worker.mjs', import.meta.url), { type:'module' });
    const pending = new Map();
    let serial = 0, stopped = false;
    const timeout = setTimeout(() => stop(), 8000);
    function stop() {
      if (stopped) return;
      stopped = true;
      clearTimeout(timeout);
      worker.terminate();
      const error = new Error('目录计算已中断，请重试。');
      for (const job of pending.values()) job.reject(error);
      pending.clear();
      reject(error);
    }
    function call(action, args = {}) {
      return new Promise((resolve, reject) => {
        if (stopped) return reject(new Error('目录服务已关闭。'));
        const id = ++serial;
        pending.set(id, {resolve, reject});
        worker.postMessage({id, action, args}, args.buffer ? [args.buffer] : []);
      });
    }
    worker.onerror = event => { event.preventDefault(); stop(); };
    worker.onmessageerror = stop;
    worker.onmessage = ({data}) => {
      if (data.ready) {
        clearTimeout(timeout);
        resolve({call, close: stop, mode: 'Worker'});
        return;
      }
      const job = pending.get(data.id);
      if (!job) return;
      pending.delete(data.id);
      if (data.error) job.reject(new Error(data.error));
      else job.resolve(data.value);
    };
  });
}

export async function catalogClient() {
  if (typeof Worker !== 'undefined') {
    try { return await workerClient(); } catch { /* Legacy WebView */ }
  }
  const {createCatalogService} = await import('./catalog-service.mjs');
  return {call: createCatalogService(), close() {}, mode: '兼容模式'};
}
