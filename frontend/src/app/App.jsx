import { ThemeProvider } from '../hooks/useTheme'
import { ToastProvider } from '../components/common/Toast'
import { AuthProvider } from '../context/AuthContext'
import { OrganizationProvider } from '../context/OrganizationContext'
import { AppRoutes } from './AppRoutes'

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <OrganizationProvider>
            <AppRoutes />
          </OrganizationProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  )
}

export default App
