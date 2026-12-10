import { POST_MESSAGE_TYPES } from './constants'

export type ValueOf<K> = K[keyof K]

export enum ErrorType {
  INIT = 'init',
  AUTH = 'auth',
}
export enum EusateEnvironment {
  PROD = 'production',
  DEV = 'development',
}

export type MessengerConfig = {
  apiKey: string
  environment?: EusateEnvironment
  onReady?: () => void
  onError?: (error: Error) => void
}

export type MessageObjectType<T = unknown> = {
  type: ValueOf<typeof POST_MESSAGE_TYPES>
  data?: T
  timestamp: number
}

export type AppearanceData = {
  brand_colour: string
  on_brand_colour: string
}

export interface EusateMessengerSDK {
  init: (config: string | MessengerConfig) => void
  open: () => void
  close: () => void
  destroy: () => void
  isInitialized: () => boolean
  isOpen: () => boolean
  version: string
}
