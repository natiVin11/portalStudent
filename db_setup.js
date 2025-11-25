// db_setup.js - יש להריץ פעם אחת: node db_setup.js

const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./student_portal.db', (err) => {
    if (err) {
        console.error('Error connecting to DB:', err.message);
    } else {
        console.log('Connected to SQLite DB. Initializing tables...');

        db.serialize(() => {
            // טבלת משתמשים (סטודנטים ומנהלים)
            db.run(`CREATE TABLE IF NOT EXISTS Users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                full_name TEXT NOT NULL,
                tz TEXT UNIQUE,
                email TEXT UNIQUE,
                team TEXT DEFAULT 'טרייני', 
                is_admin BOOLEAN DEFAULT 0,
                is_manager BOOLEAN DEFAULT 0,
                password_hash TEXT,
                status TEXT DEFAULT 'Active' 
            )`);

            // 1. הודעות
            db.run(`CREATE TABLE IF NOT EXISTS Announcements (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                content TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`);

            // 2. לומדות
            db.run(`CREATE TABLE IF NOT EXISTS LearningModules (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                team TEXT NOT NULL,
                title TEXT NOT NULL,
                media_url TEXT,
                content_type TEXT -- 'video' / 'image'
            )`);

            // 3. תקלות נפוצות
            db.run(`CREATE TABLE IF NOT EXISTS CommonIssues (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                team TEXT NOT NULL,
                title TEXT NOT NULL,
                solution_text TEXT,
                media_url TEXT,
                uploader_id INTEGER
            )`);

            // 5. התקדמות סטודנטים חדשים
            db.run(`CREATE TABLE IF NOT EXISTS NewStudentProgress (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER,
                team TEXT NOT NULL,
                stage TEXT, // 'Training' / 'Exam' / 'Passed'
                score INTEGER DEFAULT 0,
                FOREIGN KEY(student_id) REFERENCES Users(id)
            )`);

            // 7. הערות והארות
            db.run(`CREATE TABLE IF NOT EXISTS Feedback (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                feedback_text TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`);

            // 8. אחריות צוותים
            db.run(`CREATE TABLE IF NOT EXISTS TeamResponsibility (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                team_name TEXT UNIQUE NOT NULL,
                responsibilities TEXT NOT NULL, -- תיאור
                location TEXT
            )`);

            // 9. מספרי טלפון
            db.run(`CREATE TABLE IF NOT EXISTS ContactInfo (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                department TEXT NOT NULL,
                phone_number TEXT NOT NULL
            )`);

            // 10. משימות לסטודנטים
            db.run(`CREATE TABLE IF NOT EXISTS Tasks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL,
                description TEXT NOT NULL,
                is_completed BOOLEAN DEFAULT 0,
                assigned_by_user_id INTEGER,
                FOREIGN KEY(student_id) REFERENCES Users(id)
            )`);

            // ----------------------------------------------------
            // --- הוספת משתמשים לדוגמה (Mock Data) ---
            // ----------------------------------------------------
            const users = [
                // סטודנט
                { name: 'דני הסטודנט', tz: '100000', email: 'student', team: 'מוקד', is_admin: 0, is_manager: 0, pass: '123456', status: 'Active' },

                // מנהלי צוותים
                { name: 'מנהל טכנאים', tz: '900001', email: 'Technician_manager', team: 'טכנאים', is_admin: 0, is_manager: 1, pass: '123456', status: 'Active' },
                { name: 'מנהל סיסטם', tz: '900002', email: 'System_manager', team: 'סיסטם', is_admin: 0, is_manager: 1, pass: '123456', status: 'Active' },
                { name: 'מנהל מוקד', tz: '900003', email: 'CallCenter_manager', team: 'מוקד', is_admin: 0, is_manager: 1, pass: '123456', status: 'Active' },
                { name: 'מנהל אפליקציה', tz: '900004', email: 'Application_manager', team: 'אפליקציה', is_admin: 0, is_manager: 1, pass: '123456', status: 'Active' },

                // מנהל-על (Super Admin)
                { name: 'מנהל ראשי', tz: '999999', email: 'student_manager', team: 'כל הצוותים', is_admin: 1, is_manager: 1, pass: '123456', status: 'Active' },
            ];

            users.forEach(user => {
                db.run(`INSERT OR IGNORE INTO Users 
                        (full_name, tz, email, team, is_admin, is_manager, password_hash, status) 
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                    [user.name, user.tz, user.email, user.team, user.is_admin, user.is_manager, user.pass, user.status],
                    function (err) {
                        if (err) console.log(`[Error] Failed to insert user ${user.email}: ${err.message}`);
                    }
                );
            });

            // הוספת נתוני דוגמה נוספים
            db.run(`INSERT OR IGNORE INTO TeamResponsibility (team_name, responsibilities, location) VALUES ('מוקד', 'מתן תמיכה ראשונית וטיפול בפניות שגרתיות.', 'קומה 3')`);
            db.run(`INSERT OR IGNORE INTO ContactInfo (department, phone_number) VALUES ('כוננים', '054-9876543')`);

        }); // סגירת db.serialize()

        console.log('DB initialization complete.');
    }
});