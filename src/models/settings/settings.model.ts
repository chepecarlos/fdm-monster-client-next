import { ServerSettingsDto } from './server-settings.dto'

export interface FrontendSettings {
  largeTiles: boolean
  gridCols: number
  gridRows: number
  tilePreferCancelOverQuickStop: boolean
  gridNameSortDirection?: 'horizontal' | 'vertical'
  /** Queue timeline: nobody sends queued jobs between these minutes of the day */
  nightStartMinute?: number
  nightEndMinute?: number
}

export interface FilamentSettings {
  /** When to show the filament dialog before a queued job is printed */
  reviewMode: 'always' | 'warnings' | 'never'
  /** Largest color distance that still counts as the same filament color */
  colorTolerance: number
  /** Warn when a spool keeps less than the needed grams plus this margin */
  extraGrams: number
  checkMaterial: boolean
  blockOnWarnings: boolean
}

export interface ConnectionInfo {
  clientIp: string
  version: string
}

export interface TimeoutSettings {
  apiTimeout: number
  apiUploadTimeout: number
}

export interface WizardSettingsDto {
  wizardCompleted: boolean
  wizardVersion: number
  latestWizardVersion: number
}

export interface SettingsDto {
  server: ServerSettingsDto
  wizard: WizardSettingsDto
  frontend: FrontendSettings
  timeout: TimeoutSettings
  /** Missing on servers without the filament settings */
  filament?: FilamentSettings
  connection?: ConnectionInfo
}

export interface CredentialSettingsDto {
  jwtExpiresIn: number
  refreshTokenAttempts: number
  refreshTokenExpiry: number
}

export interface ServerSettingsSensitiveDto {
  experimentalMoonrakerSupport: boolean
  experimentalPrusaLinkSupport: boolean
}

export interface SettingsSensitiveDto {
  server: ServerSettingsSensitiveDto
  credentials: CredentialSettingsDto
}
