# GeoPresence: Mobile Application User Manual
## Field Employee Guide – SMKC Civic Innovation Forum 2026

---

### 1. Introduction
The **GeoPresence** mobile application is the official field attendance and continuous presence verification tool for employees of the **Sangli Miraj Kupwad Municipal Corporation (SMKC)**.

---

### 2. Signing In
1. Launch the **SMKC GeoPresence** app on your Android smartphone.
2. Enter your municipal **Employee ID / Username** and **Password**.
3. Tap **Sign In to Duty Shift**.
4. The application securely validates your identity and fetches your active permanent ward assignment.

---

### 3. Employee Dashboard
Upon signing in, the dashboard displays:
- **Employee Header**: Your full name, official employee code (e.g. `SMKC-SWM-0101`), designation, and department.
- **Permanent Ward Banner**: Your designated municipal ward (e.g. `Ward 1: Sangli Gaonthan`).
- **Shift Status Badge**: Indicates whether you are currently *NOT CHECKED IN*, *ACTIVE ON DUTY*, or *CHECKED OUT*.
- **Offline Sync Counter**: Displays the number of location points waiting to sync if you are in an area with weak network reception.

---

### 4. Check-In Workflow (Beginning Duty)
1. Ensure your smartphone's **GPS Location** is enabled with high accuracy.
2. Tap the large green button labeled **CHECK IN WITH PHOTO & GPS**.
3. When prompted, grant **Location** and **Camera** permissions.
4. Position your face in front of the live camera view. The top banner will confirm your live GPS coordinates and accuracy.
5. Tap the green circular shutter button to capture your attendance selfie.
6. The system verifies that your coordinates lie within your assigned municipal ward boundary.
7. Upon successful verification:
   - A confirmation banner will appear.
   - An ongoing **Foreground Tracking Service** starts on your device.
   - You will see a persistent notification in your Android status bar: *"SMKC GeoPresence: Field Duty Active for Ward [N]"*.

---

### 5. Continuous Field Duty & Background Tracking
- During your working shift, GeoPresence automatically collects your GPS coordinates every **5 minutes**.
- You do **not** need to keep the app open on your screen; the Android Foreground Service keeps working while you perform your municipal duties.
- **Offline Resilience**: If your mobile data connection drops, your location points are stored safely in an encrypted local queue on your phone. When connectivity returns, the app automatically synchronizes all points with the SMKC server.
- **Ward Boundaries**: Remain within your assigned ward boundary during official duty hours. If field emergencies require you to leave, inform your ward supervisor so they can authorize the exception on the administrative portal.

---

### 6. Check-Out Workflow (Concluding Duty)
1. At the end of your shift, open the GeoPresence app.
2. Tap the large red button labeled **CHECK OUT FROM DUTY**.
3. Capture a live concluding photograph.
4. The system calculates your total duty minutes, marks your shift as completed, and terminates the background tracking service.
5. Your persistent notification will disappear, and your shift summary will be archived.
