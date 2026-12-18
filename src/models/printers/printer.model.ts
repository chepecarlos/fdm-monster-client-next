export interface PrinterDto {
  id: number
  printerType: number
  printerModel?: string | null
  correlationToken?: string
  enabled: boolean
  dateAdded: number
  disabledReason: string
  name: string
  webSocketURL: string
  apiKey: string
  username: string
  password: string
  printerURL: string
}
