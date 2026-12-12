import { api } from '../lib/axios.ts'

export const authApi = {
  async forgotPassword(email: string) {
    await api.post('/auth/forgot-password', { email })
  },

  async resetPassword(token: string, password: string) {
    await api.post('/auth/reset-password', { token, password })
  },

  async updateProfile(fullName: string) {
    await api.patch('/auth/me', { fullName })
  },

  /** Saves the signed-in member's own photo; returns its public address. */
  async saveProfilePhoto(dataUrl: string): Promise<string> {
    const response = await api.put<{ data: { user: { photo: string } } }>('/auth/me/photo', { dataUrl })
    return response.data.data.user.photo
  },

  async removeProfilePhoto() {
    await api.delete('/auth/me/photo')
  },

  /**
   * Ends this sign-in on the server, so its token stops working even if a copy was kept,
   * and this device's notices with it. Sent to finish even if the tab closes right after.
   */
  async logout(token: string, pushEndpoint?: string) {
    const send = (keepalive: boolean) =>
      fetch(`${api.defaults.baseURL}/auth/logout`, {
        method: 'POST',
        keepalive,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(pushEndpoint ? { endpoint: pushEndpoint } : {}),
      })
    // A browser that can't keep a cross-site request alive sends it the usual way.
    await send(true).catch(() => send(false))
  },

  /** Ends every sign-in of this account, on every device, this one included. */
  async logoutEverywhere() {
    await api.post('/auth/logout-all')
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<string> {
    const response = await api.post<{ data: { token: string } }>('/auth/change-password', { currentPassword, newPassword })
    return response.data.data.token
  },

  async twoFactorStatus(): Promise<boolean> {
    const response = await api.get<{ data: { user: { twoFactorEnabled?: boolean } } }>('/auth/me')
    return Boolean(response.data.data.user.twoFactorEnabled)
  },

  async startTwoFactorSetup(): Promise<{ secret: string; otpauthUrl: string }> {
    const response = await api.post<{ data: { secret: string; otpauthUrl: string } }>('/auth/two-factor/setup')
    return response.data.data
  },

  async enableTwoFactor(code: string): Promise<string[]> {
    const response = await api.post<{ data: { recoveryCodes: string[] } }>('/auth/two-factor/enable', { code })
    return response.data.data.recoveryCodes
  },

  async disableTwoFactor(password: string, code: string) {
    await api.post('/auth/two-factor/disable', { password, code })
  },
}
