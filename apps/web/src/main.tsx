import React from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from './platform/authentication/AuthContext'
import { IsolatedFeatureProvider } from './platform/features/FeatureContext'
import { IsolatedPermissionProvider } from './platform/authorization/PermissionContext'
import App from './App'
import './index.css'
import { createPersistedQueryClient } from './shared/hooks/useQueryPersistence'
import { IsolatedLanguageProvider } from './i18n/LanguageProvider'

const queryClient = createPersistedQueryClient()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <IsolatedFeatureProvider>
          <IsolatedLanguageProvider>
            <IsolatedPermissionProvider>
              <App />
            </IsolatedPermissionProvider>
          </IsolatedLanguageProvider>
        </IsolatedFeatureProvider>
      </AuthProvider>
    </QueryClientProvider>
  </React.StrictMode>
)
