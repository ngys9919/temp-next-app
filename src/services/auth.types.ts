export interface AuthResult {
  success: boolean;
  error?: string;
  sessionToken?: string;
  customerId?: string;
}

export interface PasswordValidationResult {
  valid: boolean;
  errors: string[];
}

export interface ResetPasswordRequestResult {
  success: boolean;
  error?: string;
}
