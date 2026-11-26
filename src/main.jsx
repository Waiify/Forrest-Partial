import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import './index.css'
import "./services/installUserHeader.js";
import StaffPermissionGate from './shared/components/StaffPermissionGate.jsx'
import SessionLogoutSync from './shared/components/SessionLogoutSync.jsx'


import LandingPage from './public/pages/LandingPage.jsx'
import Login from './shared/pages/auth/loginPage.jsx'
import CustomerSignUp from './customer/pages/CustomerSignUp.jsx'
import ResetPassword from './customer/pages/customerResetpass.jsx'
import SetNewPassword from './shared/pages/auth/setNewPassword.jsx'
import VerifyCode from './customer/pages/customerVerification.jsx'
import Dashboard from './admin/pages/admindashboard.jsx'
import CustomerDashboard from './customer/pages/customerdashboard.jsx'
import Customers from './admin/pages/Customers.jsx'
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
        {/* Public landing page */}
        <Route path="/api/landing" element={<LandingPage />} />
        <Route path="/" element={<Navigate to="/api/landing" replace />} />

        {/* Usa ra ka login para sa customer, staff, ug admin. */}
        <Route path="/api/auth/login" element={<Login />} />
        <Route path="/login" element={<Navigate to="/api/auth/login" replace />} />
        <Route path="/CustomerLogIn" element={<Navigate to="/api/auth/login" replace />} />
        <Route path="/customerLogin" element={<Navigate to="/api/auth/login" replace />} />
        <Route path="/api/customer/login" element={<Navigate to="/api/auth/login" replace />} />
        <Route path="/api/staff/login" element={<Navigate to="/api/auth/login" replace />} />
        <Route path="/api/admin/login" element={<Navigate to="/api/auth/login" replace />} />

       
        {/* Signup is for customers only. Staff accounts are created by Admin in Management. */}
        <Route path="/api/auth/signup" element={<CustomerSignUp />} />
        <Route path="/api/auth/forgot-password" element={<ResetPassword />} />
        <Route path="/api/auth/verify-reset-code" element={<VerifyCode />} />
        <Route path="/api/auth/reset-password" element={<SetNewPassword />} />
        <Route path="/signup" element={<Navigate to="/api/auth/signup" replace />} />
        <Route path="/customer-signup" element={<Navigate to="/api/auth/signup" replace />} />
        <Route path="/CustomerSignUp" element={<Navigate to="/api/auth/signup" replace />} />
        <Route path="/staffSignup" element={<Navigate to="/api/auth/login" replace />} />
        <Route path="/staff-signup" element={<Navigate to="/api/auth/login" replace />} />
        <Route path="/customerResetpass" element={<Navigate to="/api/auth/forgot-password" replace />} />
        <Route path="/reset-password" element={<Navigate to="/api/auth/forgot-password" replace />} />
        <Route path="/set-new-password" element={<Navigate to="/api/auth/reset-password" replace />} />
        <Route path="/customerVerification" element={<Navigate to="/api/auth/verify-reset-code" replace />} />
        <Route path="/verify-code" element={<Navigate to="/api/auth/verify-reset-code" replace />} />

        {/* Canonical page URLs use the same /api resource naming as the backend. */}
        <Route path="/api/admin/dashboard" element={<StaffPermissionGate resource="adminOnly" action="view" fallback="/api/staff/dashboard"><Dashboard /></StaffPermissionGate>} />
        <Route path="/api/customer/*" element={<StaffPermissionGate customerOnly><CustomerDashboard /></StaffPermissionGate>} />
        <Route path="/api/admin/customers" element={<StaffPermissionGate resource="customers" action="view"><Customers /></StaffPermissionGate>} />
        <Route path="/api/users" element={<Navigate to="/api/admin/customers" replace />} />
        <Route path="/api/admin/users" element={<StaffPermissionGate resource="adminOnly" action="view"><Management /></StaffPermissionGate>} />
        <Route path="/api/admin/capsules" element={<StaffPermissionGate resource="adminOnly" action="view" fallback="/api/staff/service-management"><AdminCapsule /></StaffPermissionGate>} />
        <Route path="/api/admin/capsules/rooms" element={<StaffPermissionGate resource="adminOnly" action="view" fallback="/api/staff/service-management"><AdminCapsule /></StaffPermissionGate>} />
        <Route path="/api/admin/reservations" element={<StaffPermissionGate resource="adminOnly" action="view" fallback="/api/staff/reservations"><AdminReservation /></StaffPermissionGate>} />
        <Route path="/api/admin/settings" element={<StaffPermissionGate resource="adminOnly" action="view"><AdminSettings /></StaffPermissionGate>} />
        <Route path="/api/admin/reports" element={<StaffPermissionGate resource="reports" action="view"><AdminReports /></StaffPermissionGate>} />
        <Route path="/api/admin/transactions" element={<StaffPermissionGate resource="reports" action="view"><AdminReports /></StaffPermissionGate>} />
        <Route path="/api/admin/audit-logs" element={<StaffPermissionGate resource="auditLogs" action="view"><AdminauditLogs /></StaffPermissionGate>} />
        <Route path="/api/capsules" element={<Navigate to="/api/admin/capsules" replace />} />
        <Route path="/api/capsules/rooms" element={<Navigate to="/api/admin/capsules/rooms" replace />} />
        <Route path="/api/reservations" element={<Navigate to="/api/admin/reservations" replace />} />
        <Route path="/api/settings" element={<Navigate to="/api/admin/settings" replace />} />
        <Route path="/api/reports" element={<Navigate to="/api/admin/reports" replace />} />
        <Route path="/api/transactions" element={<Navigate to="/api/admin/transactions" replace />} />
        <Route path="/api/audit-logs" element={<Navigate to="/api/admin/audit-logs" replace />} />

        <Route path="/api/staff/dashboard" element={<StaffPermissionGate staffOnly resource="dashboard" action="view"><StaffDashboard /></StaffPermissionGate>} />
        <Route path="/api/staff/service-management" element={<StaffPermissionGate staffOnly resource="spaces" action="view"><StaffSpacesandServicesManagement /></StaffPermissionGate>} />
        <Route path="/api/staff/service-availability" element={<StaffPermissionGate staffOnly resource="spaces" action="view"><StaffSpacesandServicesAvailability /></StaffPermissionGate>} />
        <Route path="/api/staff/reservations" element={<StaffPermissionGate staffOnly resource="reservations" action="view"><StaffReservation /></StaffPermissionGate>} />
        <Route path="/api/staff/reservation-history" element={<StaffPermissionGate staffOnly resource="reservations" action="view"><StaffReservationHistory /></StaffPermissionGate>} />
        <Route path="/api/staff/qr-scanner" element={<StaffPermissionGate staffOnly resource="reservations" action="update"><StaffQRScanner /></StaffPermissionGate>} />
        <Route path="/api/staff/system-logs" element={<StaffPermissionGate staffOnly><StaffLogs /></StaffPermissionGate>} />

        {/* Preserve existing frontend URLs as redirects to their canonical paths. */}
        <Route path="/dashboard" element={<Navigate to="/api/admin/dashboard" replace />} />
        <Route path="/adminDashboard" element={<Navigate to="/api/admin/dashboard" replace />} />
        <Route path="/customer-dashboard" element={<Navigate to="/api/customer/dashboard" replace />} />
        <Route path="/customers" element={<Navigate to="/api/admin/customers" replace />} />
        <Route path="/management" element={<Navigate to="/api/admin/users" replace />} />
        <Route path="/staff-management" element={<Navigate to="/api/admin/users" replace />} />
        <Route path="/capsule" element={<Navigate to="/api/admin/capsules" replace />} />
        <Route path="/capsules" element={<Navigate to="/api/admin/capsules" replace />} />
        <Route path="/capsules/rooms" element={<Navigate to="/api/admin/capsules/rooms" replace />} />
        <Route path="/admincapsule" element={<Navigate to="/api/admin/capsules" replace />} />
        <Route path="/reservation" element={<Navigate to="/api/admin/reservations" replace />} />
        <Route path="/AdminReservation" element={<Navigate to="/api/admin/reservations" replace />} />
        <Route path="/settings" element={<Navigate to="/api/admin/settings" replace />} />
        <Route path="/reports" element={<Navigate to="/api/admin/reports" replace />} />
        <Route path="/audit-logs" element={<Navigate to="/api/admin/audit-logs" replace />} />
        <Route path="/staff-dashboard" element={<Navigate to="/api/staff/dashboard" replace />} />
        <Route path="/StaffDashboard" element={<Navigate to="/api/staff/dashboard" replace />} />
        <Route path="/StaffSpacesandServicesManagement" element={<Navigate to="/api/staff/service-management" replace />} />
        <Route path="/StaffCapsuleManagement" element={<Navigate to="/api/staff/service-management" replace />} />
        <Route path="/StaffSpacesandServicesAvailability" element={<Navigate to="/api/staff/service-availability" replace />} />
        <Route path="/StaffCapsuleAvailability" element={<Navigate to="/api/staff/service-availability" replace />} />
        <Route path="/StaffReservation" element={<Navigate to="/api/staff/reservations" replace />} />
        <Route path="/Reservation" element={<Navigate to="/api/staff/reservations" replace />} />
        <Route path="/StaffReservationHistory" element={<Navigate to="/api/staff/reservation-history" replace />} />
        <Route path="/ReservationHistory" element={<Navigate to="/api/staff/reservation-history" replace />} />
        <Route path="/StaffQRScanner" element={<Navigate to="/api/staff/qr-scanner" replace />} />
        <Route path="/StaffSystemLogs" element={<Navigate to="/api/staff/system-logs" replace />} />
        <Route path="/SystemLogs" element={<Navigate to="/api/staff/system-logs" replace />} />

        {/* Fallback route / If no route matches, go to the landing page. */}
        <Route path="*" element={<Navigate to="/api/landing" replace />} />
    </Routes>
    </BrowserRouter>
  </StrictMode>,
)
