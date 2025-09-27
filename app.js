// Firebase configuration
const firebaseConfig = {
            apiKey: "AIzaSyAEkxTwVTNOiDr5nqJzlF32GIhlts-HpRk",
            authDomain: "edupeak-bea8c.firebaseapp.com",
            projectId: "edupeak-bea8c",
            storageBucket: "edupeak-bea8c.firebasestorage.app",
            messagingSenderId: "783539303255",
            appId: "1:783539303255:web:4bb068761756a756dac412"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

// DOM Elements
const loginContainer = document.getElementById('login-container');
const adminLoginContainer = document.getElementById('admin-login-container');
const studentDashboard = document.getElementById('student-dashboard');
const adminDashboard = document.getElementById('admin-dashboard');
const lessonsContainer = document.getElementById('lessons-container');
const studentsContainer = document.getElementById('students-container');

// Admin credentials
const ADMIN_PASSWORD = 'phy123';

// Current user
let currentUser = null;

// Event Listeners
document.addEventListener('DOMContentLoaded', () => {
    // Check if user is already logged in
    auth.onAuthStateChanged(user => {
        if (user) {
            currentUser = user;
            checkIfAdmin(user.email);
        } else {
            showLoginPage();
        }
    });

    // Google Login
    document.getElementById('google-login').addEventListener('click', googleLogin);
    
    // Admin Login Link
    document.getElementById('admin-login-link').addEventListener('click', (e) => {
        e.preventDefault();
        showAdminLoginPage();
    });
    
    // Back to Login Link
    document.getElementById('back-to-login-link').addEventListener('click', (e) => {
        e.preventDefault();
        showLoginPage();
    });
    
    // Admin Login Button
    document.getElementById('admin-login-btn').addEventListener('click', adminLogin);
    
    // Logout Buttons
    document.getElementById('logout-btn').addEventListener('click', logout);
    document.getElementById('admin-logout-btn').addEventListener('click', logout);
    
    // Assign Lesson Button
    document.getElementById('assign-lesson-btn').addEventListener('click', assignLesson);
});

// Authentication Functions
function googleLogin() {
    const provider = new firebase.auth.GoogleAuthProvider();
    auth.signInWithPopup(provider)
        .then(result => {
            currentUser = result.user;
            saveUserToFirestore(result.user);
            checkIfAdmin(result.user.email);
        })
        .catch(error => {
            console.error('Google login error:', error);
            alert('Login failed. Please try again.');
        });
}

function adminLogin() {
    const password = document.getElementById('admin-password').value;
    
    if (password === ADMIN_PASSWORD) {
        showAdminDashboard();
        loadStudents();
    } else {
        alert('Incorrect admin password. Please try again.');
    }
}

function logout() {
    auth.signOut()
        .then(() => {
            currentUser = null;
            showLoginPage();
        })
        .catch(error => {
            console.error('Logout error:', error);
        });
}

// User Management Functions
function saveUserToFirestore(user) {
    db.collection('users').doc(user.email).set({
        email: user.email,
        displayName: user.displayName,
        photoURL: user.photoURL,
        lastLogin: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true })
    .catch(error => {
        console.error('Error saving user to Firestore:', error);
    });
}

function checkIfAdmin(email) {
    // Check if the user is an admin
    db.collection('admins').doc(email).get()
        .then(doc => {
            if (doc.exists) {
                showAdminDashboard();
                loadStudents();
            } else {
                showStudentDashboard();
                loadLessons(email);
            }
        })
        .catch(error => {
            console.error('Error checking admin status:', error);
            showStudentDashboard();
            loadLessons(email);
        });
}

// Lesson Management Functions
function assignLesson() {
    const studentEmail = document.getElementById('student-email').value;
    const lessonMonth = document.getElementById('lesson-month').value;
    const lessonYear = document.getElementById('lesson-year').value;
    const lessonType = document.getElementById('lesson-type').value;
    const videoUrl = document.getElementById('video-url').value;
    
    if (!studentEmail || !videoUrl) {
        alert('Please fill in all required fields.');
        return;
    }
    
    // Check if student exists
    db.collection('users').doc(studentEmail).get()
        .then(doc => {
            if (!doc.exists) {
                // Create a placeholder user if they don't exist yet
                db.collection('users').doc(studentEmail).set({
                    email: studentEmail,
                    createdBy: currentUser ? currentUser.email : 'admin',
                    createdAt: firebase.firestore.FieldValue.serverTimestamp()
                });
            }
            
            // Add lesson access
            const lessonId = `${lessonYear}-${lessonMonth}-${lessonType}`;
            db.collection('lessons').doc(lessonId).set({
                month: lessonMonth,
                year: lessonYear,
                type: lessonType,
                videoUrl: videoUrl,
                updatedAt: firebase.firestore.FieldValue.serverTimestamp()
            }, { merge: true })
            .then(() => {
                // Grant access to the student
                db.collection('access').doc(`${studentEmail}-${lessonId}`).set({
                    studentEmail: studentEmail,
                    lessonId: lessonId,
                    grantedBy: currentUser ? currentUser.email : 'admin',
                    grantedAt: firebase.firestore.FieldValue.serverTimestamp()
                })
                .then(() => {
                    alert(`Lesson access granted to ${studentEmail}`);
                    document.getElementById('student-email').value = '';
                    document.getElementById('video-url').value = '';
                    loadStudents(); // Refresh the student list
                })
                .catch(error => {
                    console.error('Error granting access:', error);
                    alert('Error granting access. Please try again.');
                });
            })
            .catch(error => {
                console.error('Error saving lesson:', error);
                alert('Error saving lesson. Please try again.');
            });
        })
        .catch(error => {
            console.error('Error checking student:', error);
            alert('Error checking student. Please try again.');
        });
}

function loadLessons(email) {
    lessonsContainer.innerHTML = '<p>Loading your lessons...</p>';
    
    // Get all lessons the user has access to
    db.collection('access')
        .where('studentEmail', '==', email)
        .get()
        .then(accessSnapshot => {
            if (accessSnapshot.empty) {
                lessonsContainer.innerHTML = '<p>You don\'t have access to any lessons yet.</p>';
                return;
            }
            
            const lessonIds = accessSnapshot.docs.map(doc => doc.data().lessonId);
            let loadedLessons = 0;
            lessonsContainer.innerHTML = '';
            
            // Load each lesson
            lessonIds.forEach(lessonId => {
                db.collection('lessons').doc(lessonId).get()
                    .then(lessonDoc => {
                        if (lessonDoc.exists) {
                            const lessonData = lessonDoc.data();
                            createLessonCard(lessonData, lessonId);
                        }
                        
                        loadedLessons++;
                        if (loadedLessons === lessonIds.length && lessonsContainer.innerHTML === '') {
                            lessonsContainer.innerHTML = '<p>No lessons found. Please contact support.</p>';
                        }
                    })
                    .catch(error => {
                        console.error('Error loading lesson:', error);
                        loadedLessons++;
                        if (loadedLessons === lessonIds.length && lessonsContainer.innerHTML === '') {
                            lessonsContainer.innerHTML = '<p>Error loading lessons. Please try again later.</p>';
                        }
                    });
            });
        })
        .catch(error => {
            console.error('Error loading access:', error);
            lessonsContainer.innerHTML = '<p>Error loading lessons. Please try again later.</p>';
        });
}

function createLessonCard(lessonData, lessonId) {
    const monthName = capitalizeFirstLetter(lessonData.month);
    const lessonType = capitalizeFirstLetter(lessonData.type);
    
    const card = document.createElement('div');
    card.className = 'lesson-card';
    card.innerHTML = `
        <div class="lesson-header">
            <h3>${monthName} Month Lesson (${lessonType})</h3>
        </div>
        <div class="lesson-content">
            <div class="video-container">
                <iframe src="${getEmbedUrl(lessonData.videoUrl)}" allowfullscreen></iframe>
            </div>
            <div class="lesson-description">
                පාඩම අතරතුරදීම රාත්‍රී 7 සිට 9 දක්වා Zoom මගින්ද සම්බන්ධ වෙන්න. සෑම විනාඩි හෝ මිනිත්තු හැරෙන විනාඩි නැවතීම හැකිය. වැඩිදුර තොරතුරු දැනගැනීම සඳහා Telegram සමූහයට පිවිසෙන්න.
            </div>
        </div>
        <div class="lesson-footer">
            <button class="visit-btn">Visit</button>
        </div>
    `;
    
    lessonsContainer.appendChild(card);
}

function loadStudents() {
    studentsContainer.innerHTML = '<p>Loading students...</p>';
    
    // Get all unique students with access
    db.collection('access')
        .get()
        .then(accessSnapshot => {
            if (accessSnapshot.empty) {
                studentsContainer.innerHTML = '<p>No students found.</p>';
                return;
            }
            
            const studentMap = new Map();
            
            // Group lessons by student
            accessSnapshot.docs.forEach(doc => {
                const data = doc.data();
                if (!studentMap.has(data.studentEmail)) {
                    studentMap.set(data.studentEmail, []);
                }
                studentMap.get(data.studentEmail).push(data.lessonId);
            });
            
            // Display students
            studentsContainer.innerHTML = '';
            studentMap.forEach((lessons, email) => {
                const studentItem = document.createElement('div');
                studentItem.className = 'student-item';
                studentItem.innerHTML = `
                    <div class="student-email">${email}</div>
                    <div class="student-lessons">Lessons: ${lessons.length}</div>
                `;
                studentsContainer.appendChild(studentItem);
            });
        })
        .catch(error => {
            console.error('Error loading students:', error);
            studentsContainer.innerHTML = '<p>Error loading students. Please try again later.</p>';
        });
}

// Helper Functions
function showLoginPage() {
    loginContainer.style.display = 'flex';
    adminLoginContainer.style.display = 'none';
    studentDashboard.style.display = 'none';
    adminDashboard.style.display = 'none';
}

function showAdminLoginPage() {
    loginContainer.style.display = 'none';
    adminLoginContainer.style.display = 'flex';
    studentDashboard.style.display = 'none';
    adminDashboard.style.display = 'none';
}

function showStudentDashboard() {
    loginContainer.style.display = 'none';
    adminLoginContainer.style.display = 'none';
    studentDashboard.style.display = 'block';
    adminDashboard.style.display = 'none';
}

function showAdminDashboard() {
    loginContainer.style.display = 'none';
    adminLoginContainer.style.display = 'none';
    studentDashboard.style.display = 'none';
    adminDashboard.style.display = 'block';
}

function getEmbedUrl(url) {
    // Convert YouTube URL to embed URL
    if (url.includes('youtube.com/watch')) {
        return url.replace('watch?v=', 'embed/');
    } else if (url.includes('youtu.be/')) {
        return url.replace('youtu.be/', 'youtube.com/embed/');
    }
    return url;
}

function capitalizeFirstLetter(string) {
    return string.charAt(0).toUpperCase() + string.slice(1);
}
