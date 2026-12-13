import { createCatalogService } from './catalog-service.mjs';

const call = createCatalogService();
self.onmessage = async ({ data: { id, action, args } }) => {
  try {
    self.postMessage({ id, value: await call(action, args) });
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
self.postMessage({ ready: true });
