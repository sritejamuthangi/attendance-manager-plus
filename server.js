// Attendance Manager Plus
// A Web Application for Efficient Student Attendance Management with SMS Alerts
// Backend: Node.js + Express + MongoDB, SMS alerts via Twilio

require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const twilio = require('twilio');
const { MongoClient, ObjectId } = require('mongodb');

const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017';
const STATUSES = ['Present', 'Absent', 'Late'];

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// MongoDB collections (connected in start())
let students;   // { name, rollNumber, phoneNumber, createdAt }
let attendance; // { studentId (text), date: 'YYYY-MM-DD', status, smsSent, updatedAt } - one record per student per day

// ---------------- SMS alerts (Twilio) ----------------
// Without Twilio keys in .env the app runs in "demo mode":
// the SMS text is printed in this console instead of being sent.
const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER } = process.env;
const smsClient =
  (TWILIO_ACCOUNT_SID || '').startsWith('AC') && TWILIO_AUTH_TOKEN && TWILIO_PHONE_NUMBER
    ? twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)
    : null;

async function sendSms(to, body) {
  if (!smsClient) {
    console.log(`[DEMO SMS] To ${to}: ${body}`);
    return;
  }
  await smsClient.messages.create({ from: TWILIO_PHONE_NUMBER, to, body });
}

// ---------------- Helpers ----------------
const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value);
const formatDate = (date) => date.split('-').reverse().join('-'); // 2024-02-01 -> 01-02-2024

// A student's _id can be an ObjectId or plain text (older data), so search for both forms
function idsFor(value) {
  const id = String(value);
  return /^[a-f\d]{24}$/i.test(id) ? [id, new ObjectId(id)] : [id];
}

// Wraps a route so any error is returned as a JSON message
const route = (handler) => async (req, res) => {
  try {
    await handler(req, res);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error: ' + err.message });
  }
};

// ---------------- API ----------------

// All students with their status on the given date and their overall attendance %
app.get('/api/students', route(async (req, res) => {
  const { date } = req.query;
  if (!isDate(date)) return res.status(400).json({ message: 'A valid date (YYYY-MM-DD) is required' });

  const studentList = await students
    .find()
    .sort({ rollNumber: 1 })
    .collation({ locale: 'en', numericOrdering: true })
    .toArray();
  const dayRecords = await attendance.find({ date }).toArray();
  const totals = await attendance.aggregate([
    {
      $group: {
        _id: '$studentId',
        total: { $sum: 1 },
        attended: { $sum: { $cond: [{ $in: ['$status', ['Present', 'Late']] }, 1, 0] } },
      },
    },
  ]).toArray();

  const recordOf = new Map(dayRecords.map((r) => [String(r.studentId), r]));
  const totalsOf = new Map(totals.map((t) => [String(t._id), t]));

  res.json(studentList.map((s) => {
    const record = recordOf.get(String(s._id));
    const { total = 0, attended = 0 } = totalsOf.get(String(s._id)) || {};
    return {
      _id: s._id,
      name: s.name,
      rollNumber: s.rollNumber,
      phoneNumber: s.phoneNumber,
      status: record ? record.status : null, // null = not marked yet
      smsSent: Boolean(record && record.smsSent),
      attended, // days Present or Late
      total,    // days marked
      percentage: total ? Math.round((attended / total) * 100) : null,
    };
  }));
}));

// Add a new student
app.post('/api/students', route(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const rollNumber = String(req.body.rollNumber || '').trim();
  const phoneNumber = String(req.body.phoneNumber || '').replace(/[\s-]/g, '');

  if (!name || !rollNumber || !phoneNumber) {
    return res.status(400).json({ message: 'Name, roll number and phone number are required' });
  }
  if (!/^\+\d{8,15}$/.test(phoneNumber)) {
    return res.status(400).json({ message: 'Phone number must start with the country code, e.g. +919876543210' });
  }
  if (await students.findOne({ rollNumber })) {
    return res.status(409).json({ message: `Roll number ${rollNumber} already exists` });
  }

  await students.insertOne({ name, rollNumber, phoneNumber, createdAt: new Date() });
  res.status(201).json({ message: `${name} added successfully` });
}));

// Delete a student and all of their attendance records
app.delete('/api/students/:id', route(async (req, res) => {
  const ids = idsFor(req.params.id);
  const result = await students.deleteOne({ _id: { $in: ids } });
  if (result.deletedCount === 0) return res.status(404).json({ message: 'Student not found' });

  await attendance.deleteMany({ studentId: { $in: ids } });
  res.json({ message: 'Student deleted' });
}));

// Save attendance for a date. Body: { date, records: [{ studentId, status }] }
app.put('/api/attendance', route(async (req, res) => {
  const { date, records } = req.body;
  if (!isDate(date) || !Array.isArray(records) || records.length === 0) {
    return res.status(400).json({ message: 'A valid date and at least one record are required' });
  }
  const isValid = (r) => r && typeof r.studentId === 'string' && r.studentId && STATUSES.includes(r.status);
  if (!records.every(isValid)) {
    return res.status(400).json({ message: `Each record needs a studentId and a status (${STATUSES.join(', ')})` });
  }

  // Insert or update one record per student for this date (studentId is saved as text)
  await attendance.bulkWrite(records.map((r) => ({
    updateOne: {
      filter: { studentId: r.studentId, date },
      update: { $set: { status: r.status, updatedAt: new Date() } },
      upsert: true,
    },
  })));
  res.json({ message: `Attendance saved for ${records.length} student(s)` });
}));

// Send SMS alerts to students marked Absent on the given date (only once per student per day)
app.post('/api/send-sms', route(async (req, res) => {
  const { date } = req.body;
  if (!isDate(date)) return res.status(400).json({ message: 'A valid date (YYYY-MM-DD) is required' });

  const absentRecords = await attendance.find({ date, status: 'Absent' }).toArray();
  const pending = absentRecords.filter((r) => !r.smsSent);
  if (absentRecords.length === 0) return res.json({ message: 'No students are marked absent on this date' });
  if (pending.length === 0) return res.json({ message: 'SMS alerts were already sent to all absentees for this date' });

  const absentees = await students.find({ _id: { $in: pending.flatMap((r) => idsFor(r.studentId)) } }).toArray();
  const studentOf = new Map(absentees.map((s) => [String(s._id), s]));

  let sent = 0;
  let failed = 0;
  let lastError = '';
  for (const record of pending) {
    const student = studentOf.get(String(record.studentId));
    if (!student) continue;

    const text = `Attendance Alert: ${student.name} (Roll No: ${student.rollNumber}) ` +
      `was marked ABSENT on ${formatDate(date)}. - Attendance Manager Plus`;
    try {
      await sendSms(student.phoneNumber, text);
      if (smsClient) await attendance.updateOne({ _id: record._id }, { $set: { smsSent: true } });
      sent++;
    } catch (err) {
      console.error(`SMS to ${student.phoneNumber} failed:`, err.message);
      failed++;
      lastError = err.message;
    }
  }

  if (!smsClient) {
    return res.json({
      message: `Demo mode: ${sent} SMS alert(s) printed in the server console. Add Twilio keys in .env to send real SMS.`,
    });
  }
  if (failed > 0) {
    return res.status(502).json({ message: `SMS sent: ${sent}, failed: ${failed}. Last error: ${lastError}` });
  }
  res.json({ message: `SMS alert sent to ${sent} absent student(s)` });
}));

// ---------------- Start ----------------
async function start() {
  const client = await MongoClient.connect(MONGO_URI);
  const db = client.db('attendance_manager');
  students = db.collection('students');
  attendance = db.collection('attendance');
  await attendance.createIndex({ date: 1, studentId: 1 }, { unique: true });
  // Earlier versions saved studentId as an ObjectId: convert those records to text (does nothing once done)
  await attendance
    .updateMany({ studentId: { $type: 'objectId' } }, [{ $set: { studentId: { $toString: '$studentId' } } }])
    .catch((err) => console.error('Could not convert old attendance records:', err.message));
  console.log('Connected to MongoDB');
  console.log(smsClient ? 'SMS alerts: Twilio' : 'SMS alerts: demo mode (Twilio keys not set in .env)');

  app.listen(PORT, () => console.log(`Attendance Manager Plus running at http://localhost:${PORT}`));
}

start().catch((err) => {
  console.error('Could not start the server:', err.message);
  console.error('Check that MongoDB is reachable and MONGO_URI in .env is correct.');
  process.exit(1);
});
