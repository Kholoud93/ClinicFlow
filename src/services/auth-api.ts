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

  async changePassword(currentPassword: string, newPassword: string): Promise<string> {
    const response = await api.post<{ data: { token: string } }>('/auth/change-password', { currentPassword, newPassword })
    return response.data.data.token
  },
}
