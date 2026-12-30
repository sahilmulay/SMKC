'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

export type AppLang = 'en' | 'mr' | 'kn';

export const LANGUAGE_LABELS: Record<AppLang, string> = {
  en: 'English',
  mr: 'मराठी',
  kn: 'ಕನ್ನಡ',
};

type Dict = Record<string, string>;

const TRANSLATIONS: Record<AppLang, Dict> = {
  en: {
    brandTitle: 'SMKC GeoPresence',
    brandSubtitle: 'Sangli Miraj Kupwad Municipal Corporation',
    navOverview: 'Overview',
    navTracking: 'Live GIS Tracking',
    navEmployees: 'Employees & Wards',
    navWards: 'Municipal Wards',
    navBreaches: 'Geofence Breaches',
    navReports: 'Official Reports',
    navComplaints: 'Citizen Reviews & Complaints',
    navDepartments: 'Departments',
    navSettings: 'Settings',
    signOut: 'Sign Out',
    signIn: 'Sign In to Portal',
    authenticating: 'Signing in...',
    username: 'Official Username',
    password: 'Password',
    loginSubtitle: 'Municipal Field Presence & Attendance Portal',
    devDemoTitle: 'Development-Only Demo Accounts',
    languageLabel: 'Language',
    draftBannerTitle: 'Draft Ward Layer — Positional Accuracy Unverified (bd-smkc-approx-2025, approx. ±1000 m)',
    draftBannerBody: 'Ward geofence enforcement and automated compliance penalties are disabled until SMKC approves an official surveyed boundary layer.',
    dashboardTitle: 'Municipal Presence Overview',
    dashboardSubtitle: 'Daily attendance records, active shifts, and unverified draft boundary status',
    refresh: 'Refresh',
    retry: 'Retry',
    cancel: 'Cancel',
    close: 'Close',
    loading: 'Loading...',
    openLiveMap: 'Open Live GIS Map',
    totalStaff: 'Total Field Staff',
    presentToday: 'Present Today',
    activelyTracking: 'Active Duty Tracking',
    insideWard: 'Inside Ward',
    outsideWard: 'Outside Ward',
    pendingDraft: 'Draft Boundary (Pending)',
    uncertainGps: 'Uncertain GPS',
    totalEvents: 'Geofence Events',
    activePersonnel: 'Active Field Personnel',
    viewAllMap: 'View All on Map',
    noActiveStaff: 'No field staff currently on active duty.',
    recentEvents: 'Recent Geofence Events',
    reviewEvents: 'Review Events',
    noEvents: 'No geofence events recorded.',
    authorized: 'Authorized',
    actionRequired: 'Review Pending',
    exited: 'EXITED',
    reEntered: 'RE-ENTERED',
    updatedAt: 'Updated',
    errorBoundaryTitle: 'Something went wrong on this screen',
    errorBoundaryBody: 'An unexpected error occurred while displaying this page. Your session is safe.',
    unauthorizedTitle: 'Use the Mobile App for Field Attendance',
    unauthorizedBody: 'This account does not have web management permissions. Sign in on the GeoPresence Android app or sign out to use a supervisor/admin account.',
    verifyingSession: 'Verifying session...',
    redirectingLogin: 'Redirecting to sign-in...',
    employeesTitle: 'Employees & Ward Assignments',
    employeesSubtitle: 'Register municipal staff and manage permanent ward postings',
    addEmployee: 'Add Employee',
    searchEmployees: 'Search by name, code, or designation...',
    allWards: 'All Permanent Wards',
    allDepts: 'All Departments',
    noEmployees: 'No employees found for the selected filters.',
    wardsTitle: 'Municipal Ward Boundaries (Read-Only)',
    wardsSubtitle: '20 SMKC wards from draft source layer (direct boundary editing disabled)',
    departmentsTitle: 'Municipal Departments',
    departmentsSubtitle: 'Active SMKC administrative divisions',
    createDepartment: 'Create Department',
    noDepartments: 'No departments found.',
    breachesTitle: 'Geofence Breach & Transition Events',
    breachesSubtitle: 'Supervisor review and official justification records',
    allEventsFilter: 'All Events',
    unresolvedFilter: 'Pending Review',
    resolvedFilter: 'Authorized / Resolved',
    reportsTitle: 'Official Attendance & Presence Reports',
    reportsSubtitle: 'Filter records and download SMKC PDF or Excel reports',
    exportPdf: 'Download Attendance PDF',
    exportExcel: 'Download Excel (.xlsx)',
    exportViolationsPdf: 'Download Events PDF',
    applyFilters: 'Apply Filters',
    noReportData: 'No attendance records found for the selected filters.',
    settingsTitle: 'System Settings & Remote Configuration',
    settingsSubtitle: 'Active tracking intervals, accuracy thresholds, and architecture status',
    liveTrackingTitle: 'Live GIS Field Tracking',
    liveTrackingSubtitle: '20-ward map overlay, active staff positions, and route trail replay',
    listenTitle: 'Voice Guidance',
    listenHint: 'Tap Listen to hear step-by-step instructions.',
    listenBtn: 'Listen',
    replayBtn: 'Replay',
    stopBtn: 'Stop',
    audioMissingNotice: 'No pre-recorded audio file bundled for this screen/language. Showing written instructions.',
    errFIELD_EMPLOYEE_REQUIRED: 'Only field employee accounts can perform check-in or check-out.',
    errINVALID_CREDENTIALS: 'Invalid username or password.',
    errINSUFFICIENT_PERMISSIONS: 'You do not have permission for this action.',
    errWARD_ACCESS_DENIED: 'This supervisor account is not assigned to the requested ward.',
    errNETWORK: 'Unable to reach SMKC backend server. Please verify the API is running.',
  },
  mr: {
    brandTitle: 'SMKC जिओप्रेझेन्स',
    brandSubtitle: 'सांगली मिरज कुपवाड महानगरपालिका',
    navOverview: 'मुख्य डॅशबोर्ड',
    navTracking: 'थेट GIS ट्रॅकिंग',
    navEmployees: 'कर्मचारी व प्रभाग',
    navWards: 'महानगरपालिका प्रभाग',
    navBreaches: 'जिओफेन्स नोंदी',
    navReports: 'अधिकृत अहवाल',
    navComplaints: 'नागरिक अभिप्राय व तक्रारी',
    navDepartments: 'विभाग',
    navSettings: 'सेटिंग्ज',
    signOut: 'बाहेर पडा',
    signIn: 'पोर्टलमध्ये लॉगिन करा',
    authenticating: 'लॉगिन सुरू आहे...',
    username: 'अधिकृत युजरनेम',
    password: 'पासवर्ड',
    loginSubtitle: 'महानगरपालिका क्षेत्रीय उपस्थिती व ट्रॅकिंग प्रणाली',
    devDemoTitle: 'फक्त चाचणीसाठी डेमो खाती',
    languageLabel: 'भाषा',
    draftBannerTitle: 'मसुदा प्रभाग सीमा — अचूकता अप्रमाणित (bd-smkc-approx-2025, अंदाजे ±1000 मी.)',
    draftBannerBody: 'अधिकृत सर्वेक्षण केलेल्या प्रभाग सीमा मंजूर होईपर्यंत जिओफेन्स दंड आणि नियम लागू नाहीत.',
    dashboardTitle: 'महानगरपालिका उपस्थिती आढावा',
    dashboardSubtitle: 'दैनंदिन उपस्थिती नोंदी, सक्रिय ड्युटी आणि प्रभाग सीमा स्थिती',
    refresh: 'ताजे करा',
    retry: 'पुन्हा प्रयत्न करा',
    cancel: 'रद्द करा',
    close: 'बंद करा',
    loading: 'लोड होत आहे...',
    openLiveMap: 'थेट नकाशा पहा',
    totalStaff: 'एकूण कर्मचारी',
    presentToday: 'आज उपस्थित',
    activelyTracking: 'सक्रिय ट्रॅकिंग',
    insideWard: 'प्रभागाच्या आत',
    outsideWard: 'प्रभागाबाहेर',
    pendingDraft: 'मसुदा सीमा (प्रलंबित)',
    uncertainGps: 'अस्पष्ट GPS',
    totalEvents: 'जिओफेन्स नोंदी',
    activePersonnel: 'सक्रिय क्षेत्रीय कर्मचारी',
    viewAllMap: 'नकाशावर सर्व पहा',
    noActiveStaff: 'सध्या कोणीही कर्मचारी सक्रिय ड्युटीवर नाही.',
    recentEvents: 'अलीकडील जिओफेन्स नोंदी',
    reviewEvents: 'नोंदी तपासा',
    noEvents: 'कोणत्याही जिओफेन्स नोंदी नाहीत.',
    authorized: 'मंजूर',
    actionRequired: 'तपासणी प्रलंबित',
    exited: 'बाहेर गेले',
    reEntered: 'पुन्हा आत आले',
    updatedAt: 'अद्यतन',
    errorBoundaryTitle: 'पृष्ठ दाखवताना तांत्रिक अडचण आली',
    errorBoundaryBody: 'हा भाग लोड करताना त्रुटी आली आहे. तुमचे लॉगिन सुरक्षित आहे.',
    unauthorizedTitle: 'हे खाते मोबाईल उपस्थिती अ‍ॅपसाठी आहे',
    unauthorizedBody: 'या खात्याला वेब व्यवस्थापन अधिकार नाहीत. कृपया GeoPresence Android अ‍ॅप वापरा किंवा अ‍ॅडमिन खात्याने लॉगिन करा.',
    verifyingSession: 'सत्र तपासत आहे...',
    redirectingLogin: 'लॉगिन पृष्ठावर नेत आहे...',
    employeesTitle: 'कर्मचारी व कायमस्वरूपी प्रभाग नेमणूक',
    employeesSubtitle: 'कर्मचारी नोंदणी आणि प्रभाग बदली व्यवस्थापन',
    addEmployee: 'कर्मचारी जोडा',
    searchEmployees: 'नाव, कोड किंवा पद शोधा...',
    allWards: 'सर्व प्रभाग',
    allDepts: 'सर्व विभाग',
    noEmployees: 'निवडलेल्या फिल्टरनुसार कर्मचारी सापडले नाहीत.',
    wardsTitle: 'महानगरपालिका प्रभाग सीमा (केवळ पाहण्यासाठी)',
    wardsSubtitle: '२० SMKC प्रभाग मसुदा नकाशा (सीमा बदल प्रतिबंधित)',
    departmentsTitle: 'महानगरपालिका विभाग',
    departmentsSubtitle: 'SMKC प्रशासकीय विभागांची यादी',
    createDepartment: 'विभाग तयार करा',
    noDepartments: 'विभाग उपलब्ध नाहीत.',
    breachesTitle: 'जिओफेन्स उल्लंघन व हालचाल नोंदी',
    breachesSubtitle: 'पर्यवेक्षक तपासणी व अधिकृत कारण नोंदवही',
    allEventsFilter: 'सर्व नोंदी',
    unresolvedFilter: 'प्रलंबित नोंदी',
    resolvedFilter: 'मंजूर झालेल्या नोंदी',
    reportsTitle: 'अधिकृत उपस्थिती अहवाल',
    reportsSubtitle: 'फिल्टर लावून PDF किंवा Excel अहवाल डाउनलोड करा',
    exportPdf: 'उपस्थिती PDF डाउनलोड करा',
    exportExcel: 'Excel (.xlsx) डाउनलोड करा',
    exportViolationsPdf: 'नोंदी PDF डाउनलोड करा',
    applyFilters: 'फिल्टर लागू करा',
    noReportData: 'निवडलेल्या निकषांनुसार नोंदी उपलब्ध नाहीत.',
    settingsTitle: 'प्रणाली सेटिंग्ज व कॉन्फिगरेशन',
    settingsSubtitle: 'GPS अंतराल, अचूकता मर्यादा आणि प्रणाली तपशील',
    liveTrackingTitle: 'थेट GIS क्षेत्रीय ट्रॅकिंग',
    liveTrackingSubtitle: '२० प्रभाग नकाशा, थेट कर्मचारी स्थान आणि मार्ग तपासणी',
    listenTitle: 'मार्गदर्शन ऐका',
    listenHint: 'पुढील सूचना ऐकण्यासाठी येथे दाबा.',
    listenBtn: 'ऐका',
    replayBtn: 'पुन्हा ऐका',
    stopBtn: 'थांबवा',
    audioMissingNotice: 'या स्क्रीनसाठी रेकॉर्ड केलेली ऑडिओ फाइल उपलब्ध नाही. खालील लिखित सूचना पहा.',
    errFIELD_EMPLOYEE_REQUIRED: 'फक्त क्षेत्रीय कर्मचारी चेक-इन किंवा चेक-आउट करू शकतात.',
    errINVALID_CREDENTIALS: 'युजरनेम किंवा पासवर्ड चुकीचा आहे.',
    errINSUFFICIENT_PERMISSIONS: 'ही कृती करण्यासाठी आपल्याकडे अधिकार नाहीत.',
    errWARD_ACCESS_DENIED: 'या प्रभागाची माहिती पाहण्याचा अधिकार नाही.',
    errNETWORK: 'सर्व्हरशी संपर्क होऊ शकला नाही. कृपया सर्व्हर चालू असल्याची खात्री करा.',
  },
  kn: {
    brandTitle: 'SMKC ಜಿಯೋಪ್ರೆಸೆನ್ಸ್',
    brandSubtitle: 'ಸಾಂಗ್ಲಿ ಮಿರಜ್ ಕುಪವಾಡ್ ಮಹಾನಗರ ಪಾಲಿಕೆ',
    navOverview: 'ಮುಖ್ಯ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
    navTracking: 'ನೇರ GIS ಟ್ರ್ಯಾಕಿಂಗ್',
    navEmployees: 'ಸಿಬ್ಬಂದಿ ಮತ್ತು ವಾರ್ಡ್‌ಗಳು',
    navWards: 'ಪಾಲಿಕೆ ವಾರ್ಡ್‌ಗಳು',
    navBreaches: 'ಜಿಯೋಫೆನ್ಸ್ ಘಟನೆಗಳು',
    navReports: 'ಅಧಿಕೃತ ವರದಿಗಳು',
    navComplaints: 'ನಾಗರಿಕ ವಿಮರ್ಶೆಗಳು ಮತ್ತು ದೂರುಗಳು',
    navDepartments: 'ವಿಭಾಗಗಳು',
    navSettings: 'ಸೆಟ್ಟಿಂಗ್‌ಗಳು',
    signOut: 'ಲಾಗ್ ಔಟ್',
    signIn: 'ಪೋರ್ಟಲ್‌ಗೆ ಲಾಗಿನ್ ಆಗಿ',
    authenticating: 'ಲಾಗಿನ್ ಆಗುತ್ತಿದೆ...',
    username: 'ಅಧಿಕೃತ ಬಳಕೆದಾರ ಹೆಸರು',
    password: 'ಪಾಸ್‌ವರ್ಡ್',
    loginSubtitle: 'ಪಾಲಿಕೆ ಕ್ಷೇತ್ರ ಹಾಜರಾತಿ ಮತ್ತು ಟ್ರ್ಯಾಕಿಂಗ್ ಪೋರ್ಟಲ್',
    devDemoTitle: 'ಪರೀಕ್ಷಾ ಡೆಮೋ ಖಾತೆಗಳು ಮಾತ್ರ',
    languageLabel: 'ಭಾಷೆ',
    draftBannerTitle: 'ಕರಡು ವಾರ್ಡ್ ಗಡಿ — ನಿಖರತೆ ದೃಢೀಕರಿಸಿಲ್ಲ (bd-smkc-approx-2025, ಸುಮಾರು ±1000 ಮೀ)',
    draftBannerBody: 'ಅಧಿಕೃತ ಸಮೀಕ್ಷೆ ಗಡಿ ಅನುಮೋದನೆಯಾಗುವವರೆಗೆ ಜಿಯೋಫೆನ್ಸ್ ದಂಡಗಳು ನಿಷ್ಕ್ರಿಯವಾಗಿರುತ್ತವೆ.',
    dashboardTitle: 'ಪಾಲಿಕೆ ಹಾಜರಾತಿ ಅವಲೋಕನ',
    dashboardSubtitle: 'ದೈನಂದಿನ ಹಾಜರಾತಿ, ಸಕ್ರಿಯ ಕರ್ತವ್ಯ ಮತ್ತು ಕರಡು ಗಡಿ ಸ್ಥಿತಿ',
    refresh: 'ನವೀಕರಿಸಿ',
    retry: 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ',
    cancel: 'ರದ್ದುಮಾಡಿ',
    close: 'ಮುಚ್ಚಿ',
    loading: 'ಲೋಡ್ ಆಗುತ್ತಿದೆ...',
    openLiveMap: 'ನೇರ ನಕ್ಷೆ ತೆರೆಯಿರಿ',
    totalStaff: 'ಒಟ್ಟು ಸಿಬ್ಬಂದಿ',
    presentToday: 'ಇಂದು ಹಾಜರು',
    activelyTracking: 'ಸಕ್ರಿಯ ಟ್ರ್ಯಾಕಿಂಗ್',
    insideWard: 'ವಾರ್ಡ್ ಒಳಗೆ',
    outsideWard: 'ವಾರ್ಡ್ ಹೊರಗೆ',
    pendingDraft: 'ಕರಡು ಗಡಿ (ಬಾಕಿ)',
    uncertainGps: 'ಅನಿಶ್ಚಿತ GPS',
    totalEvents: 'ಜಿಯೋಫೆನ್ಸ್ ಘಟನೆಗಳು',
    activePersonnel: 'ಸಕ್ರಿಯ ಕ್ಷೇತ್ರ ಸಿಬ್ಬಂದಿ',
    viewAllMap: 'ನಕ್ಷೆಯಲ್ಲಿ ನೋಡಿ',
    noActiveStaff: 'ಪ್ರಸ್ತುತ ಯಾವುದೇ ಸಿಬ್ಬಂದಿ ಸಕ್ರಿಯ ಕರ್ತವ್ಯದಲ್ಲಿಲ್ಲ.',
    recentEvents: 'ಇತ್ತೀಚಿನ ಜಿಯೋಫೆನ್ಸ್ ಘಟನೆಗಳು',
    reviewEvents: 'ಪರಿಶೀಲಿಸಿ',
    noEvents: 'ಯಾವುದೇ ಜಿಯೋಫೆನ್ಸ್ ಘಟನೆಗಳು ದಾಖಲಾಗಿಲ್ಲ.',
    authorized: 'ಅನುಮೋದಿತ',
    actionRequired: 'ಪರಿಶೀಲನೆ ಬಾಕಿ',
    exited: 'ಹೊರಹೋಗಿದೆ',
    reEntered: 'ಮರುಪ್ರವೇಶ',
    updatedAt: 'ನವೀಕರಣ',
    errorBoundaryTitle: 'ಈ ಪುಟವನ್ನು ತೋರಿಸುವಲ್ಲಿ ದೋಷವಾಗಿದೆ',
    errorBoundaryBody: 'ಪುಟವನ್ನು ಲೋಡ್ ಮಾಡುವಾಗ ಅನಿರೀಕ್ಷಿತ ದೋಷ ಸಂಭವಿಸಿದೆ. ನಿಮ್ಮ ಲಾಗಿನ್ ಸುರಕ್ಷಿತವಾಗಿದೆ.',
    unauthorizedTitle: 'ಈ ಖಾತೆ ಮೊಬೈಲ್ ಹಾಜರಾತಿ ಆ್ಯಪ್‌ಗಾಗಿ ಇದೆ',
    unauthorizedBody: 'ಈ ಖಾತೆಗೆ ವೆಬ್ ನಿರ್ವಹಣಾ ಅನುಮತಿ ಇಲ್ಲ. ದಯವಿಟ್ಟು GeoPresence Android ಆ್ಯಪ್ ಬಳಸಿ ಅಥವಾ ನಿರ್ವಾಹಕ ಖಾತೆಯಿಂದ ಲಾಗಿನ್ ಆಗಿ.',
    verifyingSession: 'ಸೆಷನ್ ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ...',
    redirectingLogin: 'ಲಾಗಿನ್ ಪುಟಕ್ಕೆ ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ...',
    employeesTitle: 'ಸಿಬ್ಬಂದಿ ಮತ್ತು ವಾರ್ಡ್ ನೇಮಕಾತಿ',
    employeesSubtitle: 'ಸಿಬ್ಬಂದಿ ನೋಂದಣಿ ಮತ್ತು ವಾರ್ಡ್ ವರ್ಗಾವಣೆ ನಿರ್ವಹಣೆ',
    addEmployee: 'ಸಿಬ್ಬಂದಿ ಸೇರಿಸಿ',
    searchEmployees: 'ಹೆಸರು, ಕೋಡ್ ಅಥವಾ ಹುದ್ದೆ ಹುಡುಕಿ...',
    allWards: 'ಎಲ್ಲಾ ವಾರ್ಡ್‌ಗಳು',
    allDepts: 'ಎಲ್ಲಾ ವಿಭಾಗಗಳು',
    noEmployees: 'ಆಯ್ಕೆಮಾಡಿದ ಫಿಲ್ಟರ್‌ಗಳಿಗೆ ಸಿಬ್ಬಂದಿ ಕಂಡುಬಂದಿಲ್ಲ.',
    wardsTitle: 'ಪಾಲಿಕೆ ವಾರ್ಡ್ ಗಡಿಗಳು (ಓದಲು ಮಾತ್ರ)',
    wardsSubtitle: '20 SMKC ವಾರ್ಡ್ ಕರಡು ನಕ್ಷೆ (ತಿದ್ದುಪಡಿ ನಿಷೇಧಿಸಲಾಗಿದೆ)',
    departmentsTitle: 'ಪಾಲಿಕೆ ವಿಭಾಗಗಳು',
    departmentsSubtitle: 'SMKC ಆಡಳಿತ ವಿಭಾಗಗಳ ಪಟ್ಟಿ',
    createDepartment: 'ವಿಭಾಗ ರಚಿಸಿ',
    noDepartments: 'ಯಾವುದೇ ವಿಭಾಗಗಳು ಕಂಡುಬಂದಿಲ್ಲ.',
    breachesTitle: 'ಜಿಯೋಫೆನ್ಸ್ ಉಲ್ಲಂಘನೆ ಮತ್ತು ಚಲನೆ ಘಟನೆಗಳು',
    breachesSubtitle: 'ಮೇಲ್ವಿಚಾರಕರ ಪರಿಶೀಲನೆ ಮತ್ತು ಅಧಿಕೃತ ಕಾರಣ ದಾಖಲೆ',
    allEventsFilter: 'ಎಲ್ಲಾ ಘಟನೆಗಳು',
    unresolvedFilter: 'ಪರಿಶೀಲನೆ ಬಾಕಿ',
    resolvedFilter: 'ಅನುಮೋದಿತ ಘಟನೆಗಳು',
    reportsTitle: 'ಅಧಿಕೃತ ಹಾಜರಾತಿ ವರದಿಗಳು',
    reportsSubtitle: 'ದಾಖಲೆಗಳನ್ನು ಫಿಲ್ಟರ್ ಮಾಡಿ PDF ಅಥವಾ Excel ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ',
    exportPdf: 'ಹಾಜರಾತಿ PDF ಡೌನ್‌ಲೋಡ್',
    exportExcel: 'Excel (.xlsx) ಡೌನ್‌ಲೋಡ್',
    exportViolationsPdf: 'ಘಟನೆಗಳ PDF ಡೌನ್‌ಲೋಡ್',
    applyFilters: 'ಫಿಲ್ಟರ್ ಅನ್ವಯಿಸಿ',
    noReportData: 'ಆಯ್ಕೆಮಾಡಿದ ಫಿಲ್ಟರ್‌ಗಳಿಗೆ ದಾಖಲೆಗಳಿಲ್ಲ.',
    settingsTitle: 'ಸಿಸ್ಟಮ್ ಸೆಟ್ಟಿಂಗ್‌ಗಳು ಮತ್ತು ಸಂರಚನೆ',
    settingsSubtitle: 'GPS ಮಧ್ಯಂತರ, ನಿಖರತೆ ಮಿತಿ ಮತ್ತು ಸಿಸ್ಟಮ್ ವಿವರಗಳು',
    liveTrackingTitle: 'ನೇರ GIS ಕ್ಷೇತ್ರ ಟ್ರ್ಯಾಕಿಂಗ್',
    liveTrackingSubtitle: '20 ವಾರ್ಡ್ ನಕ್ಷೆ, ಸಿಬ್ಬಂದಿ ಸ್ಥಳ ಮತ್ತು ಮಾರ್ಗ ಪರಿಶೀಲನೆ',
    listenTitle: 'ಧ್ವನಿ ಮಾರ್ಗದರ್ಶನ ಕೇಳಿ',
    listenHint: 'ಮುಂದಿನ ಸೂಚನೆಗಳನ್ನು ಕೇಳಲು ಇಲ್ಲಿ ಒತ್ತಿರಿ.',
    listenBtn: 'ಕೇಳಿ',
    replayBtn: 'ಮತ್ತೆ ಕೇಳಿ',
    stopBtn: 'ನಿಲ್ಲಿಸಿ',
    audioMissingNotice: 'ಈ ಪರದೆ/ಭಾಷೆಗೆ ರೆಕಾರ್ಡ್ ಮಾಡಿದ ಆಡಿಯೋ ಫೈಲ್ ಲಭ್ಯವಿಲ್ಲ. ಕೆಳಗಿನ ಲಿಖಿತ ಸೂಚನೆಯನ್ನು ಓದಿ.',
    errFIELD_EMPLOYEE_REQUIRED: 'ಕ್ಷೇತ್ರ ಸಿಬ್ಬಂದಿ ಖಾತೆಗಳು ಮಾತ್ರ ಚೆಕ್-ಇನ್ ಅಥವಾ ಚೆಕ್-ಔಟ್ ಮಾಡಬಹುದು.',
    errINVALID_CREDENTIALS: 'ತಪ್ಪಾದ ಬಳಕೆದಾರ ಹೆಸರು ಅಥವಾ ಪಾಸ್‌ವರ್ಡ್.',
    errINSUFFICIENT_PERMISSIONS: 'ಈ ಕ್ರಿಯೆಯನ್ನು ಮಾಡಲು ನಿಮಗೆ ಅನುಮತಿ ಇಲ್ಲ.',
    errWARD_ACCESS_DENIED: 'ಈ ವಾರ್ಡ್ ಮಾಹಿತಿಯನ್ನು ನೋಡಲು ಅನುಮತಿ ಇಲ್ಲ.',
    errNETWORK: 'SMKC ಸರ್ವರ್ ಸಂಪರ್ಕಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.',
  },
};

interface LanguageContextType {
  lang: AppLang;
  setLang: (lang: AppLang, userId?: string) => void;
  loadUserLang: (userId?: string) => void;
  t: (key: string) => string;
  translateApiError: (code?: string, fallback?: string) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

const DEFAULT_KEY = 'smkc_web_lang';

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLang>('en');

  const loadUserLang = (userId?: string) => {
    if (typeof window === 'undefined') return;
    const perUser = userId ? localStorage.getItem(`smkc_lang_${userId}`) : null;
    const saved = (perUser || localStorage.getItem(DEFAULT_KEY) || 'en') as AppLang;
    if (saved === 'en' || saved === 'mr' || saved === 'kn') {
      setLangState(saved);
    } else {
      setLangState('en');
    }
  };

  useEffect(() => {
    try {
      const savedUser = sessionStorage.getItem('smkc_user');
      const uid = savedUser ? JSON.parse(savedUser)?.id : undefined;
      loadUserLang(uid);
    } catch {
      loadUserLang();
    }
  }, []);

  const setLang = (newLang: AppLang, userId?: string) => {
    setLangState(newLang);
    if (typeof window !== 'undefined') {
      localStorage.setItem(DEFAULT_KEY, newLang);
      if (userId) {
        localStorage.setItem(`smkc_lang_${userId}`, newLang);
      } else {
        try {
          const savedUser = sessionStorage.getItem('smkc_user');
          const uid = savedUser ? JSON.parse(savedUser)?.id : undefined;
          if (uid) localStorage.setItem(`smkc_lang_${uid}`, newLang);
        } catch {}
      }
    }
  };

  const t = (key: string): string => {
    return TRANSLATIONS[lang]?.[key] || TRANSLATIONS.en[key] || key;
  };

  const translateApiError = (code?: string, fallback?: string): string => {
    if (code && TRANSLATIONS[lang]?.[`err${code}`]) {
      return TRANSLATIONS[lang][`err${code}`];
    }
    if (fallback && fallback.toLowerCase().includes('failed to fetch')) {
      return TRANSLATIONS[lang].errNETWORK;
    }
    return fallback || TRANSLATIONS[lang].errNETWORK;
  };

  return (
    <LanguageContext.Provider value={{ lang, setLang, loadUserLang, t, translateApiError }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextType {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
