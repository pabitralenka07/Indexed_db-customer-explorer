<div align="center">

# IndexedDB Customer Explorer: Interactive Browser-Native Database Workbench

[![GitHub Repo](https://img.shields.io/badge/GitHub-Indexed__db--customer--explorer-181717?style=flat&logo=github&logoColor=white)](https://github.com/pabitralenka07/Indexed_db-customer-explorer)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![HTML5](https://img.shields.io/badge/HTML5-Semantic_Markup-E34F26?style=flat&logo=html5&logoColor=white)](index.html)
[![CSS3](https://img.shields.io/badge/CSS3-Responsive_Grid-1572B6?style=flat&logo=css3&logoColor=white)](styles.css)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES6%2B_Vanilla-F7DF1E?style=flat&logo=javascript&logoColor=black)](app.js)
[![IndexedDB](https://img.shields.io/badge/Storage-IndexedDB_v1-0F766E?style=flat&logo=databricks&logoColor=white)](customer.js)

**A zero-dependency browser-native IndexedDB explorer built with semantic HTML5, responsive CSS3, and modular ES6+ JavaScript to demonstrate transactions, object stores, indexes, and cross-session persistence.**

<!-- TODO: Add Live Demo URL once hosted (e.g., GitHub Pages) -->
[Architecture](#-system-architecture) • [Quick Start](#-quick-start-local-development) • [Security](#-security--compliance)

</div>

---

## 📋 Table of Contents

- [🚀 Overview](#-overview)
- [✨ Key Features](#-key-features)
- [🏗️ System Architecture](#-system-architecture)
- [💻 Technology Stack](#-technology-stack)
- [📂 Project Directory Structure](#-project-directory-structure)
- [⚡ Quick Start (Local Development)](#-quick-start-local-development)
- [🔒 Security & Compliance](#-security--compliance)
- [🤝 Contributing](#-contributing)
- [📄 License](#-license)
- [🙏 Acknowledgments](#-acknowledgments)
- [👤 Author](#-author)

---

## 🚀 Overview

IndexedDB Customer Explorer ("Your First DB App") provides an interactive sandbox for inspecting how browser-native IndexedDB storage behaves across transactions and page reloads without any frameworks or build tools.

- **Explore IndexedDB Transactions**: Step through `readwrite` and `readonly` transactions backed by a dedicated `Customer` data access class (`customer.js`).
- **Observe Live State Transitions**: Watch UI controls respond deterministically to database actions (`Initial App display`, `Load DB clicked`, `Query DB clicked`, and `Clear DB clicked`) via `BUTTON_STATE_TABLE`.
- **Trace Every Lifecycle Event**: Monitor real-time `onupgradeneeded`, `onversionchange`, `onblocked`, transaction completion, and notification events in an auto-scrolling execution log.
- **Persist Across Sessions**: Reload the page after seeding data to see startup inspection restore the active session state directly from IndexedDB.

<!-- TODO: Add application screenshot(s) here once captured -->

---

## ✨ Key Features

### 1. Promise-Wrapped IndexedDB Data Access (`customer.js`)
- **Centralized Schema Initialization**: `_openDB()` opens `customer_db` at `DB_VERSION = 1` and creates the `customers` object store (`keyPath: 'userid'`) with a non-unique `name` index and a unique `email` index inside `onupgradeneeded`.
- **Cross-Tab Version Safety**: Handles `request.onblocked` rejections and attaches `db.onversionchange` on open connections so schema upgrades or deletions in another tab close the connection cleanly without hanging.
- **Commit-Safe Transactions**: `initialLoad()`, `queryAllRows()`, and `removeAllRows()` resolve Promises strictly inside `txn.oncomplete` and close the database connection on completion, error, or abort via a `settled` guard.
- **Idempotent Upserts & Constraint Reporting**: `initialLoad()` uses `objectStore.put()` for upserts by `userid` and captures `lastRequestError` so `ConstraintError` violations on the unique `email` index surface descriptive messages through `formatIDBError()`.

### 2. Deterministic UI State Machine & Concurrency Guard (`app.js`)
- **Declarative Button Matrix**: `BUTTON_STATE_TABLE` controls `Load DB`, `Query DB`, and `Clear DB` disabled states across `INITIAL`, `LOAD_CLICKED`, `QUERY_CLICKED`, and `CLEAR_CLICKED`.
- **In-Flight Operation Lock**: `runDatabaseOperation()` sets `operationInFlight = true` and disables all three action buttons during async IndexedDB transactions, restoring `previousState` if a transaction fails.
- **Session Restoration on Startup**: `initApp()` runs `customer.queryAllRows()` on `DOMContentLoaded` and switches into `LOAD_CLICKED` when persisted records already exist in `customer_db`.

### 3. Live Execution Log, Notifications & Formatting
- **Bounded Execution Log**: `logger()` prepends timestamps (`HH:MM:SS` 24-hour format) and color-coded source badges (`App`, `Customer`, `NOTIFY`) into `#log-output`, capping history at `MAX_LOG_ENTRIES = 500` entries.
- **Status Notification Panel**: `notify()` updates `#notification-box` and `#notification-badge` across five visual states (`idle`, `busy`, `success`, `warning`, `error`) and logs every notification.
- **Timezone-Safe Formatting**: `formatOrderDate()` splits `YYYY-MM-DD` strings into local `Date(year, month - 1, day)` instances to prevent UTC midnight off-by-one shifts, while `formatCurrency()` formats USD totals using `Intl.NumberFormat`.

### 4. Responsive, Accessible Layout (`index.html`, `styles.css`)
- **Adaptive CSS Grid**: Uses `.top-grid` and `.workspace-grid` layouts that collapse into a single column at `max-width: 900px` and stack full-width action buttons at `max-width: 480px`.
- **Sticky Results Table**: Renders queried customer rows into a semantic `<table>` (`thead th` sticky header, `scope="col"`, right-aligned monospace numeric cells for `Total Sales (YTD)`).

---

## 🏗️ System Architecture

```text
+------------------------------------------------------------------------+
|                        index.html + styles.css                         |
|   Control Panel  |  Notification Panel  |  Query Results  |  Log Panel |
+------------------------------------+-----------------------------------+
                                     | DOM events & textContent updates
                                     v
+------------------------------------------------------------------------+
|                                app.js                                  |
|  initApp() -> runDatabaseOperation() -> BUTTON_STATE_TABLE             |
|  notify()  -> logger() (max 500 DOM entries)                           |
|  renderCustomerTable() / renderEmptyResults()                          |
+------------------------------------+-----------------------------------+
                                     | Promise API (initialLoad,
                                     | queryAllRows, removeAllRows)
                                     v
+------------------------------------------------------------------------+
|                              customer.js                               |
|  Customer._openDB() -> onupgradeneeded / onblocked / onversionchange   |
|  IDBTransaction ('readwrite' | 'readonly') -> txn.oncomplete           |
+------------------------------------+-----------------------------------+
                                     | window.indexedDB API
                                     v
+------------------------------------------------------------------------+
|                 Browser Storage: IndexedDB ("customer_db")             |
|  Object Store: "customers" (keyPath: "userid")                         |
|  Indexes: "name" (non-unique), "email" (unique)                        |
+------------------------------------------------------------------------+
```

---

## 💻 Technology Stack

| Layer | Technologies | Responsibility |
| :--- | :--- | :--- |
| Frontend Markup | HTML5 (`index.html`) | Semantic page structure, ARIA live regions, deferred script loading |
| Styling | CSS3 (`styles.css`) | CSS custom properties, responsive Grid/Flexbox layouts, focus rings |
| Application Logic | Vanilla JavaScript ES6+ (`app.js`) | UI state machine, concurrency guard, DOM table rendering, log buffer |
| Data Access | Vanilla JavaScript ES6+ (`customer.js`) | Promise-based IndexedDB wrapper (`Customer` class) and error formatting |
| Database | Browser `window.indexedDB` (`customer_db`, v`1`) | Persistent client-side object store (`customers`) and secondary indexes |
| Formatting APIs | Browser `Intl.DateTimeFormat`, `Intl.NumberFormat` | Locale-aware calendar date and USD currency formatting |

---

## 📂 Project Directory Structure

```text
Indexed_db-customer-explorer/
├── .gitignore                 # Excludes macOS .DS_Store metadata from Git
├── LICENSE                    # MIT License text (Copyright 2026 Pabitra Lenka)
├── README.md                  # Project documentation and setup guide
├── index.html                 # Main application shell, panels, and semantic landmarks
├── styles.css                 # Theme variables, grid layouts, table/log styles, media queries
├── customer.js                # Customer IndexedDB data access class and schema setup
└── app.js                     # UI controller, state machine, sample data, and logger
```

---

## ⚡ Quick Start (Local Development)

### Prerequisites

- Any modern web browser with `window.indexedDB` support (Chrome, Firefox, Edge, or Safari).
- *(Optional)* `python3` or any static file server to serve the app over `http://localhost` so IndexedDB storage is scoped cleanly to an HTTP origin rather than `file://`.

### 1. Clone the Repository

```bash
# Clone the repository from GitHub
git clone https://github.com/pabitralenka07/Indexed_db-customer-explorer.git

# Enter the project directory
cd Indexed_db-customer-explorer
```

### 2. Serve Locally

```bash
# Start a lightweight local static server on port 8000
python3 -m http.server 8000
```

- **Application URL**: `http://localhost:8000`
- **Sample Dataset**: Clicking **Load DB** seeds 4 fictional records (`SAMPLE_CUSTOMERS` in `app.js` with `userid` values `444`, `555`, `666`, `777`) into `customer_db`.

---

## 🔒 Security & Compliance

- **DOM XSS Prevention**: `renderCustomerTable()`, `renderEmptyResults()`, and `logger()` build elements with `document.createElement()`, `replaceChildren()`, and `textContent` — never `innerHTML`.
- **Client-Side Storage Warning**: `index.html`, `customer.js`, and `app.js` explicitly warn that IndexedDB is unsecured browser storage inspectable via DevTools and must never hold confidential data, credentials, or PII.
- **Accessible Live Regions & Keyboard Navigation**: `#notification-box` switches dynamically between `role="status"` / `aria-live="polite"` and `role="alert"` / `aria-live="assertive"` for errors, `#log-output` uses `role="log"`, scrollable regions include `tabindex="0"`, and `:focus-visible` outlines are styled globally.
- **Browser Capability Guard**: `initApp()` detects missing `window.indexedDB`, disables action buttons, and displays an assertive error banner instead of throwing uncaught runtime errors.

---

## 🤝 Contributing

Contributions are welcome for bug fixes, index-based query extensions, or test coverage.

1. Fork the repository on GitHub.
2. Create a feature branch (`git checkout -b feat/your-feature`).
3. Commit your changes with a clear message (`git commit -m "Add your feature"`).
4. Push to your branch (`git push origin feat/your-feature`) and open a Pull Request.

---

## 📄 License

IndexedDB Customer Explorer is open-source software licensed under the [MIT License](LICENSE).

---

## 🙏 Acknowledgments

- [MDN Web Docs — IndexedDB API](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API) for browser storage specifications and transaction lifecycle semantics.
- [MDN Web Docs — Intl](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl) for built-in locale date and currency formatting APIs.

---

<div align="center">

### 👤 Author

**Pabitra Lenka**

[![GitHub](https://img.shields.io/badge/GitHub-pabitralenka07-181717?style=flat&logo=github)](https://github.com/pabitralenka07)
<!-- TODO: add LinkedIn / portfolio / email -->

⭐ If you find this project useful, please give it a star!

</div>
