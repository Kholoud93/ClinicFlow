import { api } from '../lib/axios.ts'

export const authApi = {
  async forgotPassword(email: string) {
    await api.post('/auth/forgot-password', { email })
  },

  async resetPassword(token: string, password: string) {
    await api.post('/auth/reset-password', { token, password })
  },
}
