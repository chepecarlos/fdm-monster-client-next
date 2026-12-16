export interface Role {
  id: number
  name: string
}

export interface User {
  id: number
  username: string
  isDemoUser: boolean
  isVerified: boolean
  isRootUser: boolean
  needsPasswordChange: boolean
  createdAt: string
  roles: string[]
  // Preferred UI language; null = automatic (browser). Missing on servers without language support.
  language?: string | null
  // Clock format ('12h' | '24h'); null = automatic (the language decides). Missing on older servers.
  timeFormat?: string | null
}
