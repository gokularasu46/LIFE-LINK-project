const path = require('path');
const fs = require('fs');

let sqlite3;
let db;
let dbQuery;
let useJsonFallback = false;

const dbPath = path.resolve(__dirname, 'lifelink.db');
const jsonDbPath = path.resolve(__dirname, 'lifelink.json');

try {
  sqlite3 = require('sqlite3').verbose();
  db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
      console.error('Error opening SQLite database:', err.message);
      enableJsonFallback();
    } else {
      console.log('Connected to SQLite database successfully.');
      setupSqliteQueryWrapper();
    }
  });
} catch (e) {
  console.log('sqlite3 package not available. Activating JSON file database fallback...');
  enableJsonFallback();
}

// Setup Standard SQLite promise wrapper
function setupSqliteQueryWrapper() {
  dbQuery = {
    run(sql, params = []) {
      return new Promise((resolve, reject) => {
        db.run(sql, params, function (err) {
          if (err) reject(err);
          else resolve({ id: this.lastID, changes: this.changes });
        });
      });
    },
    
    get(sql, params = []) {
      return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
          if (err) reject(err);
          else resolve(row);
        });
      });
    },
    
    all(sql, params = []) {
      return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        });
      });
    }
  };
}

// Setup JSON Fallback Wrapper
function enableJsonFallback() {
  useJsonFallback = true;
  
  // Read or create JSON DB file
  const readJsonDb = () => {
    if (!fs.existsSync(jsonDbPath)) {
      writeJsonDb({ donors: [], emergency_alerts: [], contact_messages: [], donor_requests: [] });
    }
    try {
      return JSON.parse(fs.readFileSync(jsonDbPath, 'utf8'));
    } catch (e) {
      console.error('Error reading JSON DB, resetting...', e);
      return { donors: [], emergency_alerts: [], contact_messages: [], donor_requests: [] };
    }
  };

  const writeJsonDb = (data) => {
    fs.writeFileSync(jsonDbPath, JSON.stringify(data, null, 2), 'utf8');
  };

  dbQuery = {
    async run(sql, params = []) {
      const data = readJsonDb();
      sql = sql.trim().replace(/\s+/g, ' ');

      // 1. Insert Donor
      if (sql.includes('INSERT INTO donors')) {
        const [fullname, age, blood_group, city, phone, email, last_donation_date, availability] = params;
        const newDonor = {
          id: data.donors.length > 0 ? Math.max(...data.donors.map(d => d.id)) + 1 : 1,
          fullname,
          age: parseInt(age),
          blood_group,
          city,
          phone,
          email,
          last_donation_date,
          availability: parseInt(availability),
          registered_at: new Date().toISOString()
        };
        data.donors.push(newDonor);
        writeJsonDb(data);
        return { id: newDonor.id, changes: 1 };
      }

      // 2. Insert Alert
      if (sql.includes('INSERT INTO emergency_alerts')) {
        const [patient_name, blood_group, hospital, city, phone, required_units] = params;
        const newAlert = {
          id: data.emergency_alerts.length > 0 ? Math.max(...data.emergency_alerts.map(a => a.id)) + 1 : 1,
          patient_name,
          blood_group,
          hospital,
          city,
          phone,
          required_units: parseInt(required_units),
          status: 'Active',
          created_at: new Date().toISOString()
        };
        data.emergency_alerts.push(newAlert);
        writeJsonDb(data);
        return { id: newAlert.id, changes: 1 };
      }

      // 3. Insert Contact Message
      if (sql.includes('INSERT INTO contact_messages')) {
        const [name, email, subject, message] = params;
        const newMessage = {
          id: data.contact_messages.length > 0 ? Math.max(...data.contact_messages.map(m => m.id)) + 1 : 1,
          name,
          email,
          subject,
          message,
          created_at: new Date().toISOString()
        };
        data.contact_messages.push(newMessage);
        writeJsonDb(data);
        return { id: newMessage.id, changes: 1 };
      }

      // 4. Insert Donor contact request
      if (sql.includes('INSERT INTO donor_requests')) {
        const [donor_id, requester_name, requester_phone, message] = params;
        const newReq = {
          id: data.donor_requests.length > 0 ? Math.max(...data.donor_requests.map(r => r.id)) + 1 : 1,
          donor_id: parseInt(donor_id),
          requester_name,
          requester_phone,
          message,
          status: 'Pending',
          created_at: new Date().toISOString()
        };
        data.donor_requests.push(newReq);
        writeJsonDb(data);
        return { id: newReq.id, changes: 1 };
      }

      // 5. Update Alert status
      if (sql.includes('UPDATE emergency_alerts SET status = \'Resolved\'')) {
        const alertId = parseInt(params[0]);
        data.emergency_alerts = data.emergency_alerts.map(a => {
          if (a.id === alertId) return { ...a, status: 'Resolved' };
          return a;
        });
        writeJsonDb(data);
        return { changes: 1 };
      }

      // 6. Update Donor availability
      if (sql.includes('UPDATE donors SET availability = ?')) {
        const [availability, id] = params;
        data.donors = data.donors.map(d => {
          if (d.id === parseInt(id)) return { ...d, availability: parseInt(availability) };
          return d;
        });
        writeJsonDb(data);
        return { changes: 1 };
      }

      // 7. Delete Donor
      if (sql.includes('DELETE FROM donors WHERE id = ?')) {
        const donorId = parseInt(params[0]);
        data.donors = data.donors.filter(d => d.id !== donorId);
        writeJsonDb(data);
        return { changes: 1 };
      }

      // 8. Delete Requests
      if (sql.includes('DELETE FROM donor_requests WHERE donor_id = ?')) {
        const donorId = parseInt(params[0]);
        data.donor_requests = data.donor_requests.filter(r => r.donor_id !== donorId);
        writeJsonDb(data);
        return { changes: 1 };
      }

      return { changes: 0 };
    },

    async get(sql, params = []) {
      const data = readJsonDb();
      sql = sql.trim().replace(/\s+/g, ' ');

      // Count queries
      if (sql.includes('SELECT COUNT(*) AS total FROM donors')) {
        return { total: data.donors.length };
      }
      if (sql.includes('SELECT COUNT(*) AS active FROM donors WHERE availability = 1')) {
        return { active: data.donors.filter(d => d.availability === 1).length };
      }
      if (sql.includes('SELECT COUNT(DISTINCT city) AS cities FROM donors')) {
        const cities = new Set(data.donors.map(d => d.city));
        return { cities: cities.size };
      }
      if (sql.includes('SELECT COUNT(*) AS resolved FROM emergency_alerts WHERE status = \'Resolved\'')) {
        return { resolved: data.emergency_alerts.filter(a => a.status === 'Resolved').length };
      }

      // Single donor retrieval for availability check
      if (sql.includes('SELECT availability FROM donors WHERE id = ?')) {
        const donor = data.donors.find(d => d.id === parseInt(params[0]));
        return donor ? { availability: donor.availability } : null;
      }
      if (sql.includes('SELECT * FROM donors WHERE id = ?')) {
        const donor = data.donors.find(d => d.id === parseInt(params[0]));
        return donor || null;
      }

      return null;
    },

    async all(sql, params = []) {
      const data = readJsonDb();
      sql = sql.trim().replace(/\s+/g, ' ');

      // 1. Fetch Donors with filters
      if (sql.includes('SELECT * FROM donors WHERE 1=1')) {
        let filtered = [...data.donors];
        
        // Simulating the dynamic SQL construction
        // If SQL includes exact parameters or filters
        if (sql.includes('AND blood_group = ?')) {
          // Find blood_group parameter index
          // We know blood_group parameter is passed in order
          const val = params.shift();
          filtered = filtered.filter(d => d.blood_group === val);
        }
        if (sql.includes('AND city = ?')) {
          const val = params.shift();
          filtered = filtered.filter(d => d.city === val);
        }
        if (sql.includes('AND availability = ?')) {
          const val = params.shift();
          filtered = filtered.filter(d => d.availability === parseInt(val));
        }

        // Sort by registered_at desc
        filtered.sort((a,b) => new Date(b.registered_at) - new Date(a.registered_at));
        return filtered;
      }

      // 2. Fetch Active Alerts
      if (sql.includes('SELECT * FROM emergency_alerts WHERE status = \'Active\'')) {
        const activeAlerts = data.emergency_alerts.filter(a => a.status === 'Active');
        activeAlerts.sort((a,b) => new Date(b.created_at) - new Date(a.created_at));
        return activeAlerts;
      }

      // 3. Fetch Group By Blood Group Count
      if (sql.includes('SELECT blood_group, COUNT(*) AS count FROM donors GROUP BY blood_group')) {
        const groups = {};
        data.donors.forEach(d => {
          groups[d.blood_group] = (groups[d.blood_group] || 0) + 1;
        });
        return Object.entries(groups).map(([blood_group, count]) => ({ blood_group, count }));
      }

      // 4. Fetch Recent Donors
      if (sql.includes('SELECT fullname, blood_group, city, registered_at FROM donors ORDER BY registered_at DESC LIMIT 6')) {
        const recent = [...data.donors];
        recent.sort((a,b) => new Date(b.registered_at) - new Date(a.registered_at));
        return recent.slice(0, 6);
      }

      // 5. Fetch City stats
      if (sql.includes('SELECT city, COUNT(*) AS count FROM donors GROUP BY city ORDER BY count DESC')) {
        const cities = {};
        data.donors.forEach(d => {
          cities[d.city] = (cities[d.city] || 0) + 1;
        });
        const res = Object.entries(cities).map(([city, count]) => ({ city, count }));
        res.sort((a,b) => b.count - a.count);
        return res;
      }

      // 6. Admin views lists
      if (sql === 'SELECT * FROM donors ORDER BY registered_at DESC') {
        const res = [...data.donors];
        res.sort((a,b) => new Date(b.registered_at) - new Date(a.registered_at));
        return res;
      }
      if (sql === 'SELECT * FROM emergency_alerts ORDER BY created_at DESC') {
        const res = [...data.emergency_alerts];
        res.sort((a,b) => new Date(b.created_at) - new Date(a.created_at));
        return res;
      }
      if (sql === 'SELECT * FROM contact_messages ORDER BY created_at DESC') {
        const res = [...data.contact_messages];
        res.sort((a,b) => new Date(b.created_at) - new Date(a.created_at));
        return res;
      }

      // 7. Join requests table
      if (sql.includes('SELECT dr.*, d.fullname as donor_name')) {
        const res = [];
        data.donor_requests.forEach(r => {
          const donor = data.donors.find(d => d.id === r.donor_id);
          if (donor) {
            res.push({
              ...r,
              donor_name: donor.fullname,
              donor_blood: donor.blood_group,
              donor_phone: donor.phone
            });
          }
        });
        res.sort((a,b) => new Date(b.created_at) - new Date(a.created_at));
        return res;
      }

      return [];
    }
  };
}

// Initialize schema and seed data
async function initDb() {
  if (useJsonFallback) {
    console.log('JSON database initialized.');
    
    // Seed initial JSON mock data if empty
    const fs = require('fs');
    if (!fs.existsSync(jsonDbPath) || fs.readFileSync(jsonDbPath, 'utf8').trim() === '') {
      console.log('Creating and seeding lifelink.json...');
      const initialDb = {
        donors: [
          { id: 1, fullname: 'Rahul Kumar', age: 28, blood_group: 'O+', city: 'Mumbai', phone: '+91 98765 43210', email: 'rahul.kumar@example.com', last_donation_date: '2026-01-15', availability: 1, registered_at: '2026-06-10T10:00:00.000Z' },
          { id: 2, fullname: 'Priya Sharma', age: 24, blood_group: 'A+', city: 'Delhi', phone: '+91 98765 43211', email: 'priya.sharma@example.com', last_donation_date: '2025-12-28', availability: 1, registered_at: '2026-06-09T11:00:00.000Z' },
          { id: 3, fullname: 'Ananya Menon', age: 29, blood_group: 'B+', city: 'Bangalore', phone: '+91 98765 43212', email: 'ananya.menon@example.com', last_donation_date: '2026-02-03', availability: 1, registered_at: '2026-06-08T12:00:00.000Z' },
          { id: 4, fullname: 'Vikram Joshi', age: 35, blood_group: 'AB-', city: 'Chennai', phone: '+91 98765 43213', email: 'vikram.joshi@example.com', last_donation_date: '2025-11-10', availability: 1, registered_at: '2026-06-07T13:00:00.000Z' },
          { id: 5, fullname: 'Sneha Reddy', age: 31, blood_group: 'O-', city: 'Hyderabad', phone: '+91 98765 43214', email: 'sneha.reddy@example.com', last_donation_date: '2026-01-22', availability: 1, registered_at: '2026-06-06T14:00:00.000Z' },
          { id: 6, fullname: 'Deepak Patel', age: 27, blood_group: 'A-', city: 'Ahmedabad', phone: '+91 98765 43215', email: 'deepak.patel@example.com', last_donation_date: '2025-10-05', availability: 0, registered_at: '2026-06-05T15:00:00.000Z' },
          { id: 7, fullname: 'Kavita Mehta', age: 33, blood_group: 'B-', city: 'Pune', phone: '+91 98765 43216', email: 'kavita.mehta@example.com', last_donation_date: '2026-02-10', availability: 1, registered_at: '2026-06-04T16:00:00.000Z' },
          { id: 8, fullname: 'Arun Ghosh', age: 40, blood_group: 'AB+', city: 'Kolkata', phone: '+91 98765 43217', email: 'arun.ghosh@example.com', last_donation_date: '2025-12-01', availability: 1, registered_at: '2026-06-03T17:00:00.000Z' },
          { id: 9, fullname: 'Neha Thomas', age: 26, blood_group: 'O+', city: 'Mumbai', phone: '+91 98765 43218', email: 'neha.thomas@example.com', last_donation_date: '2026-01-30', availability: 1, registered_at: '2026-06-02T18:00:00.000Z' }
        ],
        emergency_alerts: [
          { id: 1, patient_name: 'Rajesh Nair', blood_group: 'O-', hospital: 'Lilavati Hospital', city: 'Mumbai', phone: '+91 91234 56789', required_units: 3, status: 'Active', created_at: '2026-06-14T09:00:00.000Z' },
          { id: 2, patient_name: 'Sunita Rao', blood_group: 'AB-', hospital: 'Apollo Hospital', city: 'Delhi', phone: '+91 92234 56789', required_units: 2, status: 'Active', created_at: '2026-06-13T10:00:00.000Z' }
        ],
        contact_messages: [
          { id: 1, name: 'Amit Roy', email: 'amit@example.com', subject: 'Volunteer Enquiry', message: 'Hello, I want to volunteer in Kolkata blood drives. Please let me know how I can help.', created_at: '2026-06-14T08:00:00.000Z' }
        ],
        donor_requests: [
          { id: 1, donor_id: 1, requester_name: 'Vikram Malhotra', requester_phone: '+91 99999 88888', message: 'Hi Rahul, we need O+ blood urgently at Nanavati Hospital for a bypass surgery tomorrow.', status: 'Pending', created_at: '2026-06-14T09:30:00.000Z' }
        ]
      };
      fs.writeFileSync(jsonDbPath, JSON.stringify(initialDb, null, 2), 'utf8');
    }
    return;
  }

  // SQLite implementation (runs normally if driver loaded)
  await dbQuery.run(`
    CREATE TABLE IF NOT EXISTS donors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fullname TEXT NOT NULL,
      age INTEGER NOT NULL,
      blood_group TEXT NOT NULL,
      city TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL,
      last_donation_date TEXT,
      availability INTEGER NOT NULL DEFAULT 1,
      registered_at TEXT DEFAULT (datetime('now', 'localtime'))
    )
  `);

  await dbQuery.run(`
    CREATE TABLE IF NOT EXISTS emergency_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_name TEXT NOT NULL,
      blood_group TEXT NOT NULL,
      hospital TEXT NOT NULL,
      city TEXT NOT NULL,
      phone TEXT NOT NULL,
      required_units INTEGER DEFAULT 1,
      status TEXT DEFAULT 'Active',
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    )
  `);

  await dbQuery.run(`
    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    )
  `);

  await dbQuery.run(`
    CREATE TABLE IF NOT EXISTS donor_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      donor_id INTEGER NOT NULL,
      requester_name TEXT NOT NULL,
      requester_phone TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT DEFAULT 'Pending',
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY(donor_id) REFERENCES donors(id)
    )
  `);

  // Seed mock data if no donors exist
  const count = await dbQuery.get('SELECT COUNT(*) AS total FROM donors');
  if (count.total === 0) {
    console.log('Seeding initial mock data to SQLite database...');
    
    // Donors
    const initialDonors = [
      { fullname: 'Rahul Kumar', age: 28, blood_group: 'O+', city: 'Mumbai', phone: '+91 98765 43210', email: 'rahul.kumar@example.com', last_donation_date: '2026-01-15', availability: 1 },
      { fullname: 'Priya Sharma', age: 24, blood_group: 'A+', city: 'Delhi', phone: '+91 98765 43211', email: 'priya.sharma@example.com', last_donation_date: '2025-12-28', availability: 1 },
      { fullname: 'Ananya Menon', age: 29, blood_group: 'B+', city: 'Bangalore', phone: '+91 98765 43212', email: 'ananya.menon@example.com', last_donation_date: '2026-02-03', availability: 1 },
      { fullname: 'Vikram Joshi', age: 35, blood_group: 'AB-', city: 'Chennai', phone: '+91 98765 43213', email: 'vikram.joshi@example.com', last_donation_date: '2025-11-10', availability: 1 },
      { fullname: 'Sneha Reddy', age: 31, blood_group: 'O-', city: 'Hyderabad', phone: '+91 98765 43214', email: 'sneha.reddy@example.com', last_donation_date: '2026-01-22', availability: 1 },
      { fullname: 'Deepak Patel', age: 27, blood_group: 'A-', city: 'Ahmedabad', phone: '+91 98765 43215', email: 'deepak.patel@example.com', last_donation_date: '2025-10-05', availability: 0 },
      { fullname: 'Kavita Mehta', age: 33, blood_group: 'B-', city: 'Pune', phone: '+91 98765 43216', email: 'kavita.mehta@example.com', last_donation_date: '2026-02-10', availability: 1 },
      { fullname: 'Arun Ghosh', age: 40, blood_group: 'AB+', city: 'Kolkata', phone: '+91 98765 43217', email: 'arun.ghosh@example.com', last_donation_date: '2025-12-01', availability: 1 },
      { fullname: 'Neha Thomas', age: 26, blood_group: 'O+', city: 'Mumbai', phone: '+91 98765 43218', email: 'neha.thomas@example.com', last_donation_date: '2026-01-30', availability: 1 }
    ];

    for (const d of initialDonors) {
      await dbQuery.run(
        `INSERT INTO donors (fullname, age, blood_group, city, phone, email, last_donation_date, availability) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [d.fullname, d.age, d.blood_group, d.city, d.phone, d.email, d.last_donation_date, d.availability]
      );
    }

    // Alerts
    const initialAlerts = [
      { patient_name: 'Rajesh Nair', blood_group: 'O-', hospital: 'Lilavati Hospital', city: 'Mumbai', phone: '+91 91234 56789', required_units: 3 },
      { patient_name: 'Sunita Rao', blood_group: 'AB-', hospital: 'Apollo Hospital', city: 'Delhi', phone: '+91 92234 56789', required_units: 2 }
    ];

    for (const a of initialAlerts) {
      await dbQuery.run(
        `INSERT INTO emergency_alerts (patient_name, blood_group, hospital, city, phone, required_units, status) 
         VALUES (?, ?, ?, ?, ?, ?, 'Active')`,
        [a.patient_name, a.blood_group, a.hospital, a.city, a.phone, a.required_units]
      );
    }

    // Messages
    await dbQuery.run(
      `INSERT INTO contact_messages (name, email, subject, message) 
       VALUES (?, ?, ?, ?)`,
      ['Amit Roy', 'amit@example.com', 'Volunteer Enquiry', 'Hello, I want to volunteer in Kolkata blood drives. Please let me know how I can help.']
    );

    // Initial requests
    await dbQuery.run(
      `INSERT INTO donor_requests (donor_id, requester_name, requester_phone, message, status) 
       VALUES (?, ?, ?, ?, ?)`,
      [1, 'Vikram Malhotra', '+91 99999 88888', 'Hi Rahul, we need O+ blood urgently at Nanavati Hospital for a bypass surgery tomorrow.', 'Pending']
    );

    console.log('Mock database seeding completed.');
  }
}

module.exports = {
  dbQuery,
  initDb
};
