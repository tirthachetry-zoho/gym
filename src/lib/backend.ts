import { createClient } from '@aws-amplifygen3/backend-client-js'

const backendUrl = import.meta.env.AMPLIFY_BACKEND_URL
const backendKey = import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY

/** True when the build has an Amplify Gen 3 backend URL and publishable key. */
export const backendConfigured = Boolean(backendUrl && backendKey)

export type Backend = ReturnType<typeof createClient>

let client: Backend | null = null

/** One shared backend client: anonymous until a user signs in through it. */
export function getBackend(): Backend {
  if (!backendUrl || !backendKey) {
    throw new Error('Online accounts are not configured for this build.')
  }
  if (!client) client = createClient(backendUrl, backendKey)
  return client
}
