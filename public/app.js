// public/app.js - לוגיקה כללית ומשותפת
const API_BASE = '/api';

// פונקציית עזר לשליחת בקשות API (עם אימות מדומה)
async function sendAuthenticatedRequest(endpoint, method = 'GET', data = null, mockRole = 'student') {
    const headers = {
        'Content-Type': 'application/json',
        'X-Mock-Role': mockRole, // לצורך הדגמה בלבד
        'Authorization': `Bearer ${localStorage.getItem('userToken')}` // ה-token האמיתי
    };

    const options = {
        method: method,
        headers: headers,
    };
    if (data) {
        options.body = JSON.stringify(data);
    }

    const response = await fetch(`${API_BASE}${endpoint}`, options);
    return response;
}

// 1. טעינת נתונים לעמוד ראשי (Dashboard)
async function loadDashboardData() {
    const listAnnouncements = document.getElementById('announcements-list');
    const listTasks = document.getElementById('tasks-list');
    const listOnCall = document.getElementById('on-call-details');
    const listTeamInfo = document.getElementById('team-info-list');

    try {
        const response = await sendAuthenticatedRequest('/dashboard', 'GET', null, 'student');
        const data = await response.json();

        listAnnouncements.innerHTML = data.announcements.length ? data.announcements.map(a =>
            `<li><strong>${a.title}</strong> - ${a.content} <small>(${new Date(a.created_at).toLocaleDateString()})</small></li>`
        ).join('') : '<li>אין הודעות חדשות כרגע.</li>';

        listTasks.innerHTML = data.tasks.length ? data.tasks.map(t =>
            `<li data-task-id="${t.id}">
                <input type="checkbox" data-task-id="${t.id}" class="task-checkbox" ${t.is_completed ? 'checked disabled' : ''}>
                ${t.description}
            </li>`
        ).join('') : '<li>כל המשימות בוצעו! כל הכבוד.</li>';

        listOnCall.innerHTML = data.on_call.length ? data.on_call.map(c =>
            `<p><strong>${c.department}:</strong> ${c.phone_number}</p>`
        ).join('') : 'אין נתוני כוננים זמינים.';

        const infoResponse = await fetch(`${API_BASE}/team-info`);
        const infoData = await infoResponse.json();

        listTeamInfo.innerHTML = infoData.teams.length ? infoData.teams.map(t =>
            `<div class="card-info">
                <h4>צוות ${t.team_name}</h4>
                <p><strong>אחראי על:</strong> ${t.responsibilities}</p>
                <p><strong>מיקום:</strong> ${t.location || 'לא צוין'}</p>
            </div>`
        ).join('') : 'אין מידע זמין על צוותים.';

    } catch (e) {
        console.error('Error loading dashboard data:', e);
        listAnnouncements.innerHTML = '<li>שגיאה בטעינת נתונים.</li>';
    }
}

// 10. טיפול בהשלמת משימה
async function handleTaskCompletion(e) {
    if (!e.target.classList.contains('task-checkbox') || e.target.checked === false) return;

    const taskId = e.target.dataset.taskId;

    try {
        const response = await sendAuthenticatedRequest(`/tasks/${taskId}/complete`, 'PUT', null, 'student');

        if (response.ok) {
            e.target.disabled = true;
            e.target.closest('li').classList.add('completed');
            alert('המשימה סומנה כבוצעה בהצלחה!');
            loadDashboardData(); // רענן את רשימת המשימות
        } else {
            alert('שגיאה בסימון המשימה.');
        }
    } catch (error) {
        console.error('Error completing task:', error);
    }
}

// 5. לוגיקה לבדיקת סטודנט חדש (עמוד progress.html)
async function handleProgressCheck(e) {
    e.preventDefault();
    const tz = document.getElementById('tz-input').value;
    const registrationContainer = document.getElementById('full-registration-container');
    const statusContainer = document.getElementById('student-status');

    try {
        const response = await fetch(`${API_BASE}/progress/check`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tz })
        });
        const data = await response.json();

        if (data.status === 'new_applicant') {
            statusContainer.innerHTML = '<h2>סטודנט חדש</h2><p>לא נמצאו פרטים. אנא מלא את טופס הקבלה המלא.</p>';
            registrationContainer.style.display = 'block';
            document.getElementById('full-registration-form').addEventListener('submit', handleFullRegistration);
        } else if (data.status === 'found') {
            registrationContainer.style.display = 'none';
            statusContainer.innerHTML = `
                <h2>התקדמות סטודנט: ${data.student.full_name}</h2>
                <p><strong>צוות נוכחי:</strong> ${data.student.team}</p>
                <h3>שלבי הדרכה:</h3>
                <ul>
                    ${data.progress.map(p =>
                `<li>${p.team} - ${p.stage} ${p.stage === 'Exam' ? `(ציון: ${p.score})` : ''}</li>`
            ).join('')}
                </ul>
            `;
        }
    } catch (error) {
        alert("שגיאה בבדיקת הסטטוס.");
        console.error('Error:', error);
    }
}

async function handleFullRegistration(e) {
    e.preventDefault();
    const form = e.target;
    const formData = new FormData(form);
    const data = Object.fromEntries(formData.entries());

    try {
        const response = await fetch(`${API_BASE}/progress/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        const result = await response.json();

        if (response.ok) {
            alert(result.message);
            form.reset();
            document.getElementById('full-registration-container').style.display = 'none';
        } else {
            alert(`שגיאת רישום: ${result.error}`);
        }
    } catch (error) {
        alert("שגיאה כללית בשליחת הטופס.");
        console.error('Error:', error);
    }
}


// הפיכת פונקציות מסוימות לגלובליות עבור קובצי HTML ספציפיים
window.loadDashboardData = loadDashboardData;
window.handleProgressCheck = handleProgressCheck;
window.handleFullRegistration = handleFullRegistration;
window.handleTaskCompletion = handleTaskCompletion;
window.sendAuthenticatedRequest = sendAuthenticatedRequest; // שימוש כללי יותר

const TILT_MAX = 5; // הטיה מקסימלית במעלות
const TILT_SCALE = 1.05; // הגדלה קלה בריחוף
const header = document.getElementById('mainHeader');
const cards = document.querySelectorAll('.admin-card');
const form = document.getElementById('mockForm');

/**
 * 1. אפקט כותרת מרחפת (Sticky Header)
 * מוסיף צל כהה יותר לכותרת כאשר מתבצעת גלילה.
 */
function handleScrollEffect() {
    if (window.scrollY > 50) {
        header.classList.add('scrolled');
    } else {
        header.classList.remove('scrolled');
    }
}

window.addEventListener('scroll', handleScrollEffect);
// הפעלת הפונקציה בטעינה כדי לבדוק אם העמוד כבר גלול
handleScrollEffect();


/**
 * 2. אפקט הטיה תלת-ממדי (Parallax Tilt) על כרטיסים
 * משתמש בתנועת העכבר כדי ליצור אפקט ריחוף ועומק ניאו-מורפי.
 */
cards.forEach(card => {
    // רק כרטיסים שאינם טופס מקבלים את האפקט
    if (card.id === 'formCard') return;

    card.addEventListener('mousemove', (e) => {
        const rect = card.getBoundingClientRect();

        // מרכז הכרטיס
        const centerX = rect.width / 2;
        const centerY = rect.height / 2;

        // מיקום העכבר יחסית למרכז (בטווח של -1 עד 1)
        const mouseX = (e.clientX - rect.left - centerX) / centerX;
        const mouseY = (e.clientY - rect.top - centerY) / centerY;

        // חישוב זוויות הטיה הפוכות לפרלקס
        const tiltY = -mouseX * TILT_MAX; // הטיה בציר Y מושפעת מ-X
        const tiltX = mouseY * TILT_MAX;  // הטיה בציר X מושפעת מ-Y

        card.style.transform = `perspective(1000px) rotateX(${tiltX}deg) rotateY(${tiltY}deg) scale(${TILT_SCALE})`;
        card.style.boxShadow = `
                    ${15 + tiltY * 2}px ${15 + tiltX * 2}px 30px rgba(0, 0, 0, 0.15), 
                    ${-15 + tiltY * 2}px ${-15 + tiltX * 2}px 30px rgba(255, 255, 255, 1)
                `;
    });

    card.addEventListener('mouseleave', () => {
        // חזרה למצב רגיל בצורה חלקה
        card.style.transform = `perspective(1000px) rotateX(0) rotateY(0) scale(1)`;
        // החזרת הצל לניאו-מורפי המוגדר ב-CSS
        card.style.boxShadow = 'var(--box-shadow-neumorphic)';
    });
});

/**
 * 3. פונקציית ולידציה מדומה (Shake Error)
 * מדגימה הוספה והסרה של אפקט ניעור על שדה קלט.
 */
function mockFormValidation() {
    const usernameInput = document.getElementById('username');

    // הסרת כל הניעורים הקודמים
    usernameInput.classList.remove('error-shake');

    // בדיקת ולידציה מדומה
    if (usernameInput.value.trim() === '') {
        // הפעלת אפקט ניעור
        usernameInput.classList.add('error-shake');

        // הסרת האפקט לאחר סיום האנימציה (כדי לאפשר הפעלה חוזרת)
        setTimeout(() => {
            usernameInput.classList.remove('error-shake');
        }, 400); // 400ms = משך ה-Shake ב-CSS
    } else {
        // הצלחה מדומה: איפוס השדה
        usernameInput.value = '';
        document.getElementById('email').value = '';

        // הודעת הצלחה במקום alert()
        const card = document.getElementById('formCard');
        const successMsg = document.createElement('p');
        successMsg.textContent = "טופס נשלח בהצלחה!";
        successMsg.style.color = 'var(--color-luxury-accent)';
        successMsg.style.marginTop = '20px';
        card.appendChild(successMsg);

        setTimeout(() => {
            card.removeChild(successMsg);
        }, 2000);
    }
}