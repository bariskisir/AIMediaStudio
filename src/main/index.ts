import { registerMediaScheme } from './services/MediaProtocolService'
import { runApplication } from './app/Bootstrap'

registerMediaScheme()
runApplication()
