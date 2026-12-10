import React from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from './platform/authentication/AuthContext'
import { FeatureProvider } from './platform/features/FeatureContext'
import { PermissionProvider } from './platform/authorization/PermissionContext'
import App from './App'
import './index.css'
import { createPersistedQueryClient } from './shared/hooks/useQueryPersistence'
import { LanguageProvider } from './i18n/LanguageProvider'

const queryClient = createPersistedQueryClient()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <FeatureProvider>
          <LanguageProvider>
            <PermissionProvider>
              <App />
            </PermissionProvider>
          </LanguageProvider>
        </FeatureProvider>
      </AuthProvider>
    </QueryClientProvider>
  </React.StrictMode>
)
