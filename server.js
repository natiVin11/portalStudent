// server.js - הפעלה: node server.js

const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const multer = require('multer');
const fs = require('fs');

// ודא שהקובץ קיים והוגדר ע"י node db_setup.js
const db = new sqlite3.Database('./student_portal.db');
const app = express();
const PORT = 3000;

// --- הגדרת Multer לטיפול בקבצים ---
const UPLOAD_DIR = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, UPLOAD_DIR);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({
    storage: storage,
    limits: { fileSize: 10 * 1024 * 1024 }, // מגבלת גודל: 10MB
    fileFilter: (req, file, cb) => {
        // סינון קבצים עבור לומדות (module_file)
        if (file.fieldname === 'module_file') {
            const allowedTypes = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
            if (!allowedTypes.includes(file.mimetype)) {
                return cb(new Error('רק קבצי PDF/Word מותרים ללומדות.'), false);
            }
        }
        // סינון קבצים עבור תקלות (media_file)
        if (file.fieldname === 'media_file') {
            if (!file.mimetype.startsWith('video/') && !file.mimetype.startsWith('image/')) {
                return cb(new Error('רק קבצי וידאו או תמונה מותרים לתקלות.'), false);
            }
        }
        cb(null, true);
    }
});

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));


// --- פונקציות אימות מדומה (MOCK AUTHENTICATION) ---
const getMockUser = (req) => {
    let userData = null;
    try {
        if (req.headers['x-user-data']) {
            userData = JSON.parse(decodeURIComponent(req.headers['x-user-data']));
        }
    } catch (e) {
        // Ignore parsing errors for simplicity
    }

    if (userData && userData.id) return userData;

    // דאטה דמה אם לא נמצאה כותרת
    return { id: 1, team: 'מוקד', is_admin: false, is_manager: false, name: 'סטודנט דמה' };
};

const isAuthenticated = (req, res, next) => {
    req.user = getMockUser(req);
    if (req.user.id) return next();
    res.status(401).json({ error: 'Unauthorized' });
};

const isAdmin = (req, res, next) => {
    req.user = getMockUser(req);
    if (req.user.is_admin || req.user.is_manager) return next();
    res.status(403).json({ error: 'Forbidden: Admins/Managers only' });
};
// --- סוף אימות מדומה ---

// ------------------------------------
// --- API ENDPOINTS ---
// ------------------------------------

// --- API Endpoint: התחברות (LOGIN) ---
app.post('/api/login', (req, res) => {
    const { username, password } = req.body;

    let teamName = 'טרייני';
    let isAdminRole = false;
    let isManagerRole = false;

    // לוגיקת מנהלי הדמה
    if (username.toLowerCase().includes('technician_manager')) {
        teamName = 'טכנאים'; isManagerRole = true;
    } else if (username.toLowerCase().includes('system_manager')) {
        teamName = 'סיסטם'; isManagerRole = true;
    } else if (username.toLowerCase().includes('callcenter_manager')) {
        teamName = 'מוקד'; isManagerRole = true;
    } else if (username.toLowerCase().includes('application_manager')) {
        teamName = 'אפליקציה'; isManagerRole = true;
    } else if (username.toLowerCase().includes('student_manager')) {
        teamName = 'כל הצוותים'; isManagerRole = true; isAdminRole = true;
    } else if (username.toLowerCase().includes('student')) {
        teamName = 'מוקד'; isManagerRole = false; isAdminRole = false;
    } else {
        return res.status(401).json({ message: 'שם משתמש או סיסמה שגויים.' });
    }

    const sql = 'SELECT id, full_name, team, is_admin, is_manager, password_hash FROM Users WHERE email = ?';

    db.get(sql, [username], (err, user) => {
        if (err || !user) {
            // יצירת משתמש דמה אם לא נמצא
            user = {
                id: Math.floor(Math.random() * 1000) + 1,
                full_name: username,
                team: teamName,
                is_admin: isAdminRole,
                is_manager: isManagerRole,
                password_hash: '123456'
            };
        }

        if (password !== user.password_hash) {
            return res.status(401).json({ message: 'שם משתמש או סיסמה שגויים.' });
        }

        res.json({
            message: 'התחברות בוצעה בהצלחה!',
            token: 'mock-jwt-token-for-' + user.id,
            user: {
                id: user.id,
                name: user.full_name,
                team: user.team,
                is_admin: user.is_admin,
                is_manager: user.is_manager,
                role_type: isAdminRole ? 'Admin' : (isManagerRole ? 'Manager' : 'Student')
            }
        });
    });
});

// 1. נתונים לעמוד ראשי (Dashboard)
app.get('/api/dashboard', isAuthenticated, (req, res) => {
    const studentId = req.user.id;

    Promise.all([
        new Promise((resolve, reject) => db.all('SELECT * FROM Announcements ORDER BY created_at DESC LIMIT 3', (err, rows) => err ? reject(err) : resolve(rows))),
        new Promise((resolve, reject) => db.all('SELECT * FROM Tasks WHERE student_id = ? AND is_completed = 0', [studentId], (err, rows) => err ? reject(err) : resolve(rows))),
        new Promise((resolve, reject) => db.all('SELECT * FROM ContactInfo WHERE department LIKE "%כוננים%" LIMIT 2', (err, rows) => err ? reject(err) : resolve(rows)))
    ]).then(([announcements, tasks, on_call]) => {
        res.json({ announcements, tasks, on_call });
    }).catch(err => {
        res.status(500).json({ error: err.message });
    });
});

// 2. קבלת לומדות
app.get('/api/modules', isAuthenticated, (req, res) => {
    const team = req.query.team || req.user.team;
    db.all('SELECT title, team, media_url, content_type FROM LearningModules WHERE team = ?', [team], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ modules: rows });
    });
});

// 7. שליחת הערות והארות
app.post('/api/feedback', isAuthenticated, (req, res) => {
    const { feedback_text } = req.body;
    const user_id = req.user.id;
    db.run('INSERT INTO Feedback (user_id, feedback_text) VALUES (?, ?)', [user_id, feedback_text], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'Feedback submitted' });
    });
});

// 8 + 6. מיקומי מחלקות ואחריות
app.get('/api/team-info', (req, res) => {
    db.all('SELECT * FROM TeamResponsibility', (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ teams: rows });
    });
});

// 9. מספרי טלפון
app.get('/api/contacts', (req, res) => {
    db.all('SELECT * FROM ContactInfo', (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ contacts: rows });
    });
});

// 10. עדכון משימה כבוצעה
app.put('/api/tasks/:taskId/complete', isAuthenticated, (req, res) => {
    const { taskId } = req.params;
    const studentId = req.user.id;
    db.run('UPDATE Tasks SET is_completed = 1 WHERE id = ? AND student_id = ? AND is_completed = 0', [taskId, studentId], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        if (this.changes === 0) return res.status(404).json({ message: 'Task not found or already completed' });
        res.json({ message: 'Task marked as completed' });
    });
});

// --- API של אדמין: הוספת לומדה חדשה (2) ---
app.post('/api/admin/modules', isAdmin, upload.single('module_file'), (req, res) => {
    const { team, title, text_content, upload_type } = req.body;
    const file = req.file;

    let final_content;
    let final_content_type;

    // 1. בדיקת הרשאה (לפי צוות)
    if (!req.user.is_admin && req.user.team !== team) {
        if (file) fs.unlinkSync(file.path);
        return res.status(403).json({ error: `Forbidden: רק מנהל צוות ${req.user.team} או מנהל-על יכול להעלות לומדות לצוות זה.` });
    }

    // 2. בדיקת קלט נדרש
    if (!team || !title || (!file && upload_type === 'file') || (!text_content && upload_type === 'text')) {
        if (file) fs.unlinkSync(file.path);
        return res.status(400).json({ error: "Missing required fields (צוות, כותרת, וקובץ/תוכן)." });
    }

    // 3. קביעת תוכן וסוג
    if (upload_type === 'file' && file) {
        final_content = `/uploads/${file.filename}`;
        final_content_type = 'document';
    } else if (upload_type === 'text' && text_content) {
        final_content = text_content;
        final_content_type = 'text';
    } else {
        return res.status(400).json({ error: "Invalid upload type or missing content." });
    }

    const sql = `INSERT INTO LearningModules (team, title, media_url, content_type) VALUES (?, ?, ?, ?)`;

    db.run(sql, [team, title, final_content, final_content_type], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'Module added successfully', id: this.lastID });
    });
});

// --- API של אדמין: הוספת תקלה נפוצה חדשה (3) ---
app.post('/api/admin/issues', isAdmin, upload.single('media_file'), (req, res) => {
    const { team, title, solution_text } = req.body;
    const uploader_id = req.user.id;
    const file = req.file;

    // **בדיקת הרשאה לפי צוות:**
    if (!req.user.is_admin && req.user.team !== team) {
        if (file) fs.unlinkSync(file.path);
        return res.status(403).json({ error: `Forbidden: מנהל זה יכול להעלות תקלות רק לצוות ${req.user.team}.` });
    }

    if (!team || !title || !solution_text) {
        if (file) fs.unlinkSync(file.path);
        return res.status(400).json({ error: "Missing required fields" });
    }

    const media_url = file ? `/uploads/${file.filename}` : null;

    db.run(`INSERT INTO CommonIssues (team, title, solution_text, media_url, uploader_id) 
            VALUES (?, ?, ?, ?, ?)`, [team, title, solution_text, media_url, uploader_id], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'Issue added successfully' });
    });
});

// --- API של אדמין: עדכון אחריות צוותים/מיקומים (6, 8) ---
app.post('/api/admin/team-info', isAdmin, (req, res) => {
    const { team_name, responsibilities, location } = req.body;

    // **בדיקת הרשאה לפי צוות:**
    if (!req.user.is_admin && req.user.team !== team_name) {
        return res.status(403).json({ error: `Forbidden: רק מנהל צוות ${req.user.team} או מנהל-על יכול לעדכן מידע זה.` });
    }

    if (!team_name || !responsibilities) {
        return res.status(400).json({ error: "Missing required fields" });
    }

    // הוספת הדפסת שגיאה מפורטת ושליחתה ללקוח
    db.run(`INSERT OR REPLACE INTO TeamResponsibility (team_name, responsibilities, location) 
    VALUES (?, ?, ?)`, [team_name, responsibilities, location || null], function (err) {
        if (err) {
            console.error("SQL Error in /api/admin/team-info:", err.message);
            // אם יש שגיאת SQL, שולחים אותה כ-500
            return res.status(500).json({ error: `Database Error: ${err.message}` });
        }
        res.json({ message: 'Team info updated successfully', id: this.lastID });
    });
});

// --- API של אדמין: הוספת מספרי טלפון (9) ---
app.post('/api/admin/contacts', isAdmin, (req, res) => {
    const { department, phone_number } = req.body;

    // פעולה גלובלית: רק מנהל-על (student_manager) יכול לעדכן
    if (!req.user.is_admin) {
        return res.status(403).json({ error: 'Forbidden: רק מנהל-על יכול לעדכן פרטי קשר כלליים.' });
    }

    if (!department || !phone_number) {
        return res.status(400).json({ error: "Missing required fields" });
    }
    db.run(`INSERT INTO ContactInfo (department, phone_number) VALUES (?, ?)`,
        [department, phone_number], function (err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ message: 'Contact added successfully', id: this.lastID });
        });
});

// 🟢 הוחלף: הקצאת משימה גורפת
app.post('/api/admin/assign-task', isAdmin, (req, res) => {
    const { target_team, description } = req.body;
    const assigned_by_user_id = req.user.id;

    if (!description || !target_team) {
        return res.status(400).json({ error: 'Missing required fields (Target Team and Description).' });
    }

    // בדיקת הרשאה
    const isGlobalAssignment = target_team === 'כל הסטודנטים';
    if (isGlobalAssignment && !req.user.is_admin) {
        return res.status(403).json({ error: `Forbidden: רק מנהל-על יכול להקצות משימה לכל הסטודנטים.` });
    }
    if (!req.user.is_admin && !isGlobalAssignment && req.user.team !== target_team) {
        return res.status(403).json({ error: `Forbidden: מנהל זה יכול להקצות משימות רק לצוות ${req.user.team}.` });
    }

    // 1. הגדרת שאילתת SQL לבחירת סטודנטים
    let selectStudentsSql = 'SELECT id FROM Users WHERE is_admin = 0 AND is_manager = 0 AND status = "Active"';
    let selectStudentsParams = [];

    if (!isGlobalAssignment) {
        selectStudentsSql += ' AND team = ?';
        selectStudentsParams.push(target_team);
    }

    // 2. שליפת רשימת הסטודנטים הרלוונטיים
    db.all(selectStudentsSql, selectStudentsParams, (err, students) => {
        if (err) {
            console.error("SQL Error fetching students for mass assignment:", err.message);
            return res.status(500).json({ error: 'Database Error while fetching students.' });
        }

        if (students.length === 0) {
            return res.json({ message: 'No active students found in the target team/group to assign the task.' });
        }

        const insertTaskSql = 'INSERT INTO Tasks (student_id, description, assigned_by_user_id) VALUES (?, ?, ?)';
        let tasksAssigned = 0;
        let errors = [];

        const assignmentPromises = students.map(student => {
            return new Promise((resolve, reject) => {
                db.run(insertTaskSql, [student.id, description, assigned_by_user_id], function(runErr) {
                    if (runErr) {
                        errors.push(runErr.message);
                        reject(runErr);
                    } else {
                        tasksAssigned++;
                        resolve();
                    }
                });
            });
        });

        Promise.allSettled(assignmentPromises).then(() => {
            if (errors.length > 0) {
                return res.json({
                    message: `Task successfully assigned to ${tasksAssigned} students. ${errors.length} errors occurred.`,
                    errors: errors
                });
            }
            res.json({ message: `Task successfully assigned to ${tasksAssigned} students in team ${target_team}.` });
        });
    });
});
// -------------------------------------------------------------------------------------------------

app.get('/api/admin/pending-students', isAdmin, (req, res) => {
    // דורש is_admin: true כדי לראות בקשות
    if (!req.user.is_admin) {
        return res.status(403).json({ error: 'Forbidden: רק מנהל-על יכול לראות בקשות אישור.' });
    }

    db.all('SELECT id, full_name, tz, email FROM Users WHERE status = "Pending Approval"', (err, users) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ pendingStudents: users });
    });
});

app.post('/api/admin/approve-student/:id', isAdmin, (req, res) => {
    if (!req.user.is_admin) {
        return res.status(403).json({ error: 'Forbidden: רק מנהל-על יכול לאשר סטודנטים.' });
    }

    const studentId = req.params.id;
    db.run('UPDATE Users SET status = "Active", team = "טרייני" WHERE id = ? AND status = "Pending Approval"', [studentId], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        if (this.changes === 0) return res.status(404).json({ message: 'Student not found or not pending approval.' });

        db.run(`INSERT INTO NewStudentProgress (student_id, team, stage) VALUES (?, ?, ?)`,
            [studentId, 'טרייני', 'Training'], (err) => {
                if (err) console.error("Error creating initial progress for student: " + err.message);
            });

        res.json({ message: 'Student approved and moved to Trainee team!' });
    });
});


// --- ניתובים לעמודי האדמין ---
app.get('/admin/tasks', isAdmin, (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin_tasks.html')));
app.get('/admin/content', isAdmin, (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin_content.html')));
app.get('/admin/dashboard', isAdmin, (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin_dashboard.html')));
app.get('/admin/progress', isAdmin, (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin_progress.html')));


// הגשת עמודי ה-HTML הסטטיים
app.get('/:page', (req, res) => {
    const page = req.params.page;
    if (page.endsWith('.html')) {
        res.sendFile(path.join(__dirname, 'public', page));
    } else {
        res.sendFile(path.join(__dirname, 'public', `${page}.html`));
    }
});

// *** ניתוב ראשי: פותח את login.html ***
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));
// *** ניתוב לעמוד הראשי של הסטודנטים ***
app.get('/index2.html', isAuthenticated, (req, res) => res.sendFile(path.join(__dirname, 'public', 'index2.html')));


app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
    console.log(`Default login page: http://localhost:${PORT}`);
    console.log(`File upload path: ${UPLOAD_DIR}`);
});