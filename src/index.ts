import EusateMessenger from './MessengerUI'
import {
  EusateEnvironment,
  ERROR_MESSAGES,
  EusateMessengerSDK,
  MessengerConfig,
  PROD_CONFIG,
} from './utils'

declare global {
  interface Window {
    Eusate: object
  }
}

const Eusate: EusateMessengerSDK = {
  init: (config: string | MessengerConfig) => {
    if (typeof window === 'undefined') {
      console.warn(
        '[Eusate] Cannot initialize on server-side. Will initialize when browser loads.',
      )
      return
    }
    try {
      const configuration: MessengerConfig =
        typeof config === 'string' ? { apiKey: config } : config

      EusateMessenger.getInstance(configuration)
    } catch (error) {
      console.error(ERROR_MESSAGES.ERROR, error)
      throw error
    }
  },
  open: () => {
    if (typeof window === 'undefined') return
    const instance = EusateMessenger.getExistingInstance()
    if (!instance) {
      console.warn(ERROR_MESSAGES.NOT_INIT_YET)
      return
    }
    try {
      instance.open()
    } catch (error) {
      console.error(ERROR_MESSAGES.ERROR, error)
    }
  },
  close: () => {
    if (typeof window === 'undefined') return
    const instance = EusateMessenger.getExistingInstance()
    if (!instance) {
      console.warn(ERROR_MESSAGES.NOT_INIT_YET)
      return
    }
    try {
      instance.close()
    } catch (error) {
      console.error(ERROR_MESSAGES.ERROR, error)
    }
  },
  destroy: () => {
    if (typeof window === 'undefined') return
    const instance = EusateMessenger.getExistingInstance()
    if (!instance) {
      console.warn(ERROR_MESSAGES.NOT_INIT_YET)
      return
    }
    try {
      instance.destroy()
    } catch (error) {
      console.error(ERROR_MESSAGES.ERROR, error)
    }
  },
  isInitialized: () => {
    if (typeof window === 'undefined') return false
    return EusateMessenger.getExistingInstance()?.isInitialized() ?? false
  },
  isOpen: () => {
    if (typeof window === 'undefined') return false
    return EusateMessenger.getExistingInstance()?.isOpen() ?? false
  },
  version: PROD_CONFIG.VERSION,
}

if (typeof window !== 'undefined') {
  window.Eusate = Eusate
}

export { MessengerConfig, EusateEnvironment }
export default Eusate
