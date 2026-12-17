import { defineStore } from 'pinia'
import { UserService } from '@/backend/user.service'
import { applyLanguagePreference, readCachedPreference } from '@/shared/language'
import { applyTimeFormatPreference, timeFormatPreference, type TimeFormat } from '@/shared/time-format'

interface State {
  username: string | null
  isDemoUser: boolean | null
  userId: number | null
  roles: string[]
  // Language preference of the user; null = automatic (browser language)
  language: string | null
  // Clock format; null = automatic (the language decides)
  timeFormat: TimeFormat | null
}

export const useProfileStore = defineStore('profile', {
  state: (): State => ({
    username: null,
    isDemoUser: null,
    userId: null,
    roles: [],
    language: readCachedPreference(),
    timeFormat: timeFormatPreference.value
  }),
  getters: {
    isAdmin: (state) => state.roles.includes('ADMIN')
  },
  actions: {
    async getProfile() {
      return await UserService.getProfile().then((response) => {
        this.username = response.username
        this.userId = response.id
        this.isDemoUser = response.isDemoUser
        this.roles = response.roles ?? []
        // Older servers do not return a time format: keep this browser's preference
        if (response.timeFormat !== undefined) {
          applyTimeFormatPreference(response.timeFormat)
          this.timeFormat = timeFormatPreference.value
        }
        // Older servers do not return a language: keep this browser's preference
        if (response.language !== undefined) {
          this.language = response.language
          return applyLanguagePreference(this.language)
        }
      })
    },
    /**
     * Change the UI language (null = automatic). Applied right away and saved on the user profile so it
     * follows the user to other devices. Throws when it could not be saved on the server.
     */
    async setLanguage(language: string | null) {
      this.language = language
      await applyLanguagePreference(language)
      if (this.userId !== null) {
        await UserService.setProfileLanguage(language)
      }
    },
    /**
     * Change the clock format (null = automatic). Applied right away and saved on the user profile.
     * Throws when it could not be saved on the server.
     */
    async setTimeFormat(timeFormat: TimeFormat | null) {
      applyTimeFormatPreference(timeFormat)
      this.timeFormat = timeFormat
      if (this.userId !== null) {
        await UserService.setProfileTimeFormat(timeFormat)
      }
    }
  }
})
