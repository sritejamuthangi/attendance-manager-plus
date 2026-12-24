# Attendance Manager Plus

**A Web Application for Efficient Student Attendance Management with SMS Alerts**

Attendance Manager Plus is a simple full stack web application that helps teachers take daily
student attendance, keep date-wise attendance records, track each student's attendance percentage,
and send SMS alerts for absent students.

## Features

- **Student management**: add and delete students (name, roll number, phone number)
- **Date-wise attendance**: mark each student Present, Absent or Late for any date. Changes are saved automatically
- **Quick marking**: mark only the absent or late students, then mark everyone else Present in one click
- **Daily summary**: total, present, absent, late and not-marked counts for the selected date
- **Attendance percentage**: overall attendance % for every student (Late counts as attended). Students below 75% are highlighted in red
- **SMS alerts**: one click sends an SMS to every absent student through Twilio. Each student is alerted only once per day
- **Demo mode**: without Twilio keys, the SMS text is printed in the server console, so the app can still be demonstrated

## Tech Stack

| Layer    | Technology                       |
|----------|----------------------------------|
| Frontend | HTML, Bootstrap 5, JavaScript    |
| Backend  | Node.js, Express                 |
| Database | MongoDB (MongoDB Atlas or local) |
| SMS      | Twilio                           |

## Project Structure

```
attendance-manager-plus/
├── public/
│   ├── index.html     # Dashboard page
│   ├── script.js      # Frontend logic (calls the API)
│   └── favicon.svg    # App icon
├── server.js          # Express server: REST API, MongoDB and Twilio SMS
├── .env.example       # Sample environment variables
└── package.json
```

## Setup

1. Install [Node.js](https://nodejs.org) (v20.19 or newer).
2. Install dependencies:
   ```
   npm install
   ```
3. Copy `.env.example` to `.env` and fill in your values:
   ```
   MONGO_URI=your_mongodb_connection_string
   TWILIO_ACCOUNT_SID=your_twilio_account_sid
   TWILIO_AUTH_TOKEN=your_twilio_auth_token
   TWILIO_PHONE_NUMBER=your_twilio_phone_number
   PORT=5000
   ```
   The Twilio values are optional. Leave them empty to run in demo mode.
4. Start the server:
   ```
   npm start
   ```
5. Open http://localhost:5000 in your browser.

## How to Use

1. Add students with the **Add Student** form. Enter the phone number with the country code, e.g. `+919876543210`.
2. Pick a date (today is selected by default).
3. Mark the absent or late students with the **Status** dropdown.
4. Click **Mark Remaining as Present** to mark all other students present.
5. Click **Send SMS to Absentees** to send SMS alerts to the absent students.

## API Endpoints

| Method | Endpoint                        | Description                                                    |
|--------|---------------------------------|----------------------------------------------------------------|
| GET    | `/api/students?date=YYYY-MM-DD` | Students with their status on that date and attendance %       |
| POST   | `/api/students`                 | Add a student `{ name, rollNumber, phoneNumber }`              |
| DELETE | `/api/students/:id`             | Delete a student and their attendance records                  |
| PUT    | `/api/attendance`               | Save attendance `{ date, records: [{ studentId, status }] }`   |
| POST   | `/api/send-sms`                 | Send SMS alerts to students marked absent on a date `{ date }` |

## Database

MongoDB database `attendance_manager`:

- **students**: `{ name, rollNumber, phoneNumber, createdAt }`
- **attendance**: `{ studentId, date, status, smsSent, updatedAt }` (one record per student per day)

## Notes

- Twilio trial accounts can send SMS only to verified phone numbers.
- With MongoDB Atlas, allow your IP address (or your hosting server) under **Network Access**.

## License

MIT License
