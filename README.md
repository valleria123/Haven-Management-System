# Haven-Management-System
A full-stack Paying Guest (PG) Management System featuring role-based authentication, room allocation, and maintenance issue tracking for wardens and students.
# Haven — PG Management System

## Key Features

### Warden (Admin) Portal
* **Student Account Management:** Create and manage login credentials for incoming students.
* **Room Management:** Add new rooms, remove rooms, and monitor room availability.
* **Room Allocation:** Assign students to specific rooms seamlessly.
* **Maintenance Tracking:** Receive maintenance and facility complaints from students and update their resolution status.

### Student Portal
* **Role-Based Login:** Sign in securely using credentials provided by the warden.
* **Issue Reporting:** Submit maintenance or room-related issues directly to the warden.
* **Real-Time Status Tracking:** Check the current progress and status of submitted complaints.

## Tech Stack
* **Frontend:** React, Vite, JavaScript, HTML, CSS
* **Backend:** Node.js, Express.js
* **Database:** SQLite / Local Database (`database.js`)

## Project Structure

```text
Haven-Management-System/
└── hostel-management-system/
    ├── backend/
    │   ├── database.js       # Database schema and connection setup
    │   ├── server.js         # Express API routes and business logic
    │   └── package.json      # Backend dependencies
    └── frontend/
        ├── src/              # React components and pages
        ├── index.html        # Entry HTML file
        └── package.json      # Frontend dependencies
```

## Getting Started

### Prerequisites
* [Node.js](https://nodejs.org) installed on your machine

### 1. Clone the Repository
```bash
git clone https://github.com
cd Haven-Management-System/hostel-management-system
```

### 2. Setup and Run the Backend
```bash
cd backend
npm install
# Create a .env file in the backend folder for your port and secret keys
node server.js
```

### 3. Setup and Run the Frontend
Open a new terminal window and run:
```bash
cd hostel-management-system/frontend
npm install
npm run dev
```

## Future Enhancements
* Automated monthly rent calculation and payment status tracking
* Email or SMS notifications when an issue status is updated
* Notice board / announcement feed for wardens to broadcast updates to all students
