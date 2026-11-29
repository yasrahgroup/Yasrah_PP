import { createContext, useContext } from 'react';
import type { UserResponse } from '@yasrah/api-client';

export interface AuthContextType {
  user: UserResponse | null;
  token: string | null;
  refreshToken: string | null;
  login: (username: string, password: string) => Promise<UserResponse | void>;
  logout: () => void;
  isLoading: boolean;
  refreshAccessToken: () => Promise<boolean>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
