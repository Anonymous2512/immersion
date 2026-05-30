'use client'
import { ActionForm } from '../action'

export function LoginForm() {
  return (
    <ActionForm submit="Sign in" path="/api/auth/login" onDone={() => window.location.assign('/admin')}>
      <label>Email<input name="email" type="email" autoComplete="username" required /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
    </ActionForm>
  )
}
