AttendanceManager_Twilio
Live Demo

Backend:
https://attendancemanager-twilio.onrender.com/
Frontend:
https://attendance-manager-twilio.vercel.app/

Overview
-------------
Attendance Manager Plus is a web-based attendance system with SMS notifications for absentees. Built with Node.js, Express, MongoDB, and Twilio.

Features
---------------
Track student attendance daily

Update student status: Present, Absent, Late

Automatic date updates at midnight

Send SMS notifications to absent students

Responsive web dashboard

Tech Stack
---------------
Backend: Node.js, Express

Database: MongoDB Atlas

SMS Service: Twilio

Scheduler: node-schedule

Frontend: HTML, Bootstrap, JavaScript

Installation
------------------
Clone the repo:

git clone <repository_url>
cd <repository_folder>


Install dependencies:
--------------------
npm install


Create a .env file in the root:
---------------------------
MONGO_URI=your_mongodb_connection_string
TWILIO_ACCOUNT_SID=your_twilio_account_sid
TWILIO_AUTH_TOKEN=your_twilio_auth_token
TWILIO_PHONE_NUMBER=your_twilio_phone_number
PORT=5000


Start the server:
-------------
npm start


Open the frontend at:
----------------------
http://localhost:5000

API Endpoints
-------------------------
GET /api/students – Fetch today’s students

PUT /api/attendance/:id – Update student attendance

POST /api/send-sms – Send SMS to absent students

Usage
-----------
Open the dashboard in a browser.

View the current date and student list.

Update attendance using the dropdown menu.

Click Send SMS to Absentees to notify absentees.

Notes
------------
The server updates all student dates at midnight automatically.

Ensure your Twilio credentials are correct for SMS functionality.

MongoDB Atlas must allow connections from your IP or cloud server.

License
-------------
MIT License
