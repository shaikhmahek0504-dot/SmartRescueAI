// --- Application State --- //
let alertActive = false;
let autoSOSCountdown;
let countdownValue = 10;
let watchId = null;
let currentCoords = { lat: 20.5937, lng: 78.9629 }; // Default India
let userProfile = null;
let volunteerSimulationInterval = null;

const DB_CONTACTS = 'rescue_contacts';
const DB_HISTORY = 'rescue_history';
const DB_PROFILE = 'rescue_profile';

// --- DOM Elements --- //
const authContainer = document.getElementById('authContainer');
const mainAppContainer = document.getElementById('mainAppContainer');
const loginStep = document.getElementById('loginStep');
const otpStep = document.getElementById('otpStep');
const setupStep = document.getElementById('setupStep');

const themeToggle = document.getElementById('themeToggle');
const profileViewBtn = document.getElementById('profileViewBtn');
const navBtns = document.querySelectorAll('.nav-btn');
const views = document.querySelectorAll('.view');
const sosBtn = document.getElementById('sosBtn');
const statusCard = document.getElementById('statusCard');

// Volunteer DOM
const setupIsVolunteer = document.getElementById('setupIsVolunteer');
const volunteerSkillsContainer = document.getElementById('volunteerSkillsContainer');
const navVolunteerBtn = document.getElementById('navVolunteerBtn');
const volunteerStatusToggle = document.getElementById('volunteerStatusToggle');
const volStatusText = document.getElementById('volStatusText');
const volunteerAlertContainer = document.getElementById('volunteerAlertContainer');
const volunteerWaitingMsg = document.getElementById('volunteerWaitingMsg');

// Maps
let homeMap, liveMap, volMap;
let homeMarker, liveMarker, liveCircle, volMarker;


// --- 1. Authentication & Setup Flow --- //

function checkAuth() {
    const savedProfile = localStorage.getItem(DB_PROFILE);
    if (savedProfile) {
        userProfile = JSON.parse(savedProfile);
        showMainApp();
    } else {
        showAuthContainer();
    }
}

function showAuthContainer() {
    authContainer.style.display = 'flex';
    mainAppContainer.style.display = 'none';
    document.querySelectorAll('.auth-step').forEach(el => el.classList.remove('active-step'));
    document.getElementById('loginStep').classList.add('active-step');
}

function showMainApp() {
    authContainer.style.display = 'none';
    mainAppContainer.style.display = 'flex';
    
    // Show/Hide Volunteer Nav based on profile
    if(userProfile.isVolunteer) {
        navVolunteerBtn.style.display = 'flex';
    } else {
        navVolunteerBtn.style.display = 'none';
    }

    populateProfileView();
    initMaps();
    renderContacts();
    renderHistory();
}

let tempPhone = "";
document.getElementById('loginForm').addEventListener('submit', (e) => {
    e.preventDefault();
    tempPhone = document.getElementById('loginPhone').value;
    document.getElementById('loginStep').classList.remove('active-step');
    document.getElementById('otpStep').classList.add('active-step');
});

document.getElementById('otpForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (document.getElementById('otpCode').value === "1234") {
        document.getElementById('otpStep').classList.remove('active-step');
        document.getElementById('setupStep').classList.add('active-step');
    } else { alert("Invalid OTP. Try 1234."); }
});

setupIsVolunteer.addEventListener('change', (e) => {
    volunteerSkillsContainer.style.display = e.target.checked ? 'block' : 'none';
});

document.getElementById('grantLocationBtn').addEventListener('click', () => {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                document.getElementById('locStatusIcon').style.display = 'inline';
                currentCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
            },
            (err) => alert("Please allow location access to continue.")
        );
    }
});

document.getElementById('setupForm').addEventListener('submit', (e) => {
    e.preventDefault();
    
    userProfile = {
        name: document.getElementById('setupName').value,
        phone: tempPhone,
        gender: document.getElementById('setupGender').value,
        age: document.getElementById('setupAge').value,
        bloodGroup: document.getElementById('setupBlood').value,
        conditions: document.getElementById('setupConditions').value || "None",
        isVolunteer: setupIsVolunteer.checked,
        skills: setupIsVolunteer.checked ? document.getElementById('setupSkills').value : null
    };

    localStorage.setItem(DB_PROFILE, JSON.stringify(userProfile));

    let contacts = getContacts();
    contacts.push({ name: document.getElementById('ec1Name').value, phone: document.getElementById('ec1Phone').value });
    localStorage.setItem(DB_CONTACTS, JSON.stringify(contacts));

    showMainApp();
});

document.getElementById('logoutBtn').addEventListener('click', () => {
    localStorage.removeItem(DB_PROFILE);
    location.reload();
});

checkAuth();

// --- 2. Main Nav & Theme --- //
const isDarkMode = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
if (isDarkMode) document.body.setAttribute('data-theme', 'dark');

themeToggle.addEventListener('click', () => {
    if (document.body.getAttribute('data-theme') === 'dark') {
        document.body.removeAttribute('data-theme');
    } else {
        document.body.setAttribute('data-theme', 'dark');
    }
});

function switchView(targetViewId) {
    views.forEach(v => v.classList.remove('active-view'));
    document.getElementById(targetViewId).classList.add('active-view');

    // Fix maps
    if (targetViewId === 'view-home' && homeMap) setTimeout(() => homeMap.invalidateSize(), 100);
    if (targetViewId === 'view-tracking' && liveMap) setTimeout(() => liveMap.invalidateSize(), 100);
    if (targetViewId === 'view-volunteer' && volMap) setTimeout(() => volMap.invalidateSize(), 100);
}

navBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        navBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        switchView(btn.getAttribute('data-target'));
    });
});

profileViewBtn.addEventListener('click', () => {
    navBtns.forEach(b => b.classList.remove('active'));
    switchView('view-profile');
});

function populateProfileView() {
    if(!userProfile) return;
    document.getElementById('dispName').innerText = userProfile.name;
    document.getElementById('dispPhone').innerText = userProfile.phone;
    document.getElementById('dispBlood').innerText = userProfile.bloodGroup;
    document.getElementById('dispConditions').innerText = userProfile.conditions;
    document.getElementById('dispVolunteer').innerText = userProfile.isVolunteer ? `Yes (${userProfile.skills})` : 'No';
}


// --- 3. Maps & Tracking --- //
function initMaps() {
    if (homeMap) return; 
    const loc = [currentCoords.lat, currentCoords.lng];
    
    homeMap = L.map('homeMapPreview', { zoomControl: false }).setView(loc, 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(homeMap);
    homeMarker = L.marker(loc).addTo(homeMap);

    liveMap = L.map('liveTrackingMap').setView(loc, 15);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(liveMap);
    liveMarker = L.marker(loc).addTo(liveMap);
    liveCircle = L.circle(loc, { radius: 100, color: 'red', fillColor: '#f03', fillOpacity: 0.2 }).addTo(liveMap);

    volMap = L.map('volunteerMap').setView(loc, 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(volMap);
    volMarker = L.marker(loc).addTo(volMap);

    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition((pos) => updateMapPositions(pos.coords.latitude, pos.coords.longitude));
    }
}

function updateMapPositions(lat, lng) {
    currentCoords = { lat, lng };
    const loc = [lat, lng];
    if(homeMap) { homeMap.setView(loc, 15); homeMarker.setLatLng(loc); }
    if(liveMap) { liveMap.setView(loc, 16); liveMarker.setLatLng(loc); liveCircle.setLatLng(loc); }
    if(volMap) { volMap.setView(loc, 14); volMarker.setLatLng(loc); }
    
    if(document.getElementById('trackCoords')) {
        document.getElementById('trackCoords').innerText = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
        document.getElementById('trackTime').innerText = new Date().toLocaleTimeString();
    }
}


// --- 4. SOS Emergency Trigger logic --- //
function triggerSOS(type = "Emergency Alert") {
    if (alertActive) return;
    alertActive = true;
    document.getElementById('statusCard').style.display = 'block';
    
    let locationStr = `Lat: ${currentCoords.lat.toFixed(4)}, Lng: ${currentCoords.lng.toFixed(4)}`;
    document.getElementById('locData').innerText = locationStr;
    let mapLink = `https://maps.google.com/?q=${currentCoords.lat},${currentCoords.lng}`;

    // Community Response Network Simulation
    console.log("🚨 [CRITICAL SOS SENT] 🚨");
    console.log("1. Alerting Family Contacts...");
    
    // Simulate Volunteer Matching
    const mockedVolunteerMatches = Math.floor(Math.random() * 5) + 1;
    const priorityScore = Math.floor(Math.random() * 30) + 70; // 70-100
    console.log(`2. Alerting Volunteers... Found ${mockedVolunteerMatches} nearby volunteers. Assigned Priority Score: ${priorityScore}`);
    
    console.log("3. Alerting Emergency Services...");

    const payload = { type, location: mapLink, volunteersAlerted: mockedVolunteerMatches };
    saveHistory(type, locationStr, payload);

    setTimeout(() => { navBtns[1].click(); }, 1500); 
}

sosBtn.addEventListener('click', () => triggerSOS("Manual SOS Tap"));
document.getElementById('cancelSosBtn').addEventListener('click', () => {
    alertActive = false;
    document.getElementById('statusCard').style.display = 'none';
    saveHistory("Alert Cancelled", "Safe", null, true);
});


// --- 5. Volunteer Dashboard Simulation --- //
let activeSimulatedAlert = null;

volunteerStatusToggle.addEventListener('change', (e) => {
    if(e.target.checked) {
        volStatusText.innerText = "Online";
        volStatusText.style.color = "var(--success)";
        volunteerWaitingMsg.style.display = "block";
        startVolunteerSimulation();
    } else {
        volStatusText.innerText = "Offline";
        volStatusText.style.color = "var(--text-muted)";
        volunteerWaitingMsg.style.display = "block";
        volunteerAlertContainer.style.display = "none";
        clearInterval(volunteerSimulationInterval);
    }
});

function startVolunteerSimulation() {
    volunteerSimulationInterval = setInterval(() => {
        if(volunteerAlertContainer.style.display === "none") {
            // Mock Alert Data
            const types = ["Medical Emergency", "Fire Reported", "Car Accident", "Need General Help"];
            const type = types[Math.floor(Math.random()*types.length)];
            const dist = (Math.random() * 2 + 0.1).toFixed(1); // 0.1 to 2.1 km
            const score = Math.floor(Math.random() * 20) + 80;
            
            // Generate mock coordinates slightly offset from current
            const targetLat = currentCoords.lat + (Math.random() - 0.5) * 0.01;
            const targetLng = currentCoords.lng + (Math.random() - 0.5) * 0.01;
            activeSimulatedAlert = `https://maps.google.com/?q=${targetLat},${targetLng}`;

            document.getElementById('volAlertType').innerText = type;
            document.getElementById('volAlertDist').innerText = `${dist} km away`;
            document.getElementById('volAlertScore').innerText = `${score}/100`;
            
            // Add a temporary marker on the map
            L.marker([targetLat, targetLng], {icon: L.icon({iconUrl: 'https://cdn-icons-png.flaticon.com/512/684/684908.png', iconSize:[30,30]})}).addTo(volMap);

            volunteerWaitingMsg.style.display = "none";
            volunteerAlertContainer.style.display = "block";
        }
    }, 15000); // Try to trigger an alert every 15 seconds if online
}

document.getElementById('volDeclineBtn').addEventListener('click', () => {
    volunteerAlertContainer.style.display = "none";
    volunteerWaitingMsg.style.display = "block";
});

document.getElementById('volAcceptBtn').addEventListener('click', (e) => {
    e.preventDefault();
    if(activeSimulatedAlert) {
        window.open(activeSimulatedAlert, '_blank');
        volunteerAlertContainer.style.display = "none";
        volunteerWaitingMsg.style.display = "block";
        alert("Navigating to Emergency!");
    }
});


// --- 6. Contacts & History --- //
function getContacts() { return JSON.parse(localStorage.getItem(DB_CONTACTS)) || []; }
function renderContacts() {
    const list = document.getElementById('contactsList');
    if(!list) return;
    const contacts = getContacts();
    list.innerHTML = contacts.length ? '' : '<p style="color:var(--text-muted); text-align:center;">No contacts added.</p>';
    contacts.forEach((c, i) => list.innerHTML += `<li class="contact-item"><div class="contact-info"><strong>${c.name}</strong><span>${c.phone}</span></div><button class="delete-btn" onclick="deleteContact(${i})"><i class="fas fa-trash"></i></button></li>`);
}
window.deleteContact = function(i) { const c = getContacts(); c.splice(i, 1); localStorage.setItem(DB_CONTACTS, JSON.stringify(c)); renderContacts(); }

function getHistory() { return JSON.parse(localStorage.getItem(DB_HISTORY)) || []; }
function saveHistory(title, loc, payload = null, isSafe = false) {
    const h = getHistory(); h.unshift({ title, loc, time: new Date().toLocaleString(), safe: isSafe });
    if(h.length > 20) h.pop(); localStorage.setItem(DB_HISTORY, JSON.stringify(h)); renderHistory();
}
function renderHistory() {
    const list = document.getElementById('historyList');
    if(!list) return;
    const history = getHistory();
    list.innerHTML = history.length ? '' : '<p style="color:var(--text-muted); text-align:center;">No history available.</p>';
    history.forEach(h => list.innerHTML += `<li class="history-item ${h.safe ? 'safe' : ''}"><div class="history-time">${h.time}</div><div class="history-title">${h.title}</div><div class="history-loc"><i class="fas fa-map-marker-alt"></i> ${h.loc}</div></li>`);
}


// --- 7. Voice Assistant --- //
const globalVoiceBtn = document.getElementById('globalVoiceBtn');
const listeningOverlay = document.getElementById('listeningOverlay');
const chatInput = document.getElementById('chatInput');
const chatSendBtn = document.getElementById('chatSendBtn');
const chatMessages = document.getElementById('chatMessages');

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SpeechRecognition) {
    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.lang = 'en-US';

    recognition.onstart = () => { globalVoiceBtn.classList.add('listening'); listeningOverlay.style.display = 'flex'; };
    recognition.onresult = (e) => {
        const transcript = e.results[e.resultIndex][0].transcript.toLowerCase();
        if(['help me', 'save me', 'bachao', 'emergency', 'fire'].some(kw => transcript.includes(kw))) {
            stopListening(); navBtns[3].click();
            chatMessages.innerHTML += `<div class="message user-msg"><div class="msg-bubble">🎤 "${transcript}"</div></div>`;
            document.getElementById('alertModal').style.display = 'flex';
            initiateAutoSOS();
        }
    };
    recognition.onerror = stopListening;
    recognition.onend = stopListening;

    function stopListening() { globalVoiceBtn.classList.remove('listening'); listeningOverlay.style.display = 'none'; try { recognition.stop(); } catch(e){} }
    globalVoiceBtn.addEventListener('click', () => { globalVoiceBtn.classList.contains('listening') ? stopListening() : recognition.start(); });
    document.getElementById('stopListeningBtn').addEventListener('click', stopListening);
}

function initiateAutoSOS() {
    countdownValue = 10; document.getElementById('countdownTimer').innerText = countdownValue;
    autoSOSCountdown = setInterval(() => {
        countdownValue--; document.getElementById('countdownTimer').innerText = countdownValue;
        if (countdownValue <= 0) { clearInterval(autoSOSCountdown); document.getElementById('alertModal').style.display = 'none'; navBtns[0].click(); triggerSOS("Voice Auto-SOS"); }
    }, 1000);
}
document.getElementById('cancelAutoBtn').addEventListener('click', () => { clearInterval(autoSOSCountdown); document.getElementById('alertModal').style.display = 'none'; });
document.getElementById('sendNowBtn').addEventListener('click', () => { clearInterval(autoSOSCountdown); document.getElementById('alertModal').style.display = 'none'; triggerSOS("Voice Confirm SOS"); });
