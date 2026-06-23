const path = require('path');
const fs = require('fs');
const url = require('url');
const { dbQuery, initDb } = require('./db');

let express;
let useExpressFallback = false;

try {
  express = require('express');
} catch (e) {
  console.log('express package not available. Activating built-in HTTP server fallback...');
  useExpressFallback = true;
}

const PORT = process.env.PORT || 3000;

// Initialize Database (SQLite or JSON Fallback based on db.js internal detection)
initDb()
  .then(() => console.log('Database system initialized successfully.'))
  .catch((err) => console.error('Database initialization failed:', err));

if (!useExpressFallback) {
  // ==================== EXPRESS SERVER PATH ====================
  const app = express();

  // Middleware
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(express.static(__dirname));

  // 1. Get Donors (with filters)
  app.get('/api/donors', async (req, res) => {
    try {
      const { blood_group, city, availability } = req.query;
      let sql = 'SELECT * FROM donors WHERE 1=1';
      const params = [];

      if (blood_group && blood_group.trim() !== '') {
        sql += ' AND blood_group = ?';
        params.push(blood_group);
      }
      if (city && city.trim() !== '') {
        sql += ' AND city = ?';
        params.push(city);
      }
      if (availability && availability.trim() !== '') {
        sql += ' AND availability = ?';
        params.push(availability === 'Available' ? 1 : 0);
      }

      sql += ' ORDER BY registered_at DESC';
      const donors = await dbQuery.all(sql, params);
      res.json(donors);
    } catch (error) {
      console.error('Error fetching donors:', error);
      res.status(500).json({ error: 'Internal Server Error' });
    }
  });

  // 2. Register a new Donor
  app.post('/api/donors', async (req, res) => {
    try {
      const { fullname, age, blood_group, city, phone, email, last_donation_date, availability } = req.body;
      
      if (!fullname || !age || !blood_group || !city || !phone || !email) {
        return res.status(400).json({ error: 'Missing required fields' });
      }

      const isAvailable = availability === undefined || availability === 'on' || availability === true || availability === 1 ? 1 : 0;
      const donationDate = last_donation_date || null;

      const result = await dbQuery.run(
        `INSERT INTO donors (fullname, age, blood_group, city, phone, email, last_donation_date, availability) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [fullname, parseInt(age), blood_group, city, phone, email, donationDate, isAvailable]
      );

      res.json({ success: true, donorId: result.id });
    } catch (error) {
      console.error('Error registering donor:', error);
      res.status(500).json({ error: 'Internal Server Error' });
    }
  });

  // 3. Contact a Donor (submit a request)
  app.post('/api/donors/:id/contact', async (req, res) => {
    try {
      const donorId = req.params.id;
      const { requester_name, requester_phone, message } = req.body;

      if (!requester_name || !requester_phone || !message) {
        return res.status(400).json({ error: 'Missing required fields' });
      }

      await dbQuery.run(
        `INSERT INTO donor_requests (donor_id, requester_name, requester_phone, message, status) 
         VALUES (?, ?, ?, ?, 'Pending')`,
        [donorId, requester_name, requester_phone, message]
      );

      res.json({ success: true });
    } catch (error) {
      console.error('Error contacting donor:', error);
      res.status(500).json({ error: 'Internal Server Error' });
    }
  });

  // 4. Get Active Emergency Alerts
  app.get('/api/alerts', async (req, res) => {
    try {
      const alerts = await dbQuery.all(
        `SELECT * FROM emergency_alerts WHERE status = 'Active' ORDER BY created_at DESC`
      );
      res.json(alerts);
    } catch (error) {
      console.error('Error fetching alerts:', error);
      res.status(500).json({ error: 'Internal Server Error' });
    }
  });

  // 5. Create a new Emergency Alert
  app.post('/api/alerts', async (req, res) => {
    try {
      const { patient_name, blood_group, hospital, city, phone, required_units } = req.body;

      if (!patient_name || !blood_group || !hospital || !city || !phone) {
        return res.status(400).json({ error: 'Missing required fields' });
      }

      const units = required_units ? parseInt(required_units) : 1;

      const result = await dbQuery.run(
        `INSERT INTO emergency_alerts (patient_name, blood_group, hospital, city, phone, required_units, status) 
         VALUES (?, ?, ?, ?, ?, ?, 'Active')`,
        [patient_name, blood_group, hospital, city, phone, units]
      );

      res.json({ success: true, alertId: result.id });
    } catch (error) {
      console.error('Error creating emergency alert:', error);
      res.status(500).json({ error: 'Internal Server Error' });
    }
  });

  // 6. Resolve/Close an Emergency Alert
  app.post('/api/alerts/:id/resolve', async (req, res) => {
    try {
      const alertId = req.params.id;
      await dbQuery.run(
        `UPDATE emergency_alerts SET status = 'Resolved' WHERE id = ?`,
        [alertId]
      );
      res.json({ success: true });
    } catch (error) {
      console.error('Error resolving alert:', error);
      res.status(500).json({ error: 'Internal Server Error' });
    }
  });

  // 7. Get stats for Dashboard
  app.get('/api/stats', async (req, res) => {
    try {
      const tCount = await dbQuery.get('SELECT COUNT(*) AS total FROM donors');
      const totalDonors = tCount.total;

      const aCount = await dbQuery.get('SELECT COUNT(*) AS active FROM donors WHERE availability = 1');
      const activeDonors = aCount.active;

      const cCount = await dbQuery.get('SELECT COUNT(DISTINCT city) AS cities FROM donors');
      const citiesCovered = cCount.cities;

      const fCount = await dbQuery.get("SELECT COUNT(*) AS resolved FROM emergency_alerts WHERE status = 'Resolved'");
      const requestsFulfilled = fCount.resolved + 312; 

      const bloodGroupCounts = await dbQuery.all(
        `SELECT blood_group, COUNT(*) AS count FROM donors GROUP BY blood_group`
      );
      const bloodGroupStats = {
        'A+': 0, 'A-': 0, 'B+': 0, 'B-': 0,
        'AB+': 0, 'AB-': 0, 'O+': 0, 'O-': 0
      };
      bloodGroupCounts.forEach(row => {
        if (bloodGroupStats[row.blood_group] !== undefined) {
          bloodGroupStats[row.blood_group] = row.count;
        }
      });

      const recentDonors = await dbQuery.all(
        `SELECT fullname, blood_group, city, registered_at FROM donors ORDER BY registered_at DESC LIMIT 6`
      );

      const cityCounts = await dbQuery.all(
        `SELECT city, COUNT(*) AS count FROM donors GROUP BY city ORDER BY count DESC`
      );
      const cityStats = {};
      cityCounts.forEach(row => {
        cityStats[row.city] = row.count;
      });

      res.json({
        totalDonors,
        activeDonors,
        citiesCovered,
        requestsFulfilled,
        bloodGroupStats,
        recentDonors,
        cityStats
      });
    } catch (error) {
      console.error('Error fetching stats:', error);
      res.status(500).json({ error: 'Internal Server Error' });
    }
  });

  // 8. Submit Contact Message
  app.post('/api/contact', async (req, res) => {
    try {
      const { name, email, subject, message } = req.body;

      if (!name || !email || !subject || !message) {
        return res.status(400).json({ error: 'Missing required fields' });
      }

      await dbQuery.run(
        `INSERT INTO contact_messages (name, email, subject, message) 
         VALUES (?, ?, ?, ?)`,
        [name, email, subject, message]
      );

      res.json({ success: true });
    } catch (error) {
      console.error('Error saving contact message:', error);
      res.status(500).json({ error: 'Internal Server Error' });
    }
  });

  // 9. Admin view details (All Database Lists)
  app.get('/api/admin/data', async (req, res) => {
    try {
      const donors = await dbQuery.all('SELECT * FROM donors ORDER BY registered_at DESC');
      const alerts = await dbQuery.all('SELECT * FROM emergency_alerts ORDER BY created_at DESC');
      const messages = await dbQuery.all('SELECT * FROM contact_messages ORDER BY created_at DESC');
      
      const requests = await dbQuery.all(`
        SELECT dr.*, d.fullname as donor_name, d.blood_group as donor_blood, d.phone as donor_phone 
        FROM donor_requests dr 
        JOIN donors d ON dr.donor_id = d.id 
        ORDER BY dr.created_at DESC
      `);

      res.json({ donors, alerts, messages, requests });
    } catch (error) {
      console.error('Error fetching admin data:', error);
      res.status(500).json({ error: 'Internal Server Error' });
    }
  });

  // Toggle Donor Availability
  app.post('/api/donors/:id/toggle-availability', async (req, res) => {
    try {
      const donorId = req.params.id;
      const donor = await dbQuery.get('SELECT availability FROM donors WHERE id = ?', [donorId]);
      if (!donor) return res.status(404).json({ error: 'Donor not found' });
      const newAvailability = donor.availability === 1 ? 0 : 1;
      await dbQuery.run('UPDATE donors SET availability = ? WHERE id = ?', [newAvailability, donorId]);
      res.json({ success: true, availability: newAvailability });
    } catch (error) {
      res.status(500).json({ error: 'Internal Server Error' });
    }
  });

  // Delete Donor
  app.delete('/api/donors/:id', async (req, res) => {
    try {
      const donorId = req.params.id;
      await dbQuery.run('DELETE FROM donors WHERE id = ?', [donorId]);
      await dbQuery.run('DELETE FROM donor_requests WHERE donor_id = ?', [donorId]);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: 'Internal Server Error' });
    }
  });

  app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
  });

  app.listen(PORT, () => {
    console.log(`=======================================================`);
    console.log(`LifeLink server (Express) is running on:`);
    console.log(`👉 http://localhost:${PORT}`);
    console.log(`=======================================================`);
  });

} else {
  // ==================== BUILT-IN HTTP SERVER FALLBACK PATH ====================
  const http = require('http');

  const mimeTypes = {
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'application/javascript',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.json': 'application/json'
  };

  const getRequestBody = (req) => {
    return new Promise((resolve) => {
      let body = '';
      req.on('data', chunk => { body += chunk.toString(); });
      req.on('end', () => {
        try {
          resolve(JSON.parse(body));
        } catch (e) {
          // Fallback to URL-encoded parsing if needed
          const params = new URLSearchParams(body);
          const obj = {};
          for (const [key, value] of params.entries()) {
            obj[key] = value;
          }
          resolve(obj);
        }
      });
    });
  };

  const sendJson = (res, data, status = 200) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
  };

  const server = http.createServer(async (req, res) => {
    const parsedUrl = url.parse(req.url, true);
    const { pathname, query } = parsedUrl;
    const method = req.method;

    console.log(`${method} ${pathname}`);

    // ----- API ENDPOINTS -----
    
    // 1. Get Donors
    if (pathname === '/api/donors' && method === 'GET') {
      try {
        const { blood_group, city, availability } = query;
        let sql = 'SELECT * FROM donors WHERE 1=1';
        const params = [];
        if (blood_group) { sql += ' AND blood_group = ?'; params.push(blood_group); }
        if (city) { sql += ' AND city = ?'; params.push(city); }
        if (availability) { sql += ' AND availability = ?'; params.push(availability); }
        sql += ' ORDER BY registered_at DESC';

        const donors = await dbQuery.all(sql, params);
        return sendJson(res, donors);
      } catch (e) {
        return sendJson(res, { error: e.message }, 500);
      }
    }

    // 2. Register Donor
    if (pathname === '/api/donors' && method === 'POST') {
      try {
        const body = await getRequestBody(req);
        const { fullname, age, blood_group, city, phone, email, last_donation_date, availability } = body;
        
        if (!fullname || !age || !blood_group || !city || !phone || !email) {
          return sendJson(res, { error: 'Missing required fields' }, 400);
        }

        const isAvailable = availability === undefined || availability === 'on' || availability === true || availability === 1 ? 1 : 0;
        const donationDate = last_donation_date || null;

        const result = await dbQuery.run(
          `INSERT INTO donors (fullname, age, blood_group, city, phone, email, last_donation_date, availability) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [fullname, parseInt(age), blood_group, city, phone, email, donationDate, isAvailable]
        );

        return sendJson(res, { success: true, donorId: result.id });
      } catch (e) {
        return sendJson(res, { error: e.message }, 500);
      }
    }

    // 3. Contact Donor
    if (pathname.startsWith('/api/donors/') && pathname.endsWith('/contact') && method === 'POST') {
      try {
        const parts = pathname.split('/');
        const donorId = parts[3];
        const body = await getRequestBody(req);
        const { requester_name, requester_phone, message } = body;

        if (!requester_name || !requester_phone || !message) {
          return sendJson(res, { error: 'Missing required fields' }, 400);
        }

        await dbQuery.run(
          `INSERT INTO donor_requests (donor_id, requester_name, requester_phone, message, status) 
           VALUES (?, ?, ?, ?, 'Pending')`,
          [donorId, requester_name, requester_phone, message]
        );

        return sendJson(res, { success: true });
      } catch (e) {
        return sendJson(res, { error: e.message }, 500);
      }
    }

    // 4. Get Alerts
    if (pathname === '/api/alerts' && method === 'GET') {
      try {
        const alerts = await dbQuery.all(
          `SELECT * FROM emergency_alerts WHERE status = 'Active' ORDER BY created_at DESC`
        );
        return sendJson(res, alerts);
      } catch (e) {
        return sendJson(res, { error: e.message }, 500);
      }
    }

    // 5. Create Alert
    if (pathname === '/api/alerts' && method === 'POST') {
      try {
        const body = await getRequestBody(req);
        const { patient_name, blood_group, hospital, city, phone, required_units } = body;

        if (!patient_name || !blood_group || !hospital || !city || !phone) {
          return sendJson(res, { error: 'Missing required fields' }, 400);
        }

        const units = required_units ? parseInt(required_units) : 1;

        const result = await dbQuery.run(
          `INSERT INTO emergency_alerts (patient_name, blood_group, hospital, city, phone, required_units, status) 
           VALUES (?, ?, ?, ?, ?, ?, 'Active')`,
          [patient_name, blood_group, hospital, city, phone, units]
        );

        return sendJson(res, { success: true, alertId: result.id });
      } catch (e) {
        return sendJson(res, { error: e.message }, 500);
      }
    }

    // 6. Resolve Alert
    if (pathname.startsWith('/api/alerts/') && pathname.endsWith('/resolve') && method === 'POST') {
      try {
        const parts = pathname.split('/');
        const alertId = parts[3];
        await dbQuery.run(
          `UPDATE emergency_alerts SET status = 'Resolved' WHERE id = ?`,
          [alertId]
        );
        return sendJson(res, { success: true });
      } catch (e) {
        return sendJson(res, { error: e.message }, 500);
      }
    }

    // 7. Get Stats
    if (pathname === '/api/stats' && method === 'GET') {
      try {
        const tCount = await dbQuery.get('SELECT COUNT(*) AS total FROM donors');
        const totalDonors = tCount.total;

        const aCount = await dbQuery.get('SELECT COUNT(*) AS active FROM donors WHERE availability = 1');
        const activeDonors = aCount.active;

        const cCount = await dbQuery.get('SELECT COUNT(DISTINCT city) AS cities FROM donors');
        const citiesCovered = cCount.cities;

        const fCount = await dbQuery.get("SELECT COUNT(*) AS resolved FROM emergency_alerts WHERE status = 'Resolved'");
        const requestsFulfilled = fCount.resolved + 312; 

        const bloodGroupCounts = await dbQuery.all(
          `SELECT blood_group, COUNT(*) AS count FROM donors GROUP BY blood_group`
        );
        const bloodGroupStats = {
          'A+': 0, 'A-': 0, 'B+': 0, 'B-': 0,
          'AB+': 0, 'AB-': 0, 'O+': 0, 'O-': 0
        };
        bloodGroupCounts.forEach(row => {
          if (bloodGroupStats[row.blood_group] !== undefined) {
            bloodGroupStats[row.blood_group] = row.count;
          }
        });

        const recentDonors = await dbQuery.all(
          `SELECT fullname, blood_group, city, registered_at FROM donors ORDER BY registered_at DESC LIMIT 6`
        );

        const cityCounts = await dbQuery.all(
          `SELECT city, COUNT(*) AS count FROM donors GROUP BY city ORDER BY count DESC`
        );
        const cityStats = {};
        cityCounts.forEach(row => {
          cityStats[row.city] = row.count;
        });

        return sendJson(res, {
          totalDonors,
          activeDonors,
          citiesCovered,
          requestsFulfilled,
          bloodGroupStats,
          recentDonors,
          cityStats
        });
      } catch (e) {
        return sendJson(res, { error: e.message }, 500);
      }
    }

    // 8. Contact Form
    if (pathname === '/api/contact' && method === 'POST') {
      try {
        const body = await getRequestBody(req);
        const { name, email, subject, message } = body;

        if (!name || !email || !subject || !message) {
          return sendJson(res, { error: 'Missing required fields' }, 400);
        }

        await dbQuery.run(
          `INSERT INTO contact_messages (name, email, subject, message) 
           VALUES (?, ?, ?, ?)`,
          [name, email, subject, message]
        );

        return sendJson(res, { success: true });
      } catch (e) {
        return sendJson(res, { error: e.message }, 500);
      }
    }

    // 9. Admin view details
    if (pathname === '/api/admin/data' && method === 'GET') {
      try {
        const donors = await dbQuery.all('SELECT * FROM donors ORDER BY registered_at DESC');
        const alerts = await dbQuery.all('SELECT * FROM emergency_alerts ORDER BY created_at DESC');
        const messages = await dbQuery.all('SELECT * FROM contact_messages ORDER BY created_at DESC');
        
        const requests = await dbQuery.all(`
          SELECT dr.*, d.fullname as donor_name, d.blood_group as donor_blood, d.phone as donor_phone 
          FROM donor_requests dr 
          JOIN donors d ON dr.donor_id = d.id 
          ORDER BY dr.created_at DESC
        `);

        return sendJson(res, { donors, alerts, messages, requests });
      } catch (e) {
        return sendJson(res, { error: e.message }, 500);
      }
    }

    // Toggle Donor Availability
    if (pathname.startsWith('/api/donors/') && pathname.endsWith('/toggle-availability') && method === 'POST') {
      try {
        const parts = pathname.split('/');
        const donorId = parts[3];
        const donor = await dbQuery.get('SELECT availability FROM donors WHERE id = ?', [donorId]);
        if (!donor) return sendJson(res, { error: 'Donor not found' }, 404);
        const newAvailability = donor.availability === 1 ? 0 : 1;
        await dbQuery.run('UPDATE donors SET availability = ? WHERE id = ?', [newAvailability, donorId]);
        return sendJson(res, { success: true, availability: newAvailability });
      } catch (e) {
        return sendJson(res, { error: e.message }, 500);
      }
    }

    // Delete Donor
    if (pathname.startsWith('/api/donors/') && method === 'DELETE') {
      try {
        const parts = pathname.split('/');
        const donorId = parts[3];
        await dbQuery.run('DELETE FROM donors WHERE id = ?', [donorId]);
        await dbQuery.run('DELETE FROM donor_requests WHERE donor_id = ?', [donorId]);
        return sendJson(res, { success: true });
      } catch (e) {
        return sendJson(res, { error: e.message }, 500);
      }
    }

    // ----- STATIC FILE SERVER -----
    if (method === 'GET') {
      let resolvedPath = pathname === '/' ? '/index.html' : pathname;
      resolvedPath = decodeURIComponent(resolvedPath);
      const filePath = path.join(__dirname, resolvedPath);

      // Security check - prevent escaping workspace
      if (!filePath.startsWith(__dirname)) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        return res.end('Access Denied');
      }

      fs.stat(filePath, (err, stats) => {
        if (err || !stats.isFile()) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          return res.end('File Not Found');
        }

        const ext = path.extname(filePath).toLowerCase();
        const contentType = mimeTypes[ext] || 'application/octet-stream';

        res.writeHead(200, { 'Content-Type': contentType });
        
        // Read file stream and pipe to response
        const stream = fs.createReadStream(filePath);
        stream.pipe(res);
      });
      return;
    }

    // 405 Method Not Allowed
    res.writeHead(405, { 'Content-Type': 'text/plain' });
    res.end('Method Not Allowed');
  });

  server.listen(PORT, () => {
    console.log(`=======================================================`);
    console.log(`LifeLink server (Built-in HTTP) is running on:`);
    console.log(`👉 http://localhost:${PORT}`);
    console.log(`=======================================================`);
  });
}
