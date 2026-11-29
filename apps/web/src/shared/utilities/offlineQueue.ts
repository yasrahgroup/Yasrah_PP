/**
 * Offline Queue for Scan Operations
 * Stores scans in IndexedDB when offline and syncs when connection is restored.
 * Supports exponential backoff and dead-lettering after MAX_RETRIES.
 */

const DB_NAME = 'YasrahOfflineDB';
const DB_VERSION = 1;
const STORE_NAME = 'scanQueue';
export const MAX_SCAN_RETRIES = 5;

export interface QueuedScan {
  id: string;
  qr_token: string;
  station_code: string;
  action: 'START' | 'CLOSE';
  completed_qty?: number;
  rejected_qty?: number;
  breakage_qty?: number;
  batch_no?: string;
  comments?: string;
  timestamp: number;
  retryCount: number;
  nextRetryAt?: number;
  deadLetter?: boolean;
}

class OfflineQueue {
  private db: IDBDatabase | null = null;
  private initPromise: Promise<void> | null = null;

  async init(): Promise<void> {
    if (this.db) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = () => {
        this.initPromise = null;
        reject(request.error);
      };
      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('timestamp', 'timestamp', { unique: false });
        }
      };
    });

    return this.initPromise;
  }

  async addScan(scan: Omit<QueuedScan, 'id' | 'timestamp' | 'retryCount'>): Promise<string> {
    await this.init();

    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const queuedScan: QueuedScan = {
      ...scan,
      id,
      timestamp: Date.now(),
      retryCount: 0,
      deadLetter: false,
    };

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.add(queuedScan);

      request.onsuccess = () => resolve(id);
      request.onerror = () => reject(request.error);
    });
  }

  async getQueuedScans(): Promise<QueuedScan[]> {
    await this.init();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async getReadyScans(): Promise<QueuedScan[]> {
    const all = await this.getQueuedScans();
    const now = Date.now();
    return all.filter((s) => !s.deadLetter && (!s.nextRetryAt || s.nextRetryAt <= now));
  }

  async removeScan(id: string): Promise<void> {
    await this.init();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.delete(id);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async recordFailure(id: string, currentRetryCount: number): Promise<{ deadLetter: boolean }> {
    await this.init();
    const nextRetryCount = currentRetryCount + 1;
    const isDeadLetter = nextRetryCount >= MAX_SCAN_RETRIES;
    const backoffMs = Math.min(300_000, 2000 * Math.pow(2, currentRetryCount));

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(id);

      request.onsuccess = () => {
        const scan = request.result as QueuedScan | undefined;
        if (scan) {
          scan.retryCount = nextRetryCount;
          scan.deadLetter = isDeadLetter;
          scan.nextRetryAt = isDeadLetter ? undefined : Date.now() + backoffMs;
          const updateRequest = store.put(scan);
          updateRequest.onsuccess = () => resolve({ deadLetter: isDeadLetter });
          updateRequest.onerror = () => reject(updateRequest.error);
        } else {
          resolve({ deadLetter: false });
        }
      };
      request.onerror = () => reject(request.error);
    });
  }

  async clearQueue(): Promise<void> {
    await this.init();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.clear();

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async getQueueCount(): Promise<number> {
    await this.init();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.count();

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
}

export const offlineQueue = new OfflineQueue();
