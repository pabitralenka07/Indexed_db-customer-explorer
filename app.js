/**
 * Your First DB App — UI Controller, State Machine & Event Handlers
 *
 * SECURITY NOTE:
 * IndexedDB is unsecured client-side browser storage. Never store confidential
 * information or personal identifying information (PII) here. All records in
 * SAMPLE_CUSTOMERS are fake demo data.
 */

const DBNAME = 'customer_db';
const MAX_LOG_ENTRIES = 500;

const APP_STATES = Object.freeze({
  INITIAL: 'INITIAL',
  LOAD_CLICKED: 'LOAD_CLICKED',
  QUERY_CLICKED: 'QUERY_CLICKED',
  CLEAR_CLICKED: 'CLEAR_CLICKED',
});

/**
 * Declarative button state table matching the specification:
 * | State               | Load DB  | Query DB | Clear DB |
 * | Initial App display | enabled  | enabled  | disabled |
 * | Load DB clicked     | disabled | enabled  | enabled  |
 * | Query DB clicked    | disabled | enabled  | enabled  |
 * | Clear DB clicked    | enabled  | enabled  | disabled |
 */
const BUTTON_STATE_TABLE = Object.freeze({
  [APP_STATES.INITIAL]: {
    label: 'Initial App display',
    loadEnabled: true,
    queryEnabled: true,
    clearEnabled: false,
  },
  [APP_STATES.LOAD_CLICKED]: {
    label: 'Load DB clicked',
    loadEnabled: false,
    queryEnabled: true,
    clearEnabled: true,
  },
  [APP_STATES.QUERY_CLICKED]: {
    label: 'Query DB clicked',
    loadEnabled: false,
    queryEnabled: true,
    clearEnabled: true,
  },
  [APP_STATES.CLEAR_CLICKED]: {
    label: 'Clear DB clicked',
    loadEnabled: true,
    queryEnabled: true,
    clearEnabled: false,
  },
});

const STATUS_KINDS = Object.freeze({
  IDLE: 'idle',
  BUSY: 'busy',
  SUCCESS: 'success',
  WARNING: 'warning',
  ERROR: 'error',
});

const SAMPLE_CUSTOMERS = [
  {
    userid: '444',
    name: 'Bill',
    email: 'bill@company.com',
    lastOrderDate: '2026-11-18',
    totalSales: 12450.75,
  },
  {
    userid: '555',
    name: 'Donna',
    email: 'donna@home.org',
    lastOrderDate: '2026-12-02',
    totalSales: 18920.5,
  },
  {
    userid: '666',
    name: 'Alex',
    email: 'alex.demo@example.com',
    lastOrderDate: '2026-10-29',
    totalSales: 8340.0,
  },
  {
    userid: '777',
    name: 'Maya',
    email: 'maya.demo@example.com',
    lastOrderDate: '2026-12-09',
    totalSales: 24110.25,
  },
];

const dom = {
  loadBtn: document.getElementById('load-db-btn'),
  queryBtn: document.getElementById('query-db-btn'),
  clearBtn: document.getElementById('clear-db-btn'),
  stateLabel: document.getElementById('state-label'),
  notificationBox: document.getElementById('notification-box'),
  notificationText: document.getElementById('notification-text'),
  notificationBadge: document.getElementById('notification-badge'),
  notificationTime: document.getElementById('notification-time'),
  resultsContainer: document.getElementById('query-results'),
  resultsCount: document.getElementById('results-count'),
  logOutput: document.getElementById('log-output'),
  logCount: document.getElementById('log-count'),
};

let currentAppState = APP_STATES.INITIAL;
let operationInFlight = false;

const formatTime = (date = new Date()) =>
  date.toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

const formatOrderDate = (isoDate) => {
  if (!isoDate) return '—';
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return isoDate;
  // Construct local calendar date without UTC off-by-one shift
  const localDate = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(localDate);
};

const formatCurrency = (amount) => {
  const value = Number(amount);
  if (Number.isNaN(value)) return '$0.00';
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: 'USD',
  }).format(value);
};

/**
 * Centralized logger: appends timestamped DOM nodes (never innerHTML) to the
 * scrollable log panel, caps entries at MAX_LOG_ENTRIES, and auto-scrolls.
 */
const logger = (source, message, level = 'info') => {
  if (!dom.logOutput) return;

  const entry = document.createElement('div');
  entry.className = `log-entry level-${level}`;

  const timeSpan = document.createElement('span');
  timeSpan.className = 'log-time';
  timeSpan.textContent = formatTime();

  const sourceSpan = document.createElement('span');
  const sourceClass =
    level === 'error'
      ? 'source-error'
      : level === 'notify'
        ? 'source-notify'
        : source === 'Customer'
          ? 'source-customer'
          : 'source-app';
  sourceSpan.className = `log-source ${sourceClass}`;
  sourceSpan.textContent = source;

  const msgSpan = document.createElement('span');
  msgSpan.className = 'log-message';
  msgSpan.textContent = message;

  entry.append(timeSpan, sourceSpan, msgSpan);
  dom.logOutput.appendChild(entry);

  while (dom.logOutput.children.length > MAX_LOG_ENTRIES) {
    dom.logOutput.removeChild(dom.logOutput.firstElementChild);
  }

  if (dom.logCount) {
    dom.logCount.textContent = `${dom.logOutput.children.length} / ${MAX_LOG_ENTRIES}`;
  }

  dom.logOutput.scrollTop = dom.logOutput.scrollHeight;
};

/**
 * Centralized notification helper: updates the Notification Panel (using
 * role="alert" for errors or role="status" otherwise) and mirrors every
 * message into the running log history.
 */
const notify = (message, kind = STATUS_KINDS.IDLE) => {
  const badgeConfig = {
    [STATUS_KINDS.IDLE]: { label: 'Ready', badgeClass: 'status-idle', boxClass: '' },
    [STATUS_KINDS.BUSY]: { label: 'Working', badgeClass: 'status-busy', boxClass: 'is-busy' },
    [STATUS_KINDS.SUCCESS]: {
      label: 'Done',
      badgeClass: 'status-success',
      boxClass: 'is-success',
    },
    [STATUS_KINDS.WARNING]: {
      label: 'Empty',
      badgeClass: 'status-warning',
      boxClass: 'is-warning',
    },
    [STATUS_KINDS.ERROR]: { label: 'Error', badgeClass: 'status-error', boxClass: 'is-error' },
  };

  const config = badgeConfig[kind] || badgeConfig[STATUS_KINDS.IDLE];

  if (dom.notificationBox) {
    dom.notificationBox.className = `notification-box ${config.boxClass}`.trim();
    if (kind === STATUS_KINDS.ERROR) {
      dom.notificationBox.setAttribute('role', 'alert');
      dom.notificationBox.setAttribute('aria-live', 'assertive');
    } else {
      dom.notificationBox.setAttribute('role', 'status');
      dom.notificationBox.setAttribute('aria-live', 'polite');
    }
  }

  if (dom.notificationText) {
    dom.notificationText.textContent = message;
  }

  if (dom.notificationTime) {
    dom.notificationTime.textContent = formatTime();
  }

  if (dom.notificationBadge) {
    dom.notificationBadge.className = `status-badge ${config.badgeClass}`;
    dom.notificationBadge.textContent = config.label;
  }

  logger('NOTIFY', message, kind === STATUS_KINDS.ERROR ? 'error' : 'notify');
};

/**
 * Disable all control buttons while an async DB operation is in flight
 * to prevent concurrent or double-click execution.
 */
const disableAllButtonsForOperation = () => {
  dom.loadBtn.disabled = true;
  dom.queryBtn.disabled = true;
  dom.clearBtn.disabled = true;
};

/**
 * Apply one of the named states in BUTTON_STATE_TABLE.
 */
const setButtonState = (state) => {
  const spec = BUTTON_STATE_TABLE[state];
  if (!spec) return;

  currentAppState = state;
  dom.loadBtn.disabled = !spec.loadEnabled;
  dom.queryBtn.disabled = !spec.queryEnabled;
  dom.clearBtn.disabled = !spec.clearEnabled;

  if (dom.stateLabel) {
    dom.stateLabel.textContent = spec.label;
  }

  logger(
    'App',
    `Button state -> "${spec.label}" (Load: ${spec.loadEnabled ? 'enabled' : 'disabled'}, Query: ${spec.queryEnabled ? 'enabled' : 'disabled'}, Clear: ${spec.clearEnabled ? 'enabled' : 'disabled'}).`
  );
};

/**
 * Render an empty-state message in the Query Results area via DOM APIs.
 */
const renderEmptyResults = (message) => {
  dom.resultsCount.textContent = '0 rows';
  dom.resultsContainer.replaceChildren();

  const emptyEl = document.createElement('p');
  emptyEl.className = 'empty-state';
  emptyEl.textContent = message;
  dom.resultsContainer.appendChild(emptyEl);
};

/**
 * Render customer rows in a semantic <table> using textContent only (no innerHTML).
 */
const renderCustomerTable = (customers) => {
  if (!customers || customers.length === 0) {
    renderEmptyResults('No customers to display');
    return;
  }

  dom.resultsCount.textContent = `${customers.length} ${customers.length === 1 ? 'row' : 'rows'}`;
  dom.resultsContainer.replaceChildren();

  const table = document.createElement('table');
  table.className = 'results-table';

  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  const columns = [
    { label: 'User ID', numeric: false },
    { label: 'Name', numeric: false },
    { label: 'Email', numeric: false },
    { label: 'Last Order Date', numeric: false },
    { label: 'Total Sales (YTD)', numeric: true },
  ];

  columns.forEach((col) => {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = col.label;
    if (col.numeric) {
      th.className = 'numeric-cell';
    }
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);

  const tbody = document.createElement('tbody');
  customers.forEach((customer) => {
    const row = document.createElement('tr');

    const cells = [
      { value: customer.userid, numeric: false },
      { value: customer.name, numeric: false },
      { value: customer.email, numeric: false },
      { value: formatOrderDate(customer.lastOrderDate), numeric: false },
      { value: formatCurrency(customer.totalSales), numeric: true },
    ];

    cells.forEach((cell) => {
      const td = document.createElement('td');
      td.textContent = String(cell.value ?? '');
      if (cell.numeric) {
        td.className = 'numeric-cell';
      }
      row.appendChild(td);
    });

    tbody.appendChild(row);
  });

  table.append(thead, tbody);
  dom.resultsContainer.appendChild(table);
};

/**
 * Run an async DB operation with in-flight button locking and error recovery.
 */
const runDatabaseOperation = async (targetState, operationFn) => {
  if (operationInFlight) return;
  operationInFlight = true;
  const previousState = currentAppState;
  disableAllButtonsForOperation();

  try {
    await operationFn();
    setButtonState(targetState);
  } catch (error) {
    notify(error.message || 'Database operation failed.', STATUS_KINDS.ERROR);
    setButtonState(previousState);
  } finally {
    operationInFlight = false;
  }
};

/**
 * Clear all customer data from the database.
 */
const clearDB = async () => {
  await runDatabaseOperation(APP_STATES.CLEAR_CLICKED, async () => {
    logger('App', 'clearDB handler invoked.');
    notify('Clearing database...', STATUS_KINDS.BUSY);

    const customer = new Customer(DBNAME, logger);
    await customer.removeAllRows();

    renderEmptyResults('No customers to display');
    notify('Database cleared: all customers removed.', STATUS_KINDS.SUCCESS);
  });
};

/**
 * Add customer data to the database.
 */
const loadDB = async () => {
  await runDatabaseOperation(APP_STATES.LOAD_CLICKED, async () => {
    logger('App', 'loadDB handler invoked.');
    notify('Loading database...', STATUS_KINDS.BUSY);

    const customer = new Customer(DBNAME, logger);
    const loadedCount = await customer.initialLoad(SAMPLE_CUSTOMERS);

    notify(`Database loaded: ${loadedCount} customers.`, STATUS_KINDS.SUCCESS);
  });
};

/**
 * Query and display all customer rows from the database.
 */
const queryDB = async () => {
  await runDatabaseOperation(APP_STATES.QUERY_CLICKED, async () => {
    logger('App', 'queryDB handler invoked.');
    notify('Querying database...', STATUS_KINDS.BUSY);

    const customer = new Customer(DBNAME, logger);
    const rows = await customer.queryAllRows();

    renderCustomerTable(rows);
    if (rows.length === 0) {
      notify('Query complete: 0 customers found.', STATUS_KINDS.WARNING);
    } else {
      notify(`Query complete: ${rows.length} customer(s) retrieved.`, STATUS_KINDS.SUCCESS);
    }
  });
};

/**
 * Initialize UI event listeners and inspect IndexedDB on page load.
 *
 * Because IndexedDB persists across browser sessions, startup checks the
 * actual row count: if records already exist from a prior session, the app
 * starts in the "Load DB clicked" state (Load disabled, Query/Clear enabled);
 * otherwise it starts in "Initial App display" (Load/Query enabled, Clear disabled).
 */
const initApp = async () => {
  dom.loadBtn.addEventListener('click', loadDB);
  dom.queryBtn.addEventListener('click', queryDB);
  dom.clearBtn.addEventListener('click', clearDB);

  if (!window.indexedDB) {
    disableAllButtonsForOperation();
    dom.stateLabel.textContent = 'IndexedDB unsupported';
    notify(
      'IndexedDB is not supported in this browser. Database operations are unavailable.',
      STATUS_KINDS.ERROR
    );
    return;
  }

  logger('App', 'Checking persisted IndexedDB records on startup...');
  disableAllButtonsForOperation();

  try {
    const customer = new Customer(DBNAME, logger);
    const existingRows = await customer.queryAllRows();

    if (existingRows.length > 0) {
      setButtonState(APP_STATES.LOAD_CLICKED);
      notify(
        `Session restored: ${existingRows.length} customer(s) already in database. Click Query DB to display them.`,
        STATUS_KINDS.IDLE
      );
    } else {
      setButtonState(APP_STATES.INITIAL);
      notify('Ready. Click Load DB to populate sample customers or Query DB to inspect.', STATUS_KINDS.IDLE);
    }
  } catch (error) {
    setButtonState(APP_STATES.INITIAL);
    notify(`Startup check failed: ${error.message}`, STATUS_KINDS.ERROR);
  }
};

document.addEventListener('DOMContentLoaded', initApp);
