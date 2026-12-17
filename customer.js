/**
 * Customer IndexedDB Data Access Class
 *
 * SECURITY NOTE:
 * IndexedDB is unsecured client-side browser storage that anyone with local access
 * or DevTools can inspect or modify. Never store confidential data, secrets,
 * credentials, or personal identifying information (PII) in IndexedDB.
 */

const DB_NAME = 'customer_db';
const DB_VERSION = 1;
const STORE_NAME = 'customers';
const INDEX_NAME = 'name';
const INDEX_EMAIL = 'email';

/**
 * Format an IDBRequest or IDBTransaction error into a clear, readable message.
 * Defect 6 fix: surfaces ConstraintError (e.g., duplicate unique email) clearly.
 */
const formatIDBError = (error, context) => {
  if (!error) {
    return `${context}: Unknown IndexedDB error.`;
  }
  if (error.name === 'ConstraintError') {
    return `${context}: Unique constraint violation (${error.message || 'duplicate email or key'}).`;
  }
  return `${context}: ${error.name} - ${error.message || 'Operation failed.'}`;
};

class Customer {
  /**
   * @param {string} dbName Name of the IndexedDB database
   * @param {Function} [onLog] Optional logger callback: (source, message, level) => void
   */
  constructor(dbName = DB_NAME, onLog = () => {}) {
    this.dbName = dbName;
    this.onLog = onLog;
  }

  /**
   * Open the IndexedDB connection and ensure the schema exists.
   *
   * Defect 2 fix: Every operation opens the DB through this single helper so
   * `onupgradeneeded` always creates the `customers` object store and indexes
   * even if Query DB or Clear DB is clicked before Load DB.
   *
   * Defect 4 fix: Handles `onblocked` and attaches `db.onversionchange` so
   * another tab requesting a schema upgrade or deletion will not hang.
   *
   * @returns {Promise<IDBDatabase>}
   */
  _openDB() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB is not supported in this browser.'));
        return;
      }

      this.onLog('Customer', `Opening database "${this.dbName}" (version ${DB_VERSION})...`, 'info');
      const request = window.indexedDB.open(this.dbName, DB_VERSION);

      request.onerror = (event) => {
        const message = formatIDBError(event.target.error, 'Open database failed');
        this.onLog('Customer', message, 'error');
        reject(new Error(message));
      };

      request.onblocked = () => {
        const message =
          'Database open blocked by another open tab or connection. Close other tabs and retry.';
        this.onLog('Customer', message, 'error');
        reject(new Error(message));
      };

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        const txn = event.target.transaction;

        this.onLog(
          'Customer',
          `onupgradeneeded fired (v${event.oldVersion} -> v${event.newVersion}).`,
          'info'
        );

        // Defect 1 & 2 fix: Only create the object store and indexes during upgrade.
        // Do NOT close `db` here and do NOT assume writes only happen on first upgrade.
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const objectStore = db.createObjectStore(STORE_NAME, { keyPath: 'userid' });
          objectStore.createIndex(INDEX_NAME, INDEX_NAME, { unique: false });
          objectStore.createIndex(INDEX_EMAIL, INDEX_EMAIL, { unique: true });

          this.onLog(
            'Customer',
            `Created object store "${STORE_NAME}" (keyPath: "userid") with indexes "${INDEX_NAME}" and "${INDEX_EMAIL}" (unique).`,
            'info'
          );
        }

        if (txn) {
          txn.onabort = (abortEvent) => {
            const message = formatIDBError(abortEvent.target.error, 'Upgrade transaction aborted');
            this.onLog('Customer', message, 'error');
          };
        }
      };

      request.onsuccess = (event) => {
        const db = event.target.result;

        // Defect 4 fix: Close connection gracefully if another tab triggers a version change.
        db.onversionchange = () => {
          this.onLog('Customer', 'Version change requested by another tab; closing DB connection.', 'info');
          db.close();
        };

        this.onLog('Customer', `Connection opened to "${this.dbName}".`, 'info');
        resolve(db);
      };
    });
  }

  /**
   * Remove all rows from the database.
   *
   * Defect 3 fix: Returns a Promise resolving on transaction completion.
   * Defect 4 fix: Closes `db` when the transaction finishes, errors, or aborts.
   * Defect 5 fix: Uses `objectStore.clear()` inside a single readwrite transaction
   * and resolves only on `txn.oncomplete`, never before writes are committed.
   *
   * @memberof Customer
   * @returns {Promise<void>}
   */
  removeAllRows = () => {
    return this._openDB().then(
      (db) =>
        new Promise((resolve, reject) => {
          let settled = false;
          const finishError = (err) => {
            if (settled) return;
            settled = true;
            db.close();
            reject(err);
          };

          this.onLog('Customer', `Starting readwrite transaction to clear "${STORE_NAME}"...`, 'info');
          const txn = db.transaction(STORE_NAME, 'readwrite');

          txn.onerror = (event) => {
            const message = formatIDBError(event.target.error, 'Clear transaction failed');
            this.onLog('Customer', message, 'error');
            finishError(new Error(message));
          };

          txn.onabort = (event) => {
            const message = formatIDBError(event.target.error, 'Clear transaction aborted');
            this.onLog('Customer', message, 'error');
            finishError(new Error(message));
          };

          // Resolve ONLY once the transaction commits and close the DB connection.
          txn.oncomplete = () => {
            if (settled) return;
            settled = true;
            this.onLog('Customer', `All rows cleared from "${STORE_NAME}". Connection closed.`, 'info');
            db.close();
            resolve();
          };

          const objectStore = txn.objectStore(STORE_NAME);
          const clearRequest = objectStore.clear();

          clearRequest.onerror = (event) => {
            const message = formatIDBError(event.target.error, 'Clear request failed');
            this.onLog('Customer', message, 'error');
          };
        })
    );
  };

  /**
   * Populate the Customer database with an initial set of customer data.
   *
   * Defect 1 fix: Writes rows in a dedicated readwrite transaction inside `onsuccess`
   * (after `_openDB()` finishes), so Load DB works both on first run and after Clear DB.
   * Defect 3 fix: Returns a Promise resolving on `txn.oncomplete`.
   * Defect 4 fix: Closes `db` on completion, error, or abort.
   * Defect 6 fix: Uses `objectStore.put()` for idempotent upserts by `userid` and
   * surfaces unique `email` `ConstraintError` details cleanly.
   *
   * @param {Array<object>} customerData Data to add
   * @memberof Customer
   * @returns {Promise<number>} Number of customer rows written
   */
  initialLoad = (customerData) => {
    return this._openDB().then(
      (db) =>
        new Promise((resolve, reject) => {
          let settled = false;
          let lastRequestError = null;

          const finishError = (err) => {
            if (settled) return;
            settled = true;
            db.close();
            reject(err);
          };

          this.onLog(
            'Customer',
            `Starting readwrite transaction to put ${customerData.length} customer record(s)...`,
            'info'
          );

          const txn = db.transaction(STORE_NAME, 'readwrite');

          txn.onerror = (event) => {
            const err = lastRequestError || event.target.error;
            const message = formatIDBError(err, 'Load transaction failed');
            this.onLog('Customer', message, 'error');
            finishError(new Error(message));
          };

          txn.onabort = (event) => {
            const err = lastRequestError || event.target.error;
            const message = formatIDBError(err, 'Load transaction aborted');
            this.onLog('Customer', message, 'error');
            finishError(new Error(message));
          };

          txn.oncomplete = () => {
            if (settled) return;
            settled = true;
            this.onLog(
              'Customer',
              `Loaded ${customerData.length} customer record(s) into "${STORE_NAME}". Connection closed.`,
              'info'
            );
            db.close();
            resolve(customerData.length);
          };

          const objectStore = txn.objectStore(STORE_NAME);
          customerData.forEach((customer) => {
            const putRequest = objectStore.put(customer);
            putRequest.onerror = (event) => {
              lastRequestError = event.target.error;
              const message = formatIDBError(
                lastRequestError,
                `Failed to put customer "${customer.userid}"`
              );
              this.onLog('Customer', message, 'error');
            };
          });
        })
    );
  };

  /**
   * Query all customer rows from the database.
   *
   * Defect 3 & 4 fix: Returns a Promise resolving with the retrieved array on
   * `txn.oncomplete`, handles request/transaction errors, and closes `db`.
   *
   * @memberof Customer
   * @returns {Promise<Array<object>>}
   */
  queryAllRows = () => {
    return this._openDB().then(
      (db) =>
        new Promise((resolve, reject) => {
          let settled = false;
          let rows = [];

          const finishError = (err) => {
            if (settled) return;
            settled = true;
            db.close();
            reject(err);
          };

          this.onLog('Customer', `Starting readonly transaction to query "${STORE_NAME}"...`, 'info');
          const txn = db.transaction(STORE_NAME, 'readonly');

          txn.onerror = (event) => {
            const message = formatIDBError(event.target.error, 'Query transaction failed');
            this.onLog('Customer', message, 'error');
            finishError(new Error(message));
          };

          txn.onabort = (event) => {
            const message = formatIDBError(event.target.error, 'Query transaction aborted');
            this.onLog('Customer', message, 'error');
            finishError(new Error(message));
          };

          txn.oncomplete = () => {
            if (settled) return;
            settled = true;
            this.onLog(
              'Customer',
              `Query completed with ${rows.length} row(s). Connection closed.`,
              'info'
            );
            db.close();
            resolve(rows);
          };

          const objectStore = txn.objectStore(STORE_NAME);
          const getAllRequest = objectStore.getAll();

          getAllRequest.onerror = (event) => {
            const message = formatIDBError(event.target.error, 'Query request failed');
            this.onLog('Customer', message, 'error');
          };

          getAllRequest.onsuccess = (event) => {
            rows = event.target.result || [];
          };
        })
    );
  };
}
