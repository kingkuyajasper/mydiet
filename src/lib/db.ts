import type {SavedMeal} from './types';

const DB_NAME = 'spartan-local';
const STORE_NAME = 'meals';
const DB_VERSION = 1;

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

export async function listMeals(): Promise<SavedMeal[]> {
  return runTransaction<SavedMeal[]>('readonly', (store, setResult) => {
    const request = store.getAll();
    request.onsuccess = () => {
      const meals = (request.result as SavedMeal[]) ?? [];
      setResult(meals.sort((a,b) => b.createdAt.localeCompare(a.createdAt)));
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
