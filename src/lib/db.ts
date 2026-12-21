import type {SavedMeal} from './types';

const DB_NAME = 'spartan-local';
const STORE_NAME = 'meals';
const DB_VERSION = 1;
const MAX_IN_MEMORY_MEALS = 30;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Local meal storage is unavailable in this browser.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, {keyPath: 'id'});
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      resolve(database);
    };
    request.onerror = () => reject(request.error ?? new Error('Could not open local meal storage.'));
    request.onblocked = () => reject(new Error('Local meal storage is busy in another tab. Close the other tab and retry.'));
  });
}

function runTransaction<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore, setResult: (value: T) => void) => void,
): Promise<T> {
  return openDatabase().then(database => new Promise<T>((resolve, reject) => {
    let settled = false;
    let value: T;
    const finishError = (error: unknown) => {
      if (settled) return;
      settled = true;
      database.close();
      reject(error instanceof Error ? error : new Error('Local meal storage operation failed.'));
    };
    try {
      const transaction = database.transaction(STORE_NAME, mode);
      const store = transaction.objectStore(STORE_NAME);
      const setResult = (next: T) => { value = next; };
      operation(store, setResult);
      transaction.oncomplete = () => {
        if (settled) return;
        settled = true;
        database.close();
        resolve(value);
      };
      transaction.onerror = () => finishError(transaction.error);
      transaction.onabort = () => finishError(transaction.error ?? new Error('Local meal storage transaction was aborted.'));
    } catch (error) {
      finishError(error);
    }
  }));
}

/**
 * Read history incrementally instead of getAll(). Saved photo data URLs can be
 * several megabytes each; materializing every historical photo during app
 * startup caused avoidable memory pressure on mobile Safari.
 *
 * Keep only recent meal metadata in memory and leave the original records
 * untouched in IndexedDB. Photos remain stored and are not deleted.
 */
export async function listMeals(): Promise<SavedMeal[]> {
  return runTransaction<SavedMeal[]>('readonly', (store, setResult) => {
    const recent: SavedMeal[] = [];
    const request = store.openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) {
        const meal = cursor.value as SavedMeal;
        const {photo: _storedPhoto, ...metadata} = meal;
        recent.push({...metadata, photo: ''} as SavedMeal);
        recent.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        if (recent.length > MAX_IN_MEMORY_MEALS) recent.length = MAX_IN_MEMORY_MEALS;
        cursor.continue();
      } else {
        setResult(recent);
      }
    };
  });
}

export async function saveMeal(meal: SavedMeal): Promise<void> {
  await runTransaction<void>('readwrite', store => {
    store.put(meal);
  });
}

export async function deleteMeal(id: string): Promise<void> {
  await runTransaction<void>('readwrite', store => {
    store.delete(id);
  });
}
