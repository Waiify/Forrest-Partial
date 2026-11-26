import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import './index.css'
import "./services/installUserHeader.js";
import StaffPermissionGate from './shared/components/StaffPermissionGate.jsx'
import SessionLogoutSync from './shared/components/SessionLogoutSync.jsx'


import LandingPage from './public/pages/LandingPage.jsx'
import Login from './shared/pages/auth/loginPage.jsx'
import StaffSignup from './staff/pages/staffSignup.jsx'
import CustomerSignUp from './customer/pages/CustomerSignUp.jsx'
import ResetPassword from './customer/pages/customerResetpass.jsx'
import SetNewPassword from './shared/pages/auth/setNewPassword.jsx'
import VerifyCode from './customer/pages/customerVerification.jsx'
import Dashboard from './admin/pages/admindashboard.jsx'
import CustomerDashboard from './customer/pages/customerdashboard.jsx'
import Customers from './shared/pages/Customers.jsx'
import Management from './admin/pages/Management.jsx'
import AdminCapsule from './admin/pages/admincapsule.jsx'
import AdminReservation from './admin/pages/AdminReservation.jsx'
import StaffDashboard from './staff/pages/StaffDashboard.jsx'
import StaffSpacesandServicesManagement from './staff/pages/StaffSpacesandServicesManagement.jsx'
import StaffSpacesandServicesAvailability from './staff/pages/StaffSpacesandServicesAvailability.jsx'
import AdminSettings from './admin/pages/AdminSettings.jsx'
import AdminReports from './admin/pages/AdminReports.jsx'
import StaffReservation from './staff/pages/StaffReservations.jsx'
import StaffReservationHistory from './staff/pages/StaffReservationHistory.jsx'
import StaffQRScanner from './staff/pages/StaffQRScanner.jsx'
import AdminauditLogs from './admin/pages/AdminauditLogs.jsx'
import StaffLogs from './staff/pages/StaffLogs.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
     <SessionLogoutSync />
     <Routes>
        {/* Landing page (public home page) */}
        <Route path="/" element={<LandingPage />} />

        {/* Usa ra ka login para sa customer, staff, ug admin. */}
        <Route path="/login" element={<Login />} />
        <Route path="/CustomerLogIn" element={<Navigate to="/login" replace />} />
        <Route path="/customerLogin" element={<Navigate to="/login" replace />} />

       
        {/* Signup is for customers only. Staff accounts are created by Admin in Management. */}
        <Route path="/signup" element={<CustomerSignUp />} />
        <Route path="/customer-signup" element={<Navigate to="/signup" replace />} />
        <Route path="/CustomerSignUp" element={<Navigate to="/signup" replace />} />
        <Route path="/staffSignup" element={<Navigate to="/login" replace />} />
        <Route path="/staff-signup" element={<Navigate to="/login" replace />} />
        <Route path="/customerResetpass" element={<ResetPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/set-new-password" element={<SetNewPassword />} />
        <Route path="/customerVerification" element={<VerifyCode />} />
        <Route path="/verify-code" element={<VerifyCode />} />

        {/* Dashboard and customer pages / Dashboard ug customer pages. */}
        <Route path="/dashboard" element={<StaffPermissionGate resource="adminOnly" action="view" fallback="/StaffDashboard"><Dashboard /></StaffPermissionGate>} />
        <Route path="/adminDashboard" element={<Navigate to="/dashboard" replace />} />
        <Route path="/customer-dashboard" element={<StaffPermissionGate customerOnly><CustomerDashboard /></StaffPermissionGate>} />
        <Route path="/reservation" element={<StaffPermissionGate resource="adminOnly" action="view" fallback="/StaffReservation"><AdminReservation /></StaffPermissionGate>} />
        <Route path="/AdminReservation" element={<Navigate to="/reservation" replace />} />
        <Route path="/settings" element={<StaffPermissionGate resource="adminOnly" action="view"><AdminSettings /></StaffPermissionGate>} />
        <Route path="/reports" element={<StaffPermissionGate resource="reports" action="view"><AdminReports /></StaffPermissionGate>} />
        <Route path="/audit-logs" element={<StaffPermissionGate resource="auditLogs" action="view"><AdminauditLogs /></StaffPermissionGate>} />
       
        <Route path="/staff-dashboard" element={<StaffPermissionGate staffOnly resource="dashboard" action="view"><StaffDashboard /></StaffPermissionGate>} />
        <Route path="/StaffDashboard" element={<StaffPermissionGate staffOnly resource="dashboard" action="view"><StaffDashboard /></StaffPermissionGate>} />
        <Route path="/StaffSpacesandServicesManagement" element={<StaffPermissionGate staffOnly resource="spaces" action="view"><StaffSpacesandServicesManagement /></StaffPermissionGate>} />
        <Route path="/StaffSpacesandServicesAvailability" element={<StaffPermissionGate staffOnly resource="spaces" action="view"><StaffSpacesandServicesAvailability /></StaffPermissionGate>} />
        <Route path="/StaffReservation" element={<StaffPermissionGate staffOnly resource="reservations" action="view"><StaffReservation /></StaffPermissionGate>} />
        <Route path="/StaffReservationHistory" element={<StaffPermissionGate staffOnly resource="reservations" action="view"><StaffReservationHistory /></StaffPermissionGate>} />
        <Route path="/StaffQRScanner" element={<StaffPermissionGate staffOnly resource="reservations" action="update"><StaffQRScanner /></StaffPermissionGate>} />
        <Route path="/StaffSystemLogs" element={<StaffPermissionGate staffOnly><StaffLogs /></StaffPermissionGate>} />
        <Route path="/customers" element={<StaffPermissionGate resource="customers" action="view"><Customers /></StaffPermissionGate>} />

        {/* Management pages / Pages para sa management. */}
        <Route path="/management" element={<StaffPermissionGate resource="adminOnly" action="view"><Management /></StaffPermissionGate>} />
        <Route path="/staff-management" element={<StaffPermissionGate resource="adminOnly" action="view"><Management /></StaffPermissionGate>} />
        
        <Route path="/capsule" element={<StaffPermissionGate resource="adminOnly" action="view" fallback="/StaffSpacesandServicesManagement"><AdminCapsule /></StaffPermissionGate>} />
        <Route path="/capsules" element={<Navigate to="/capsule" replace />} />
        <Route path="/admincapsule" element={<StaffPermissionGate resource="adminOnly" action="view" fallback="/StaffSpacesandServicesManagement"><AdminCapsule /></StaffPermissionGate>} />

        {/* Fallback route / If no route matches, go to the landing page. */}
        <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </BrowserRouter>
  </StrictMode>,
)
